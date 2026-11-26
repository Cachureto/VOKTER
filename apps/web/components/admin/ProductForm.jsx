'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImageOff, LoaderCircle, Plus, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';
import { formatCOP } from '@/lib/format';

const TALLAS_CALZADO = ['36', '37', '38', '39', '40', '41', '42', '43'];
const ESTILOS = ['Running', 'Deportivo', 'Casual'];

export default function ProductForm({ categories, initial }) {
  const { accessToken } = useAuth();
  const router = useRouter();
  const isEdit = Boolean(initial);

  const [name, setName] = useState(initial?.name ?? '');
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [categorySlug, setCategorySlug] = useState(initial?.category?.slug ?? categories[0]?.slug ?? '');
  const [brand, setBrand] = useState(initial?.brand ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [priceCents, setPriceCents] = useState(initial?.priceCents ?? '');
  const [stock, setStock] = useState(initial?.stock ?? 0);
  const [authenticityCode, setAuthenticityCode] = useState(initial?.authenticityCode ?? '');
  const [imageUrl, setImageUrl] = useState(initial?.images?.[0]?.url ?? '');
  // Calzado: stock por talla y estilo (Running, Casual…). Si el producto maneja
  // tallas, el stock total se calcula solo con la suma.
  const tallasIniciales = Array.isArray(initial?.attributes?.tallas) ? initial.attributes.tallas : null;
  const [conTallas, setConTallas] = useState(Boolean(tallasIniciales));
  const [tallas, setTallas] = useState(
    tallasIniciales?.map((t) => ({ talla: String(t.talla), stock: t.stock })) ??
      TALLAS_CALZADO.map((talla) => ({ talla, stock: 0 })),
  );
  const [nuevaTalla, setNuevaTalla] = useState('');
  const [estilo, setEstilo] = useState(initial?.attributes?.estilo ?? '');
  const stockTallas = tallas.reduce((s, t) => s + (Number(t.stock) || 0), 0);

  function agregarTalla() {
    const t = nuevaTalla.trim();
    if (!t || tallas.some((x) => x.talla === t)) return;
    setTallas((prev) => [...prev, { talla: t, stock: 0 }]);
    setNuevaTalla('');
  }
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const body = {
      name,
      slug,
      categorySlug,
      brand: brand || undefined,
      description,
      priceCents: Number(priceCents),
      authenticityCode,
      images: imageUrl ? [{ url: imageUrl }] : [],
    };

    // Solo se tocan los atributos si el producto maneja tallas o estilo, o ya
    // los tenía; así no se pierden otros atributos guardados.
    const attributes = { ...(initial?.attributes ?? {}) };
    if (estilo) attributes.estilo = estilo;
    else delete attributes.estilo;
    if (conTallas) attributes.tallas = tallas.map((t) => ({ talla: t.talla, stock: Number(t.stock) || 0 }));
    else delete attributes.tallas;
    if (conTallas || estilo || initial?.attributes) body.attributes = attributes;
    // Con tallas, el backend calcula el total; sin tallas se manda el stock.
    if (!conTallas) body.stock = Number(stock);

    try {
      if (isEdit) {
        await apiFetch(`/api/products/${initial.slug}`, { method: 'PATCH', token: accessToken, body });
      } else {
        await apiFetch('/api/products', { method: 'POST', token: accessToken, body });
      }
      router.push('/admin/products');
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
      <div className="card flex flex-col gap-5 p-6 sm:p-8">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="name">
              Nombre
            </label>
            <input id="name" className="input" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="slug">
              Slug
            </label>
            <input
              id="slug"
              className="input font-mono"
              required
              placeholder="nombre-del-producto"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="category">
              Categoría
            </label>
            <select
              id="category"
              className="input"
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="brand">
              Marca <span className="text-subtle">(opcional)</span>
            </label>
            <input id="brand" className="input" value={brand} onChange={(e) => setBrand(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="description">
            Descripción
          </label>
          <textarea
            id="description"
            className="input min-h-28"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="price">
              Precio (COP)
            </label>
            <input
              id="price"
              type="number"
              min="0"
              className="input"
              required
              value={priceCents}
              onChange={(e) => setPriceCents(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="stock">
              Stock {conTallas && <span className="text-subtle">(suma de las tallas)</span>}
            </label>
            <input
              id="stock"
              type="number"
              min="0"
              className="input"
              required
              value={conTallas ? stockTallas : stock}
              readOnly={conTallas}
              disabled={conTallas}
              onChange={(e) => setStock(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="estilo">
              Estilo <span className="text-subtle">(opcional, ej. Running)</span>
            </label>
            <select id="estilo" className="input" value={estilo} onChange={(e) => setEstilo(e.target.value)}>
              <option value="">Sin estilo</option>
              {[...new Set([...ESTILOS, estilo].filter(Boolean))].map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="rounded-2xl border border-border p-4">
          <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[var(--accent)]"
              checked={conTallas}
              onChange={(e) => setConTallas(e.target.checked)}
            />
            Este producto se vende por tallas
          </label>
          {conTallas && (
            <div className="mt-4">
              <p className="mb-3 text-xs text-subtle">
                Unidades disponibles por talla. En 0 la talla aparece tachada en la tienda.
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {tallas.map((t, i) => (
                  <div key={t.talla} className="flex items-center gap-2 rounded-xl bg-surface-2 py-1.5 pr-1.5 pl-3">
                    <span className="w-8 font-mono text-sm font-semibold">{t.talla}</span>
                    <input
                      type="number"
                      min="0"
                      className="input h-9 min-w-0 flex-1 px-2 text-center"
                      aria-label={`Stock talla ${t.talla}`}
                      value={t.stock}
                      onChange={(e) =>
                        setTallas((prev) => prev.map((x, j) => (j === i ? { ...x, stock: e.target.value } : x)))
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setTallas((prev) => prev.filter((_, j) => j !== i))}
                      className="icon-btn h-8 w-8 shrink-0 text-muted hover:text-danger"
                      aria-label={`Quitar talla ${t.talla}`}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <input
                  className="input h-10 w-32"
                  placeholder="Nueva talla"
                  value={nuevaTalla}
                  onChange={(e) => setNuevaTalla(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      agregarTalla();
                    }
                  }}
                />
                <button type="button" onClick={agregarTalla} className="btn-secondary h-10 px-4">
                  <Plus size={15} /> Agregar talla
                </button>
              </div>
            </div>
          )}
        </div>
        <div>
          <label className="label" htmlFor="authenticityCode">
            Código de autenticidad
          </label>
          <input
            id="authenticityCode"
            className="input font-mono uppercase"
            required
            placeholder="VKT-XXXXXXXX"
            value={authenticityCode}
            onChange={(e) => setAuthenticityCode(e.target.value.toUpperCase())}
          />
          <p className="mt-2 text-xs text-subtle">Formato VKT- seguido de al menos 8 letras, números o guiones.</p>
        </div>
        <div>
          <label className="label" htmlFor="imageUrl">
            URL de imagen <span className="text-subtle">(opcional)</span>
          </label>
          <input
            id="imageUrl"
            className="input"
            placeholder="https://…"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
          />
        </div>
        {error && <div className="alert-error">{error}</div>}
        <button type="submit" className="btn-primary self-start" disabled={submitting}>
          {submitting && <LoaderCircle size={17} className="animate-spin" />}
          {submitting ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear producto'}
        </button>
      </div>

      <aside className="card p-4 lg:sticky lg:top-24">
        <p className="eyebrow mb-3 px-1">Vista previa</p>
        <div className="product-tile aspect-square">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-black/30">
              <ImageOff size={32} />
            </div>
          )}
        </div>
        <div className="px-1 pt-4 pb-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-subtle">
            {brand || categories.find((c) => c.slug === categorySlug)?.name || 'Vokter'}
          </p>
          <p className="mt-1 font-medium">{name || 'Nombre del producto'}</p>
          <p className="mt-2 font-display text-lg font-semibold">{formatCOP(Number(priceCents) || 0)}</p>
          <p className="mt-2 truncate font-mono text-xs text-muted">{authenticityCode || 'VKT-XXXXXXXX'}</p>
        </div>
      </aside>
    </form>
  );
}
