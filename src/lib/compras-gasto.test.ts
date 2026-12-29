import { describe, it, expect } from 'vitest'
import { candidatosDeCompra, whereGastosDeCompra } from './compras-gasto'

const gasto = (over: any) => ({
  id: 1, totalMoneda: 1000, tipoCambio: 1, fechaVencimiento: '2026-11-20', promocionFecha: null,
  createdAt: new Date('2026-11-20T15:00:00Z'), concepto: { nombre: 'Super' }, tarjeta: null, comprasLista: [], ...over,
})
const F = '2026-11-03'

describe('whereGastosDeCompra', () => {
  it('mes de la compra + cercanos de otro mes, sin resúmenes de tarjeta', () => {
    const rango = { gte: '2026-12-25', lte: '2027-01-04' }
    expect(whereGastosDeCompra('2026-12-30', null)).toEqual({
      OR: [{ esTarjeta: false, OR: [{ anio: 2026, mes: 12 }, { fechaVencimiento: rango }, { promocionFecha: rango }] }],
    })
  })
  it('fuerza el gasto ya asociado', () => {
    expect(whereGastosDeCompra(F, 8).OR[1]).toEqual({ id: 8 })
  })
})

describe('candidatosDeCompra', () => {
  it('ordena por cercanía y, a igual distancia, el último cargado primero', () => {
    const r = candidatosDeCompra([
      gasto({ id: 1 }),
      gasto({ id: 2, fechaVencimiento: '2026-11-04' }),
      gasto({ id: 3, fechaVencimiento: F }),
      gasto({ id: 4, fechaVencimiento: F }),
    ], F, null)
    expect(r.map((g) => g.id)).toEqual([4, 3, 2, 1])
    expect(r[0]).toMatchObject({ fecha: F, dias: 0, descripcion: 'Super' })
  })
  it('usa el día de carga en hora argentina si es más cercano que el vencimiento', () => {
    // 01:00 UTC del 4 = 22:00 del 3 en Argentina
    expect(candidatosDeCompra([gasto({ createdAt: new Date('2026-11-04T01:00:00Z') })], F, null)[0]).toMatchObject({ fecha: F, dias: 0 })
  })
  it('la fecha de compra de la promo manda sobre las demás', () => {
    expect(candidatosDeCompra([gasto({ promocionFecha: '2026-11-10', fechaVencimiento: F })], F, null)[0]).toMatchObject({ fecha: '2026-11-10', dias: 7 })
  })
  it('descarta devoluciones, salvo la ya asociada', () => {
    const rows = [gasto({ id: 5, totalMoneda: -100 })]
    expect(candidatosDeCompra(rows, F, null)).toEqual([])
    expect(candidatosDeCompra(rows, F, 5)).toHaveLength(1)
  })
  it('suma lo asociado (sin precio cuenta 0) y pasa el total a pesos', () => {
    const comprasLista = [{ fecha: '2026-11-01', cantidad: 2, precioUnitario: 150 }, { fecha: '2026-11-01', cantidad: 1, precioUnitario: null }]
    expect(candidatosDeCompra([gasto({ totalMoneda: 10, tipoCambio: 1500, comprasLista })], F, null)[0]).toMatchObject({ total_ars: 15000, asociado: 300, sugerido: false })
  })
  it('sugiere sólo si un único gasto tiene compras de ese día', () => {
    const comprasLista = [{ fecha: F, cantidad: 1, precioUnitario: 1 }]
    expect(candidatosDeCompra([gasto({ id: 1, comprasLista }), gasto({ id: 2 })], F, null).filter((g) => g.sugerido).map((g) => g.id)).toEqual([1])
    expect(candidatosDeCompra([gasto({ id: 1, comprasLista }), gasto({ id: 2, comprasLista })], F, null).some((g) => g.sugerido)).toBe(false)
  })
})
