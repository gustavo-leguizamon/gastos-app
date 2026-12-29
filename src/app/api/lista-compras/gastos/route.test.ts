import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/db', () => ({ prisma: { gasto: { findMany: vi.fn() } } }))

import { GET } from './route'
import { prisma } from '@/lib/db'

const mp = prisma as any
const req = (qs: string) => ({ url: `http://x/api/lista-compras/gastos?${qs}` }) as any

beforeEach(() => { vi.clearAllMocks() })

describe('GET /api/lista-compras/gastos', () => {
  it('400 sin fecha válida, sin tocar la DB', async () => {
    expect((await GET(req(''))).status).toBe(400)
    expect((await GET(req('fecha=2026-02-30'))).status).toBe(400)
    expect(mp.gasto.findMany).not.toHaveBeenCalled()
  })
  it('filtra por la fecha, incluye el gasto ya asociado y mapea a snake_case', async () => {
    mp.gasto.findMany.mockResolvedValue([{
      id: 8, totalMoneda: 100, tipoCambio: 1, fechaVencimiento: '2026-11-03', promocionFecha: null, createdAt: new Date('2026-11-09T15:00:00Z'),
      concepto: { nombre: 'Super' }, tarjeta: { nombre: 'Visa' }, comprasLista: [],
    }])
    const res = await GET(req('fecha=2026-11-03&gasto_id=8'))
    expect(mp.gasto.findMany.mock.calls[0][0].where.OR).toHaveLength(2)
    expect(mp.gasto.findMany.mock.calls[0][0].where.OR[1]).toEqual({ id: 8 })
    expect(await res.json()).toEqual([
      { id: 8, descripcion: 'Super', total_ars: 100, fecha: '2026-11-03', dias: 0, tarjeta: 'Visa', asociado: 0, sugerido: false },
    ])
  })
})
