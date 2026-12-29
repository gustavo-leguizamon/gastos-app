import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/db', () => ({
  prisma: {
    listaCompraItem: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
    articulo: { findFirst: vi.fn(), create: vi.fn() },
    unidad: { findUnique: vi.fn() },
    rubro: { findUnique: vi.fn() },
  },
}))

import { GET, POST } from './route'
import { prisma } from '@/lib/db'

const mp = prisma as any
const get = (qs: string) => ({ url: `http://localhost/api/lista-compras${qs}` }) as any
const post = (body: any) => ({ json: async () => body }) as any

const fila = {
  id: 1, articuloId: 7, mes: 11, anio: 2026, cantidad: 2, precioUnitario: null, cantidadComprada: 0,
  articulo: { id: 7, nombre: 'Leche', unidadId: 2, unidad: { id: 2, nombre: 'l' }, rubroId: 5, rubro: { id: 5, nombre: 'Almacén' } },
}

beforeEach(() => {
  vi.clearAllMocks()
  mp.unidad.findUnique.mockResolvedValue({ id: 2, nombre: 'l' })
  mp.rubro.findUnique.mockResolvedValue({ id: 5, nombre: 'Almacén' })
})

describe('GET /api/lista-compras', () => {
  it('400 sin período válido, sin tocar la DB', async () => {
    const res = await GET(get('?mes=13&anio=2026'))
    expect(res.status).toBe(400)
    expect(mp.listaCompraItem.findMany).not.toHaveBeenCalled()
  })

  it('la referencia es el último precio ANTERIOR al mes, y el histórico va en una sola query', async () => {
    mp.listaCompraItem.findMany
      .mockResolvedValueOnce([fila])
      .mockResolvedValueOnce([
        { articuloId: 7, cantidad: 1, cantidadComprada: 1, precioUnitario: 900, mes: 10, anio: 2026, compras: [] },
        // El precio del propio mes no es referencia, y otro artículo no se mezcla.
        { articuloId: 7, cantidad: 2, cantidadComprada: 0, precioUnitario: 1500, mes: 11, anio: 2026, compras: [] },
        { articuloId: 8, cantidad: 1, cantidadComprada: 1, precioUnitario: 50, mes: 10, anio: 2026, compras: [] },
      ])
    const res = await GET(get('?mes=11&anio=2026'))
    expect(mp.listaCompraItem.findMany).toHaveBeenCalledTimes(2)
    const [lista, historico] = mp.listaCompraItem.findMany.mock.calls
    expect(lista[0].where).toEqual({ mes: 11, anio: 2026 })
    expect(historico[0].where).toEqual({
      articulo: { items: { some: { mes: 11, anio: 2026 } } },
      OR: [{ anio: { lt: 2026 } }, { anio: 2026, mes: { lt: 11 } }, { anio: 2026, mes: 11 }],
    })
    expect(historico[0].select).toMatchObject({ precioUnitario: true })
    const body = await res.json()
    expect(body.items[0].referencia).toEqual({ precio_unitario: 900, cantidad: 1, mes: 10, anio: 2026 })
    // 2 × 900 de referencia, nada gastado todavía.
    expect(body.totales).toMatchObject({ items: 1, estimado: 1800, gastado: 0 })
  })

  it('sugerencia: una query del histórico hasta el mes inclusive, con los sobrantes de cada línea', async () => {
    mp.listaCompraItem.findMany
      .mockResolvedValueOnce([{ ...fila, cantidadComprada: 1, compras: [{ id: 3, cantidad: 1, precioUnitario: null, fecha: '2026-11-01', remanente: true }] }])
      .mockResolvedValueOnce([
        { articuloId: 7, mes: 10, anio: 2026, cantidad: 2, cantidadComprada: 4, compras: [] },
        { articuloId: 7, mes: 11, anio: 2026, cantidad: 2, cantidadComprada: 1, compras: [{ cantidad: 1, remanente: true }] },
      ])
    const res = await GET(get('?mes=11&anio=2026'))
    const consumo = mp.listaCompraItem.findMany.mock.calls[1][0]
    expect(consumo.where).toEqual({
      articulo: { items: { some: { mes: 11, anio: 2026 } } },
      OR: [{ anio: { lt: 2026 } }, { anio: 2026, mes: { lt: 11 } }, { anio: 2026, mes: 11 }],
    })
    expect(consumo.select.compras).toEqual({ select: { cantidad: true, remanente: true } })
    const body = await res.json()
    const [item] = body.items
    // Octubre: tuve 4, sobró 1 → usé 3. Se llevó 2 de más.
    expect(item.remanente).toBe(1)
    expect(item.excedente_anterior).toBe(2)
    expect(item.sugerencia).toMatchObject({ cantidad: 3, meses: [{ mes: 10, consumo: 3 }] })
    // El sobrante no suma a lo gastado.
    expect(body.totales.gastado).toBe(0)
  })

  it('"Llevo" a mano sin compras cuenta como el sobrante y cierra el consumo del mes pasado', async () => {
    mp.listaCompraItem.findMany
      .mockResolvedValueOnce([{ ...fila, mes: 12, cantidadComprada: 2, compras: [] }])
      .mockResolvedValueOnce([
        { articuloId: 7, mes: 11, anio: 2026, cantidad: 4, cantidadComprada: 5, compras: [{ cantidad: 5, remanente: false }] },
        { articuloId: 7, mes: 12, anio: 2026, cantidad: 2, cantidadComprada: 2, compras: [] },
      ])
    const body = await (await GET(get('?mes=12&anio=2026'))).json()
    // Noviembre: tuve 5, sobraron 2 (cargados a mano en diciembre) → usé 3.
    expect(body.items[0]).toMatchObject({ remanente: 2, sugerencia: { cantidad: 3 } })
    expect(body.totales.gastado).toBe(0)
  })

  it('lista vacía: sin items y totales en 0', async () => {
    mp.listaCompraItem.findMany.mockResolvedValue([])
    const body = await (await GET(get('?mes=11&anio=2026'))).json()
    expect(body.items).toEqual([])
    expect(body.totales).toMatchObject({ items: 0, estimado: 0 })
  })
})

describe('POST /api/lista-compras', () => {
  it('400 si la unidad o el rubro elegidos no existen, sin crear nada', async () => {
    mp.unidad.findUnique.mockResolvedValueOnce(null)
    expect((await POST(post({ nombre: 'Leche', unidad_id: 99, mes: 11, anio: 2026 }))).status).toBe(400)
    mp.rubro.findUnique.mockResolvedValueOnce(null)
    expect((await POST(post({ nombre: 'Leche', unidad_id: 2, rubro_id: 99, mes: 11, anio: 2026 }))).status).toBe(400)
    expect(mp.articulo.create).not.toHaveBeenCalled()
    expect(mp.listaCompraItem.create).not.toHaveBeenCalled()
  })

  it('400 con body inválido, sin tocar la DB', async () => {
    const res = await POST(post({ nombre: '', unidad_id: 2, mes: 11, anio: 2026 }))
    expect(res.status).toBe(400)
    expect(mp.articulo.findFirst).not.toHaveBeenCalled()
  })

  it('reutiliza el artículo existente (case-insensitive) y crea la línea', async () => {
    mp.articulo.findFirst.mockResolvedValue({ id: 7 })
    mp.listaCompraItem.findUnique.mockResolvedValue(null)
    mp.listaCompraItem.create.mockResolvedValue(fila)
    const res = await POST(post({ nombre: 'leche', unidad_id: 2, cantidad: 2, mes: 11, anio: 2026 }))
    expect(res.status).toBe(201)
    expect(mp.articulo.findFirst.mock.calls[0][0].where).toEqual({ nombre: { equals: 'leche', mode: 'insensitive' } })
    expect(mp.articulo.create).not.toHaveBeenCalled()
    expect(mp.listaCompraItem.create.mock.calls[0][0].data).toEqual({
      articuloId: 7, mes: 11, anio: 2026, cantidad: 2, precioUnitario: null,
    })
  })

  it('crea el artículo si no existe', async () => {
    mp.articulo.findFirst.mockResolvedValue(null)
    mp.articulo.create.mockResolvedValue({ id: 9 })
    mp.listaCompraItem.findUnique.mockResolvedValue(null)
    mp.listaCompraItem.create.mockResolvedValue(fila)
    await POST(post({ nombre: 'Yerba', unidad_id: 2, rubro_id: 5, mes: 11, anio: 2026 }))
    expect(mp.articulo.create.mock.calls[0][0].data).toEqual({ nombre: 'Yerba', unidadId: 2, rubroId: 5, mostrarEnMultiplo: false })
  })

  it('un artículo nuevo cargado en kg queda guardado para verse en kg', async () => {
    mp.articulo.findFirst.mockResolvedValue(null)
    mp.articulo.create.mockResolvedValue({ id: 9 })
    mp.listaCompraItem.findUnique.mockResolvedValue(null)
    mp.listaCompraItem.create.mockResolvedValue(fila)
    await POST(post({ nombre: 'Yerba', unidad_id: 2, cantidad: 1000, mostrar_en_multiplo: true, mes: 11, anio: 2026 }))
    expect(mp.articulo.create.mock.calls[0][0].data).toMatchObject({ mostrarEnMultiplo: true })
  })

  it('409 si el artículo ya está en el mes (no duplica)', async () => {
    mp.articulo.findFirst.mockResolvedValue({ id: 7 })
    mp.listaCompraItem.findUnique.mockResolvedValue(fila)
    const res = await POST(post({ nombre: 'Leche', unidad_id: 2, mes: 11, anio: 2026 }))
    expect(res.status).toBe(409)
    expect(mp.listaCompraItem.create).not.toHaveBeenCalled()
  })
})
