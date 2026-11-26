'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Pencil, Search, Trash2 } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch, apiFetchAll } from '@/lib/api';
import { formatCOP } from '@/lib/format';
import AdminHeader from '@/components/admin/AdminHeader';

const POR_PAGINA = 20;

// Grupos de stock del filtro. "Alto" incluye también lo que pase de 100 para
// que ningún producto quede fuera de todos los grupos.
const GRUPOS_STOCK = [
  { value: 'bajo', label: 'Bajo: 0-10', min: -Infinity, max: 10 },
  { value: 'medio', label: 'Medio: 11-40', min: 11, max: 40 },
  { value: 'alto', label: 'Alto: 41-100+', min: 41, max: Infinity },
];

// Minúsculas y sin tildes, para que "camara" encuentre "Cámara".
const normalizar = (t) =>
  (t ?? '')
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export default function AdminProductsPage() {
  const { accessToken } = useAuth();
  const [products, setProducts] = useState(null);
  const [error, setError] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState('');
  const [stock, setStock] = useState('');
  const [pagina, setPagina] = useState(1);

  // Categorías presentes en el catálogo, para el selector.
  const categorias = useMemo(() => {
    const mapa = new Map();
    for (const p of products ?? []) if (p.category) mapa.set(p.category.slug, p.category.name);
    return [...mapa].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [products]);

  const filtrados = useMemo(() => {
    if (!products) return null;
    const q = normalizar(busqueda.trim());
    const grupo = GRUPOS_STOCK.find((g) => g.value === stock);
    return products.filter(
      (p) =>
        (!q || [p.name, p.slug, p.brand, p.authenticityCode].some((v) => normalizar(v).includes(q))) &&
        (!categoria || p.category?.slug === categoria) &&
        (!grupo || (p.stock >= grupo.min && p.stock <= grupo.max)),
    );
  }, [products, busqueda, categoria, stock]);

  const totalPaginas = Math.max(1, Math.ceil((filtrados?.length ?? 0) / POR_PAGINA));
  // Si se borra un producto o cambia un filtro, la página nunca queda fuera de rango.
  const paginaActual = Math.min(pagina, totalPaginas);
  const visibles = filtrados?.slice((paginaActual - 1) * POR_PAGINA, paginaActual * POR_PAGINA);
  const hayFiltros = busqueda.trim() || categoria || stock;

  const irAPagina = (n) => {
    setPagina(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Cualquier cambio de filtro vuelve a la primera página.
  const filtrar = (setter) => (e) => {
    setter(e.target.value);
    setPagina(1);
  };

  async function load() {
    try {
      setProducts(await apiFetchAll('/api/products'));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    apiFetchAll('/api/products')
      .then(setProducts)
      .catch((err) => setError(err.message));
  }, []);

  async function handleDelete(slug) {
    if (!confirm('¿Eliminar este producto? Esta acción no se puede deshacer.')) return;
    try {
      await apiFetch(`/api/products/${slug}`, { method: 'DELETE', token: accessToken });
      load();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div>
      <AdminHeader
        title="Productos"
        description={
          !products
            ? 'Cargando…'
            : hayFiltros
              ? `${filtrados.length} de ${products.length} productos`
              : `${products.length} productos en el catálogo`
        }
        actionHref="/admin/products/new"
        actionLabel="Nuevo producto"
      >
        <div className="relative sm:w-64">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" />
          <input
            type="search"
            className="input pl-10"
            placeholder="Buscar producto o código…"
            value={busqueda}
            onChange={filtrar(setBusqueda)}
            aria-label="Buscar productos"
          />
        </div>
        <select
          className="input sm:w-52"
          value={categoria}
          onChange={filtrar(setCategoria)}
          aria-label="Filtrar por categoría"
        >
          <option value="">Todas las categorías</option>
          {categorias.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        <select className="input sm:w-40" value={stock} onChange={filtrar(setStock)} aria-label="Filtrar por stock">
          <option value="">Todo el stock</option>
          {GRUPOS_STOCK.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </select>
      </AdminHeader>

      {error && <div className="alert-error mb-4">{error}</div>}

      <div className="overflow-hidden rounded-2xl border border-border">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-surface-2 font-mono text-[11px] uppercase tracking-[0.12em] text-subtle">
              <tr>
                <th className="px-4 py-3 font-medium">Producto</th>
                <th className="px-4 py-3 font-medium">Categoría</th>
                <th className="px-4 py-3 font-medium">Precio</th>
                <th className="px-4 py-3 font-medium">Stock</th>
                <th className="px-4 py-3 font-medium">Código</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {products === null &&
                [0, 1, 2].map((i) => (
                  <tr key={i}>
                    <td colSpan={6} className="px-4 py-3">
                      <div className="skeleton h-10" />
                    </td>
                  </tr>
                ))}
              {visibles?.map((p) => (
                <tr key={p.id} className="bg-surface transition-colors hover:bg-surface-2">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="product-tile h-11 w-11 shrink-0 rounded-lg">
                        {p.coverUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <Link href={`/products/${p.slug}`} className="block truncate font-medium hover:text-accent">
                          {p.name}
                        </Link>
                        <p className="truncate font-mono text-[11px] text-subtle">{p.slug}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted">{p.category?.name}</td>
                  <td className="px-4 py-3 font-medium">{formatCOP(p.priceCents)}</td>
                  <td className="px-4 py-3">
                    <span className={p.stock <= 0 ? 'badge-danger' : p.stock <= 5 ? 'badge-warning' : 'badge'}>
                      {p.stock}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">{p.authenticityCode}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Link
                        href={`/admin/products/${p.slug}/edit`}
                        className="icon-btn h-9 w-9 text-muted"
                        aria-label={`Editar ${p.name}`}
                      >
                        <Pencil size={16} />
                      </Link>
                      <button
                        onClick={() => handleDelete(p.slug)}
                        className="icon-btn h-9 w-9 text-muted hover:text-danger"
                        aria-label={`Eliminar ${p.name}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {products?.length === 0 && (
          <p className="bg-surface px-4 py-10 text-center text-muted">No hay productos todavía.</p>
        )}
        {products?.length > 0 && filtrados.length === 0 && (
          <div className="bg-surface px-4 py-10 text-center text-muted">
            <p>Ningún producto coincide con la búsqueda.</p>
            <button
              onClick={() => {
                setBusqueda('');
                setCategoria('');
                setStock('');
                setPagina(1);
              }}
              className="mt-2 text-sm font-medium text-accent hover:underline"
            >
              Limpiar filtros
            </button>
          </div>
        )}
      </div>

      {filtrados?.length > 0 && (
        <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
          <p className="text-sm text-muted">
            Mostrando {(paginaActual - 1) * POR_PAGINA + 1}–{Math.min(paginaActual * POR_PAGINA, filtrados.length)} de{' '}
            {filtrados.length}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => irAPagina(paginaActual - 1)}
              disabled={paginaActual <= 1}
              className="btn-secondary h-10 px-4 disabled:pointer-events-none disabled:opacity-40"
            >
              <ChevronLeft size={16} /> Anterior
            </button>
            <span className="min-w-24 text-center text-sm text-muted">
              Página {paginaActual} de {totalPaginas}
            </span>
            <button
              onClick={() => irAPagina(paginaActual + 1)}
              disabled={paginaActual >= totalPaginas}
              className="btn-secondary h-10 px-4 disabled:pointer-events-none disabled:opacity-40"
            >
              Siguiente <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
