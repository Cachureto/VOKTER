'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Minus, Plus, Ruler, ShoppingBag, X } from 'lucide-react';
import { useCart } from '@/lib/cart-context';

// Equivalencias aproximadas (varían un poco entre marcas).
const GUIA_TALLAS = [
  { eu: '36', usH: '4.5', usM: '6', cm: '23' },
  { eu: '37', usH: '5', usM: '6.5', cm: '23.5' },
  { eu: '38', usH: '6', usM: '7.5', cm: '24' },
  { eu: '39', usH: '6.5', usM: '8', cm: '24.5' },
  { eu: '40', usH: '7', usM: '8.5', cm: '25' },
  { eu: '41', usH: '8', usM: '9.5', cm: '26' },
  { eu: '42', usH: '8.5', usM: '10', cm: '26.5' },
  { eu: '43', usH: '9.5', usM: '11', cm: '27.5' },
];

/** Selector de talla: disponibles en blanco, agotadas tachadas en gris. */
export function SizePicker({ tallas, value, onChange }) {
  const [guia, setGuia] = useState(false);

  useEffect(() => {
    if (!guia) return undefined;
    const cerrar = (e) => e.key === 'Escape' && setGuia(false);
    window.addEventListener('keydown', cerrar);
    return () => window.removeEventListener('keydown', cerrar);
  }, [guia]);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">
          Elige una talla:{value && <span className="ml-1.5 font-normal text-muted">{value} EU</span>}
        </p>
        <button
          type="button"
          onClick={() => setGuia(true)}
          className="inline-flex items-center gap-1.5 text-sm text-muted underline decoration-border-strong underline-offset-4 hover:text-foreground"
        >
          <Ruler size={16} /> Tabla de tallas
        </button>
      </div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Talla">
        {tallas.map((t) => {
          const agotada = t.stock <= 0;
          const elegida = value === String(t.talla);
          return (
            <button
              key={t.talla}
              type="button"
              role="radio"
              aria-checked={elegida}
              aria-label={`Talla ${t.talla}${agotada ? ', agotada' : ''}`}
              disabled={agotada}
              onClick={() => onChange(String(t.talla))}
              className={`h-11 min-w-16 rounded-xl border px-3 font-mono text-sm font-semibold transition-all ${
                agotada
                  ? 'cursor-not-allowed border-transparent bg-surface-2 text-subtle line-through'
                  : elegida
                    ? 'border-accent bg-accent text-white shadow-sm'
                    : 'border-border-strong bg-background text-foreground hover:border-accent hover:text-accent'
              }`}
            >
              {t.talla}
            </button>
          );
        })}
      </div>

      {guia && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setGuia(false)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tabla de tallas"
            className="card w-full max-w-md animate-fade-up p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Tabla de tallas</h2>
                <p className="mt-1 text-xs text-muted">Medidas aproximadas: pueden variar un poco según la marca.</p>
              </div>
              <button type="button" onClick={() => setGuia(false)} className="icon-btn h-9 w-9" aria-label="Cerrar">
                <X size={18} />
              </button>
            </div>
            <table className="mt-5 w-full text-center text-sm">
              <thead className="font-mono text-[11px] uppercase tracking-[0.12em] text-subtle">
                <tr>
                  <th className="py-2 font-medium">EU</th>
                  <th className="py-2 font-medium">US hombre</th>
                  <th className="py-2 font-medium">US mujer</th>
                  <th className="py-2 font-medium">Pie (cm)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {GUIA_TALLAS.filter((g) => tallas.some((t) => String(t.talla) === g.eu)).map((g) => (
                  <tr key={g.eu} className={value === g.eu ? 'bg-accent/10 font-semibold' : ''}>
                    <td className="py-2.5 font-mono font-semibold">{g.eu}</td>
                    <td className="py-2.5">{g.usH}</td>
                    <td className="py-2.5">{g.usM}</td>
                    <td className="py-2.5">{g.cm}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-4 text-xs text-subtle">
              Mide tu pie del talón a la punta del dedo más largo y elige la talla con ese largo en centímetros.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export function QuantityStepper({ value, onChange, max, disabled, size = 'md' }) {
  const h = size === 'sm' ? 'h-9' : 'h-12';
  const w = size === 'sm' ? 'w-9' : 'w-11';
  return (
    <div className={`inline-flex ${h} items-center rounded-full border border-border-strong bg-background`}>
      <button
        type="button"
        onClick={() => onChange(Math.max(1, value - 1))}
        disabled={disabled || value <= 1}
        className={`flex ${h} ${w} items-center justify-center rounded-full text-muted transition-colors hover:text-foreground disabled:opacity-30`}
        aria-label="Disminuir cantidad"
      >
        <Minus size={16} />
      </button>
      <span className="min-w-8 text-center font-mono text-sm font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={disabled || value >= max}
        className={`flex ${h} ${w} items-center justify-center rounded-full text-muted transition-colors hover:text-foreground disabled:opacity-30`}
        aria-label="Aumentar cantidad"
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

export default function AddToCartButton({ product }) {
  const { addItem } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const tallas = Array.isArray(product.attributes?.tallas) ? product.attributes.tallas : null;
  const [size, setSize] = useState(null);

  const outOfStock = product.stock <= 0;
  const stockTalla = tallas && size ? (tallas.find((t) => String(t.talla) === size)?.stock ?? 0) : product.stock;
  const faltaTalla = Boolean(tallas) && !size;

  function handleAdd() {
    addItem(product, quantity, size);
    setAdded(true);
    setTimeout(() => setAdded(false), 2500);
  }

  return (
    <div className="flex flex-col gap-3">
      {tallas && (
        <div className="mb-3">
          <SizePicker
            tallas={tallas}
            value={size}
            onChange={(t) => {
              setSize(t);
              setQuantity(1);
            }}
          />
        </div>
      )}
      <div className="flex gap-3">
        <QuantityStepper
          value={quantity}
          onChange={setQuantity}
          max={stockTalla || 1}
          disabled={outOfStock || faltaTalla}
        />
        <button
          className="btn-primary h-12 flex-1 text-[15px]"
          onClick={handleAdd}
          disabled={outOfStock || faltaTalla}
        >
          {outOfStock ? (
            'Agotado'
          ) : faltaTalla ? (
            'Elige una talla'
          ) : added ? (
            <>
              <Check size={18} /> Agregado al carrito
            </>
          ) : (
            <>
              <ShoppingBag size={18} /> Agregar al carrito
            </>
          )}
        </button>
      </div>
      {added && (
        <Link href="/cart" className="btn-secondary h-12 animate-fade-up">
          Ver carrito y pagar
        </Link>
      )}
    </div>
  );
}
