import { normalizeNombre } from './conceptos'
import {
  consumoDeArticulo,
  lineaHistorial,
  referenciaDe,
  resumenCompras,
  toItemResponse,
  type ItemResponse,
  type LineaHistorial,
} from './lista-compras-compute'

/** Período anterior estricto (mes/año) como filtro de Prisma. */
export function antesDe(mes: number, anio: number) {
  return { OR: [{ anio: { lt: anio } }, { anio, mes: { lt: mes } }] }
}

/**
 * Id del artículo cuyo nombre matchea `raw` (case-insensitive), creándolo con la unidad y el
 * rubro dados si no existe. Si ya existe se conserva tal cual: la unidad/rubro de un alta no
 * pisan lo que el artículo ya tenía. Mismo patrón que `resolveConcepto`.
 */
export async function resolveArticulo(
  db: any,
  data: { nombre: string; unidadId: number; rubroId: number | null; mostrarEnMultiplo?: boolean },
): Promise<number> {
  const nombre = normalizeNombre(data.nombre)
  const buscar = () =>
    db.articulo.findFirst({ where: { nombre: { equals: nombre, mode: 'insensitive' } }, select: { id: true } })

  const existente = await buscar()
  if (existente) return existente.id
  try {
    const creado = await db.articulo.create({
      data: { nombre, unidadId: data.unidadId, rubroId: data.rubroId, mostrarEnMultiplo: data.mostrarEnMultiplo ?? false },
      select: { id: true },
    })
    return creado.id
  } catch (err: any) {
    if (err?.code === 'P2002') {
      const reintento = await buscar()
      if (reintento) return reintento.id
    }
    throw err
  }
}

/** Lo que `toItemResponse` necesita de una línea: su artículo (con unidad y rubro) y sus compras por fecha (con su gasto). */
export const INCLUDE_ITEM = {
  articulo: { include: { unidad: true, rubro: true } },
  compras: {
    orderBy: [{ fecha: 'asc' as const }, { id: 'asc' as const }],
    include: { gasto: { select: { id: true, concepto: { select: { nombre: true } } } } },
  },
}

/** ¿Se puede guardar este `gastoId`? Sin gasto siempre; con uno, sólo si existe. */
export async function gastoAsociable(db: any, gastoId: number | null | undefined): Promise<boolean> {
  if (gastoId == null) return true
  return (await db.gasto.findUnique({ where: { id: gastoId }, select: { id: true } })) != null
}

/**
 * Recalcula lo llevado y el precio de una línea a partir de sus compras: `cantidadComprada` =
 * suma y `precioUnitario` = promedio ponderado (ver `resumenCompras`). Si ninguna compra tiene
 * precio mayor a 0 **no toca** el precio de la línea (no borra lo cargado a mano). Se llama después de cada
 * alta, edición o baja de una compra.
 */
export async function recalcularLinea(db: any, itemId: number): Promise<void> {
  const compras = await db.listaCompraCompra.findMany({ where: { itemId }, select: { cantidad: true, precioUnitario: true } })
  const { cantidadComprada, precioPromedio } = resumenCompras(compras)
  await db.listaCompraItem.update({
    where: { id: itemId },
    data: { cantidadComprada, ...(precioPromedio != null ? { precioUnitario: precioPromedio } : {}) },
  })
}

/** Línea del histórico con el precio que tuvo ese mes. */
export type LineaConPrecio = LineaHistorial & { precioUnitario: number | null }

/**
 * Histórico para medir el consumo de los artículos dados: sus líneas hasta `mes`/`anio` inclusive
 * (el sobrante cargado este mes cierra el mes pasado), cada una con sus compras (hacen falta todas: sin
 * compras, lo llevado a mano es el sobrante; ver `remanenteDeLinea`).
 * Una sola query para toda la lista; agrupado por artículo. Trae también el precio, así la referencia
 * (`referenciaDe`) sale de las mismas filas. `articulos` es el filtro de Prisma que elige los artículos:
 * por relación (`{ articulo: { items: { some } } }`) no hace falta esperar a tener los ids.
 */
export async function historialConsumo(
  db: any,
  articulos: Record<string, unknown>,
  mes: number,
  anio: number,
): Promise<Map<number, LineaConPrecio[]>> {
  const out = new Map<number, LineaConPrecio[]>()
  const filas = await db.listaCompraItem.findMany({
    where: { ...articulos, OR: [...antesDe(mes, anio).OR, { anio, mes }] },
    select: {
      articuloId: true,
      mes: true,
      anio: true,
      cantidad: true,
      precioUnitario: true,
      cantidadComprada: true,
      compras: { select: { cantidad: true, remanente: true } },
    },
  })
  for (const f of filas) {
    const lista = out.get(f.articuloId) ?? []
    lista.push({ ...lineaHistorial(f), precioUnitario: f.precioUnitario })
    out.set(f.articuloId, lista)
  }
  return out
}

/** La línea tal como la devuelve la API, con su referencia de precio y su sugerencia. `null` si no existe. */
export async function cargarItemResponse(db: any, id: number): Promise<ItemResponse | null> {
  const fila = await db.listaCompraItem.findUnique({ where: { id }, include: INCLUDE_ITEM })
  if (!fila) return null
  const historico = await db.listaCompraItem.findMany({
    where: { articuloId: fila.articuloId, precioUnitario: { not: null }, ...antesDe(fila.mes, fila.anio) },
    select: { cantidad: true, precioUnitario: true, mes: true, anio: true },
  })
  const periodo = { mes: fila.mes, anio: fila.anio }
  const consumo = await historialConsumo(db, { articuloId: fila.articuloId }, fila.mes, fila.anio)
  return toItemResponse(fila, referenciaDe(historico, periodo), consumoDeArticulo(consumo.get(fila.articuloId) ?? [], periodo))
}

/**
 * Find-or-create case-insensitive de una `Unidad`/`Rubro` por nombre. Devuelve la fila y si
 * se creó (para que la route responda 201 vs 200). Maneja la carrera de dos altas
 * simultáneas reintentando el find ante P2002.
 */
export async function resolveCatalogo(
  model: any,
  raw: string,
  /** Campos extra al crear (no se tocan si la fila ya existe). */
  extra: Record<string, unknown> = {},
): Promise<{ fila: { id: number; nombre: string }; creada: boolean }> {
  const nombre = normalizeNombre(raw)
  const buscar = () => model.findFirst({ where: { nombre: { equals: nombre, mode: 'insensitive' } } })
  const existente = await buscar()
  if (existente) return { fila: existente, creada: false }
  try {
    return { fila: await model.create({ data: { nombre, ...extra } }), creada: true }
  } catch (err: any) {
    if (err?.code === 'P2002') {
      const reintento = await buscar()
      if (reintento) return { fila: reintento, creada: false }
    }
    throw err
  }
}
