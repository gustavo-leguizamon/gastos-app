import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/db', () => ({ prisma: { gasto: { findMany: vi.fn() } } }))

import { GET } from './route'
import { prisma } from '@/lib/db'

const mp = prisma as any
const get = (qs: string) => ({ url: `http://localhost/api/gastos/vencimientos${qs}` }) as any
const fila = (o: Record<string, any> = {}) => ({
  id: 1, fechaVencimiento: '2026-01-05', totalMoneda: 1000, tipoCambio: 1, confirmado: true, esTarjeta: false,
  casa: { nombre: 'Casa' }, concepto: { nombre: 'Luz' }, pagos: [], items: [], ...o,
})

beforeEach(() => { vi.clearAllMocks() })

describe('GET /api/gastos/vencimientos', () => {
  it('400 sin today válido, sin tocar la DB', async () => {
    for (const qs of ['', '?today=ayer', '?today=2026-13-01']) expect((await GET(get(qs))).status).toBe(400)
    expect(mp.gasto.findMany).not.toHaveBeenCalled()
  })

  it('mira el mes de today y el anterior (con cruce de año), sólo confirmados', async () => {
    mp.gasto.findMany.mockResolvedValue([])
    await GET(get('?today=2026-01-05'))
    expect(mp.gasto.findMany).toHaveBeenCalledTimes(1)
    expect(mp.gasto.findMany.mock.calls[0][0].where).toEqual({
      confirmado: true,
      OR: [{ mes: 1, anio: 2026 }, { mes: 12, anio: 2025 }],
    })
  })

  it('devuelve los de hoy y los atrasados con su restante, no los pagados ni los futuros', async () => {
    mp.gasto.findMany.mockResolvedValue([
      fila({ id: 1, pagos: [{ monto: 400 }] }),
      fila({ id: 2, fechaVencimiento: '2025-12-30' }),
      fila({ id: 3, pagos: [{ monto: 1000 }] }),
      fila({ id: 4, fechaVencimiento: '2026-01-06' }),
      fila({ id: 5, items: [{ id: 9, monto: 50, fecha: '2026-01-05', incluyeEnTotal: true, incluyeEnVencimiento: true, concepto: { nombre: 'Cuota' } }] }),
    ])
    const body = await (await GET(get('?today=2026-01-05'))).json()
    expect(body.map((v: any) => [v.key, v.estado, v.monto])).toEqual([
      ['g-2', 'vencido', 1000], ['g-1', 'hoy', 600], ['i-9', 'hoy', 50],
    ])
    expect(body[2]).toMatchObject({ descripcion: 'Cuota', parent: 'Luz', casa_nombre: 'Casa' })
  })
})
