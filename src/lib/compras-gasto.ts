// Con qué gasto se pagó una compra de la lista. Lógica pura (sin Prisma/Next).
// El gasto no guarda "fecha de compra": se estima con las fechas que sí tiene.
import { diasEntre, fechaEnTimeZone } from './fechas'

/** Días alrededor de la compra en los que un gasto de **otro** mes también se ofrece. */
export const VENTANA_DIAS = 5

export interface GastoCandidato {
  id: number
  descripcion: string
  total_ars: number
  /** Fecha del gasto más cercana a la compra (ver `fechaCercana`). */
  fecha: string
  /** Distancia en días entre esa fecha y la compra. */
  dias: number
  tarjeta: string | null
  /** Importe de las compras de la lista ya asociadas a este gasto. */
  asociado: number
  /** Es el único gasto con compras asociadas de esa misma fecha: se preselecciona. */
  sugerido: boolean
}

/** `YYYY-MM-DD` corrida `n` días (en UTC, para que no se corra por timezone). */
function correrDias(fecha: string, n: number): string {
  const [y, m, d] = fecha.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/**
 * `where` de los gastos a ofrecer para una compra: los del mes de la compra, más los de otro mes
 * con vencimiento o fecha de compra a pocos días (una compra del 30 cargada en el mes siguiente).
 * Los resúmenes de tarjeta quedan afuera. `gastoId` fuerza el ya asociado, para no perderlo.
 */
export function whereGastosDeCompra(fecha: string, gastoId: number | null) {
  const [anio, mes] = fecha.split('-').map(Number)
  const rango = { gte: correrDias(fecha, -VENTANA_DIAS), lte: correrDias(fecha, VENTANA_DIAS) }
  return {
    OR: [
      { esTarjeta: false, OR: [{ anio, mes }, { fechaVencimiento: rango }, { promocionFecha: rango }] },
      ...(gastoId != null ? [{ id: gastoId }] : []),
    ],
  }
}

/**
 * La fecha del gasto más cercana a la compra. `promocionFecha` es la fecha de compra real, así que
 * si está manda; si no, la más cercana entre el vencimiento y el día en que se cargó.
 */
function fechaCercana(row: any, fecha: string): { fecha: string; dias: number } {
  const fechas: string[] = row.promocionFecha
    ? [row.promocionFecha]
    : [row.fechaVencimiento, fechaEnTimeZone(new Date(row.createdAt))]
  return fechas
    .map((f) => {
      const d = diasEntre(f, fecha)
      return { fecha: f, dias: d == null ? Infinity : Math.abs(d) }
    })
    .reduce((a, b) => (b.dias < a.dias ? b : a))
}

/**
 * Filas de gasto → candidatos ordenados por cercanía a la fecha de la compra (a igual distancia, el
 * último cargado primero). Las devoluciones (monto <= 0) no pagan una compra y se descartan, salvo
 * que sea el gasto ya asociado.
 */
export function candidatosDeCompra(rows: any[], fecha: string, gastoId: number | null): GastoCandidato[] {
  const delDia = rows.filter((r) => (r.comprasLista ?? []).some((c: any) => c.fecha === fecha))
  const sugeridoId = delDia.length === 1 ? delDia[0].id : null
  return rows
    .filter((r) => r.totalMoneda > 0 || r.id === gastoId)
    .map((r) => {
      const asociado = (r.comprasLista ?? []).reduce((s: number, c: any) => s + c.cantidad * (c.precioUnitario ?? 0), 0)
      return {
        id: r.id,
        descripcion: r.concepto?.nombre ?? '',
        total_ars: Math.round(r.totalMoneda * r.tipoCambio * 100) / 100,
        ...fechaCercana(r, fecha),
        tarjeta: r.tarjeta?.nombre ?? null,
        asociado: Math.round(asociado * 100) / 100,
        sugerido: r.id === sugeridoId,
      }
    })
    .sort((a, b) => (a.dias === b.dias ? b.id - a.id : a.dias - b.dias))
}
