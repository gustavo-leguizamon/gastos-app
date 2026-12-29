import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/db', () => ({
  prisma: {
    settings: { findUnique: vi.fn(), upsert: vi.fn() },
    ingreso: { findMany: vi.fn() },
    gasto: { findMany: vi.fn() },
  },
}))

import { GET } from './route'
import { prisma } from '@/lib/db'

const mp = prisma as any

const SETTINGS = { id: 1, estimMesesAtras: 1, estimMissingBehavior: 'zero', estimIncluirCuotasVigentes: false, estimExcluirUltimaCuota: false }

const get = (qs: string) => ({ url: `http://localhost/api/resumen${qs}` }) as any

const gasto = (overrides: Record<string, any> = {}) => ({
  id: 1, casaId: 1, conceptoId: 100, concepto: { nombre: 'Luz' }, tipoPago: 'D', esTarjeta: false,
  tipoCambio: 1, totalMoneda: 1000, pasajeMesSiguiente: 0, cuotaActual: null, cuotasTotales: null,
  fechaVencimiento: '2026-10-10', confirmado: true, pagos: [], items: [], ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  mp.settings.findUnique.mockResolvedValue(SETTINGS)
  mp.ingreso.findMany.mockResolvedValue([])
  mp.gasto.findMany.mockResolvedValue([])
})

describe('GET /api/resumen', () => {
  it('sin casa: trae el mes y los meses previos sin filtro de casa', async () => {
    await GET(get('?mes=10&anio=2026&today=2026-10-21'))
    const [actual, previo] = mp.gasto.findMany.mock.calls.map((c: any[]) => c[0])
    expect(actual.where).toEqual({ mes: 10, anio: 2026 })
    expect(previo.where).toEqual({ OR: [{ mes: 9, anio: 2026 }] })
    expect(mp.settings.upsert).not.toHaveBeenCalled()
  })

  it('con casa: filtra el mes y los previos por casa (con wraparound de año) y trae el concepto para rotular', async () => {
    await GET(get('?mes=1&anio=2026&casa_id=3'))
    const [actual, previo] = mp.gasto.findMany.mock.calls.map((c: any[]) => c[0])
    expect(actual.where).toEqual({ mes: 1, anio: 2026, casaId: 3 })
    expect(previo.where).toEqual({ casaId: 3, OR: [{ mes: 12, anio: 2025 }] })
    expect(actual.include.concepto).toEqual({ select: { nombre: true } })
    expect(actual.include.items.include.concepto).toEqual({ select: { nombre: true } })
  })

  it('varios meses previos: una sola consulta, y cada gasto se imputa a su mes', async () => {
    mp.settings.findUnique.mockResolvedValue({ ...SETTINGS, estimMesesAtras: 2 })
    mp.gasto.findMany
      .mockResolvedValueOnce([gasto({ totalMoneda: 300 })])
      .mockResolvedValueOnce([
        gasto({ id: 2, mes: 12, anio: 2025, totalMoneda: 600 }),
        gasto({ id: 3, mes: 1, anio: 2026, totalMoneda: 900 }),
      ])
    const body = await (await GET(get('?mes=2&anio=2026&today=2026-02-21'))).json()
    expect(mp.gasto.findMany).toHaveBeenCalledTimes(2)
    expect(mp.gasto.findMany.mock.calls[1][0].where).toEqual({ OR: [{ mes: 1, anio: 2026 }, { mes: 12, anio: 2025 }] })
    expect(body.detalle_proximo_mes[0].historico).toMatchObject([
      { mes: 1, anio: 2026, monto: 900 }, { mes: 12, anio: 2025, monto: 600 },
    ])
    expect(body.total_proximo_mes).toBe(600)
  })

  it('sin configuración guardada la crea con los defaults', async () => {
    mp.settings.findUnique.mockResolvedValue(null)
    mp.settings.upsert.mockResolvedValue({ ...SETTINGS, estimMesesAtras: 0 })
    expect((await GET(get('?mes=10&anio=2026'))).status).toBe(200)
    expect(mp.settings.upsert).toHaveBeenCalledTimes(1)
    expect(mp.gasto.findMany).toHaveBeenCalledTimes(1) // sin meses previos no se consultan
  })

  it('el estimado cuenta el gasto con crédito y no su sub-item propagado al resumen', async () => {
    const propagado = { conceptoId: 100, concepto: { nombre: 'Luz' }, monto: 1000, incluyeEnTotal: true, incluyeEnVencimiento: false, fecha: null, pagoId: 9 }
    mp.gasto.findMany
      .mockResolvedValueOnce([
        gasto({ id: 1, tipoPago: 'C' }),
        gasto({ id: 2, conceptoId: 9, concepto: { nombre: 'Visa' }, esTarjeta: true, items: [propagado] }),
      ])
      .mockResolvedValueOnce([])
    const body = await (await GET(get('?mes=10&anio=2026&today=2026-10-21'))).json()
    // Luz (1000 + 0) / 2, una sola vez
    expect(body.total_proximo_mes).toBe(500)
    expect(body.detalle_proximo_mes).toHaveLength(1)
  })
})
