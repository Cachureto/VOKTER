import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const CLAVE = 'f360.boleto';
const MAX_SELECCIONES = 10;
const BoletoContext = createContext(null);

/** Pago posible, en pesos enteros, igual que lo calcula el servidor. */
export function pagoPosible(stake, cuota) {
  const s = Number(stake) || 0;
  return Math.floor((s * Math.round(cuota * 100)) / 100);
}

const redondear = (n) => Math.round(n * 100) / 100;

// Mercado de una selección: partido + tipo + línea (Más/Menos 2.5 y 3.5 son
// mercados distintos). En un mismo mercado solo puede haber una opción.
const mercadoDe = (s) => `${s.matchId}|${s.marketType}|${s.line ?? 0}`;

/** Deja una sola selección por mercado (la más reciente). */
function unaPorMercado(lista) {
  const vistos = new Set();
  return lista
    .slice()
    .reverse()
    .filter((s) => {
      const k = mercadoDe(s);
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    })
    .reverse();
}

/**
 * Boleto de apuestas: las selecciones que el usuario va tocando en los
 * partidos, el valor a apostar y la cuota total. Se guarda en el teléfono para
 * que no se pierda al cerrar la app.
 *
 * Como en BetPlay o Rushbet: se pueden agregar varias selecciones, incluso
 * del mismo partido, pero solo una opción por mercado: tocar "No" en "Ambos
 * marcan" cuando ya estaba "Sí" la reemplaza (son resultados opuestos). Con dos o más, el boleto se juega como "Combinada" (una
 * apuesta, cuotas multiplicadas) o como "Simples" (una apuesta por selección,
 * cada una con su valor). La combinada no se permite si dos selecciones son
 * del mismo partido, porque sus resultados dependen entre sí.
 */
export function BetSlipProvider({ children }) {
  const [selections, setSelections] = useState([]);
  const [stake, setStakeBase] = useState('10000');
  // Valor propio de cada selección en modo "Simples" (si no tiene, usa `stake`).
  const [stakes, setStakes] = useState({});
  // Lo que el usuario eligió con varias selecciones: 'combinada' o 'simples'.
  const [modo, setModo] = useState('combinada');
  const [cargado, setCargado] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(CLAVE)
      .then((raw) => {
        const datos = raw ? JSON.parse(raw) : null;
        if (Array.isArray(datos?.selections)) setSelections(unaPorMercado(datos.selections));
        if (datos?.stake) setStakeBase(String(datos.stake));
        if (datos?.stakes && typeof datos.stakes === 'object') setStakes(datos.stakes);
        if (datos?.modo === 'simples' || datos?.modo === 'combinada') setModo(datos.modo);
      })
      .catch(() => {})
      .finally(() => setCargado(true));
  }, []);

  useEffect(() => {
    if (!cargado) return;
    AsyncStorage.setItem(CLAVE, JSON.stringify({ selections, stake, stakes, modo })).catch(() => {});
  }, [selections, stake, stakes, modo, cargado]);

  // Cambiar el valor general lo aplica a todas las simples.
  const setStake = useCallback((v) => {
    setStakeBase(v);
    setStakes({});
  }, []);
  const setStakeDe = useCallback((selectionId, v) => setStakes((prev) => ({ ...prev, [selectionId]: v })), []);

  /** sel: { selectionId, odds, label, marketName, matchId, matchLabel, kickoffAt, league } */
  const toggle = useCallback((sel) => {
    setSelections((prev) => {
      if (prev.some((s) => s.selectionId === sel.selectionId)) {
        return prev.filter((s) => s.selectionId !== sel.selectionId);
      }
      // Otra opción del mismo mercado reemplaza a la anterior, en su lugar.
      const i = prev.findIndex((s) => mercadoDe(s) === mercadoDe(sel));
      if (i >= 0) return prev.map((s, j) => (j === i ? sel : s));
      if (prev.length >= MAX_SELECCIONES) return prev;
      return [...prev, sel];
    });
  }, []);

  const remove = useCallback((selectionId) => {
    setSelections((prev) => prev.filter((s) => s.selectionId !== selectionId));
    setStakes(({ [selectionId]: _, ...resto }) => resto);
  }, []);

  const clear = useCallback(() => {
    setSelections([]);
    setStakes({});
  }, []);

  /** Aplica cuotas nuevas que devolvió el servidor: [{ selectionId, now }]. */
  const updateOdds = useCallback((cambios) => {
    setSelections((prev) =>
      prev.map((s) => {
        const c = cambios.find((x) => x.selectionId === s.selectionId);
        return c ? { ...s, previousOdds: s.odds, odds: c.now } : s;
      }),
    );
  }, []);

  const value = useMemo(() => {
    const totalOdds = selections.length ? redondear(selections.reduce((c, s) => c * s.odds, 1)) : 0;
    const partidos = selections.map((s) => s.matchId);
    const conflicto = new Set(partidos).size !== partidos.length;
    // 'simple' (una selección), 'simples' o 'combinada'.
    const tipo =
      selections.length <= 1 ? 'simple' : modo === 'simples' || conflicto ? 'simples' : 'combinada';
    const stakeDe = (selectionId) => stakes[selectionId] ?? stake;
    const totalStake =
      tipo === 'simples'
        ? selections.reduce((t, s) => t + (Number(stakeDe(s.selectionId)) || 0), 0)
        : Number(stake) || 0;
    const potentialPayout =
      tipo === 'simples'
        ? selections.reduce((t, s) => t + pagoPosible(stakeDe(s.selectionId), s.odds), 0)
        : pagoPosible(stake, totalOdds);
    return {
      selections,
      count: selections.length,
      stake,
      setStake,
      stakeDe,
      setStakeDe,
      modo,
      setModo,
      tipo,
      conflicto,
      totalOdds,
      totalStake,
      potentialPayout,
      has: (selectionId) => selections.some((s) => s.selectionId === selectionId),
      toggle,
      remove,
      clear,
      updateOdds,
      max: MAX_SELECCIONES,
    };
  }, [selections, stake, stakes, modo, setStake, setStakeDe, toggle, remove, clear, updateOdds]);

  return <BoletoContext.Provider value={value}>{children}</BoletoContext.Provider>;
}

export function useBetSlip() {
  const ctx = useContext(BoletoContext);
  if (!ctx) throw new Error('useBetSlip debe usarse dentro de <BetSlipProvider>');
  return ctx;
}
