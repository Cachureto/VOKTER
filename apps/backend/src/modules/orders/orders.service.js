import { query, withTransaction } from '../../db/pool.js';
import { badRequest, conflict, forbidden, notFound } from '../../utils/httpError.js';

const mapOrder = (o, items) => ({
  id: o.id,
  status: o.status,
  subtotalCents: Number(o.subtotal_cents),
  shippingCents: Number(o.shipping_cents),
  totalCents: Number(o.total_cents),
  currency: o.currency,
  shippingAddress: o.shipping_address,
  createdAt: o.created_at,
  // Solo presentes cuando la fila viene de un JOIN con users (listado de admin)
  ...(o.user_name !== undefined ? { user: { id: o.user_id, name: o.user_name, email: o.user_email } } : {}),
  items: items.map((i) => ({
    id: i.id,
    productId: i.product_id,
    productName: i.product_name,
    quantity: i.quantity,
    size: i.size ?? null,
    unitPriceCents: Number(i.unit_price_cents),
  })),
});

// El precio y el stock siempre se leen y descuentan dentro de la misma
// transacción (FOR UPDATE) desde `products`: nunca se confía en lo que
// mande el cliente para el precio del pedido.
export async function createOrder(userId, { items, shippingAddress, shippingCents }) {
  return withTransaction(async (db) => {
    const productIds = [...new Set(items.map((i) => i.productId))];
    const { rows: products } = await db.query(
      `SELECT id, name, price_cents, stock, is_published, attributes
       FROM products WHERE id = ANY($1::uuid[]) FOR UPDATE`,
      [productIds],
    );
    const byId = new Map(products.map((p) => [p.id, p]));

    // Lo pedido por producto y por talla (el mismo tenis puede venir en dos tallas).
    const pedidoPorProducto = new Map();
    const pedidoPorTalla = new Map();
    let subtotalCents = 0;
    for (const item of items) {
      const product = byId.get(item.productId);
      if (!product || !product.is_published) throw notFound(`Producto ${item.productId} no disponible`);
      const tallas = Array.isArray(product.attributes?.tallas) ? product.attributes.tallas : null;
      if (tallas) {
        if (!item.size) throw badRequest(`Elige una talla para "${product.name}"`);
        const talla = tallas.find((t) => String(t.talla) === item.size);
        if (!talla) throw badRequest(`La talla ${item.size} no existe para "${product.name}"`);
        const clave = `${product.id}|${item.size}`;
        const total = (pedidoPorTalla.get(clave) ?? 0) + item.quantity;
        if (talla.stock < total) throw conflict(`Stock insuficiente de "${product.name}" en talla ${item.size}`);
        pedidoPorTalla.set(clave, total);
      } else if (item.size) {
        item.size = undefined;
      }
      const total = (pedidoPorProducto.get(product.id) ?? 0) + item.quantity;
      if (product.stock < total) throw conflict(`Stock insuficiente para "${product.name}"`);
      pedidoPorProducto.set(product.id, total);
      subtotalCents += Number(product.price_cents) * item.quantity;
    }

    const { rows: orderRows } = await db.query(
      `INSERT INTO orders (user_id, subtotal_cents, shipping_cents, shipping_address)
       VALUES ($1,$2,$3,$4) RETURNING *`,
      [userId, subtotalCents, shippingCents, shippingAddress ?? null],
    );
    const order = orderRows[0];

    const insertedItems = [];
    for (const item of items) {
      const product = byId.get(item.productId);
      const { rows } = await db.query(
        `INSERT INTO order_items (order_id, product_id, quantity, unit_price_cents, product_name, size)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [order.id, product.id, item.quantity, product.price_cents, product.name, item.size ?? null],
      );
      insertedItems.push(rows[0]);
    }
    for (const product of products) {
      await descontarStock(db, product, pedidoPorProducto.get(product.id) ?? 0, pedidoPorTalla, -1);
    }

    return mapOrder(order, insertedItems);
  });
}

// Suma (signo 1) o resta (signo -1) unidades al total y, si el producto
// maneja tallas, a cada talla. `porTalla` es un Map "productId|talla" → cantidad.
async function descontarStock(db, product, cantidad, porTalla, signo) {
  if (!cantidad) return;
  const tallas = Array.isArray(product.attributes?.tallas) ? product.attributes.tallas : null;
  if (!tallas) {
    await db.query('UPDATE products SET stock = stock + $1 WHERE id = $2', [signo * cantidad, product.id]);
    return;
  }
  const nuevas = tallas.map((t) => ({
    ...t,
    stock: Math.max(0, Number(t.stock) + signo * (porTalla.get(`${product.id}|${t.talla}`) ?? 0)),
  }));
  await db.query('UPDATE products SET attributes = $1, stock = $2 WHERE id = $3', [
    { ...product.attributes, tallas: nuevas },
    nuevas.reduce((s, t) => s + t.stock, 0),
    product.id,
  ]);
}

async function fetchOrder(orderId) {
  const { rows: orders } = await query('SELECT * FROM orders WHERE id = $1', [orderId]);
  if (!orders[0]) throw notFound('Pedido no encontrado');
  const { rows: items } = await query('SELECT * FROM order_items WHERE order_id = $1', [orderId]);
  return mapOrder(orders[0], items);
}

export async function getOrder(orderId, requester) {
  const { rows: orders } = await query('SELECT * FROM orders WHERE id = $1', [orderId]);
  const order = orders[0];
  if (!order) throw notFound('Pedido no encontrado');
  if (order.user_id !== requester.id && requester.role !== 'admin') throw forbidden();
  const { rows: items } = await query('SELECT * FROM order_items WHERE order_id = $1', [orderId]);
  return mapOrder(order, items);
}

export async function listMyOrders(userId, { page, limit }) {
  const offset = (page - 1) * limit;
  const { rows } = await query(
    `SELECT *, count(*) OVER() AS total_count FROM orders
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset],
  );
  const items = await Promise.all(
    rows.map(async (o) => {
      const { rows: oi } = await query('SELECT * FROM order_items WHERE order_id = $1', [o.id]);
      return mapOrder(o, oi);
    }),
  );
  return { items, total: rows[0] ? Number(rows[0].total_count) : 0, page, limit };
}

export async function listAllOrders({ page, limit, status }) {
  const params = [];
  const push = (v) => (params.push(v), `$${params.length}`);
  const where = status ? `WHERE o.status = ${push(status)}` : '';
  const offset = (page - 1) * limit;

  const { rows } = await query(
    `SELECT o.*, u.name AS user_name, u.email AS user_email, count(*) OVER() AS total_count
     FROM orders o
     JOIN users u ON u.id = o.user_id
     ${where}
     ORDER BY o.created_at DESC
     LIMIT ${push(limit)} OFFSET ${push(offset)}`,
    params,
  );
  const items = await Promise.all(
    rows.map(async (o) => {
      const { rows: oi } = await query('SELECT * FROM order_items WHERE order_id = $1', [o.id]);
      return mapOrder(o, oi);
    }),
  );
  return { items, total: rows[0] ? Number(rows[0].total_count) : 0, page, limit };
}

const RESTOCK_STATUSES = new Set(['cancelled', 'refunded']);

export async function updateOrderStatus(orderId, status) {
  await withTransaction(async (db) => {
    const { rows } = await db.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
    const order = rows[0];
    if (!order) throw notFound('Pedido no encontrado');

    // Solo se repone stock al entrar a cancelled/refunded desde un estado que no lo era.
    if (RESTOCK_STATUSES.has(status) && !RESTOCK_STATUSES.has(order.status)) {
      const { rows: items } = await db.query(
        'SELECT product_id, quantity, size FROM order_items WHERE order_id = $1',
        [orderId],
      );
      const { rows: products } = await db.query(
        'SELECT id, attributes FROM products WHERE id = ANY($1::uuid[]) FOR UPDATE',
        [[...new Set(items.map((i) => i.product_id))]],
      );
      const porProducto = new Map();
      const porTalla = new Map();
      for (const item of items) {
        porProducto.set(item.product_id, (porProducto.get(item.product_id) ?? 0) + item.quantity);
        if (item.size) {
          const clave = `${item.product_id}|${item.size}`;
          porTalla.set(clave, (porTalla.get(clave) ?? 0) + item.quantity);
        }
      }
      for (const product of products) {
        await descontarStock(db, product, porProducto.get(product.id), porTalla, 1);
      }
    }

    await db.query('UPDATE orders SET status = $1 WHERE id = $2', [status, orderId]);
  });

  return fetchOrder(orderId);
}
