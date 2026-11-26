'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const CartContext = createContext(null);

// Identificador de una línea del carrito (los carritos guardados antes de las
// tallas no tienen `size` y siguen funcionando).
export const lineKey = (productId, size) => (size ? `${productId}|${size}` : productId);
const STORAGE_KEY = 'nova_cart';

export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);

  // localStorage no existe en el servidor: leerlo tiene que pasar después del montaje.
  // Un initializer perezoso en useState causaría un mismatch de hidratación (SSR ve
  // carrito vacío, cliente vería el real) — por eso el estado inicial es [] a propósito.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) setItems(JSON.parse(stored));
    } catch {
      // localStorage puede fallar (modo privado, cuota llena, etc.) — el carrito solo empieza vacío
    } finally {
      setLoaded(true);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignorar: el carrito sigue funcionando en memoria aunque no persista
    }
  }, [items, loaded]);

  // Cada línea del carrito es producto + talla: los mismos tenis en 40 y en 42
  // son dos líneas, cada una con el stock de su talla.
  const addItem = useCallback((product, quantity = 1, size = null) => {
    const key = lineKey(product.id, size);
    const stock = size
      ? (product.attributes?.tallas?.find((t) => String(t.talla) === size)?.stock ?? 0)
      : product.stock;
    setItems((prev) => {
      const existing = prev.find((i) => lineKey(i.productId, i.size) === key);
      if (existing) {
        const nextQty = Math.min(existing.quantity + quantity, stock);
        return prev.map((i) => (lineKey(i.productId, i.size) === key ? { ...i, quantity: nextQty, stock } : i));
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          size,
          slug: product.slug,
          name: product.name,
          priceCents: product.priceCents,
          coverUrl: product.coverUrl,
          stock,
          quantity: Math.min(quantity, stock),
        },
      ];
    });
  }, []);

  const updateQuantity = useCallback((key, quantity) => {
    setItems((prev) =>
      prev
        .map((i) =>
          lineKey(i.productId, i.size) === key ? { ...i, quantity: Math.max(0, Math.min(quantity, i.stock)) } : i,
        )
        .filter((i) => i.quantity > 0),
    );
  }, []);

  const removeItem = useCallback((key) => {
    setItems((prev) => prev.filter((i) => lineKey(i.productId, i.size) !== key));
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotalCents = items.reduce((sum, i) => sum + i.priceCents * i.quantity, 0);

  return (
    <CartContext.Provider value={{ items, addItem, updateQuantity, removeItem, clearCart, count, subtotalCents }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart debe usarse dentro de <CartProvider>');
  return ctx;
}
