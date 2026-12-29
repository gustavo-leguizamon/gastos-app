import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { historialConsumo, INCLUDE_ITEM, resolveArticulo } from '@/lib/lista-compras-db'
import { consumoDeArticulo, parseItemBody, referenciaDe, toItemResponse, totalesLista } from '@/lib/lista-compras-compute'

/**
 * Lista del mes con, por línea, el último precio al que se compró el artículo antes de este mes y
 * la cantidad sugerida según lo que se usó los meses anteriores (sobrantes).
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const mes = Number(searchParams.get('mes'))
  const anio = Number(searchParams.get('anio'))
  if (!Number.isInteger(mes) || mes < 1 || mes > 12 || !Number.isInteger(anio)) {
    return NextResponse.json({ error: 'Período inválido' }, { status: 400 })
  }

  // En paralelo: el histórico filtra por relación ("artículos que están en este mes"), así no espera
  // a los ids de la lista. De esas mismas filas salen la referencia de precio y el consumo.
  const [filas, historial] = await Promise.all([
    prisma.listaCompraItem.findMany({
      where: { mes, anio },
      include: INCLUDE_ITEM,
      orderBy: { articulo: { nombre: 'asc' } },
    }),
    historialConsumo(prisma, { articulo: { items: { some: { mes, anio } } } }, mes, anio),
  ])

  const items = filas.map((f) => {
    const lineas = historial.get(f.articuloId) ?? []
    return toItemResponse(f, referenciaDe(lineas, { mes, anio }), consumoDeArticulo(lineas, { mes, anio }))
  })
  return NextResponse.json({ mes, anio, items, totales: totalesLista(items) })
}

export async function POST(req: NextRequest) {
  const data = parseItemBody(await req.json())
  if (!data) return NextResponse.json({ error: 'Datos del artículo inválidos' }, { status: 400 })

  // Unidad y rubro se eligen de los existentes (o se agregan antes por /unidades y /rubros).
  if (!(await prisma.unidad.findUnique({ where: { id: data.unidadId } }))) {
    return NextResponse.json({ error: 'La unidad no existe' }, { status: 400 })
  }
  if (data.rubroId != null && !(await prisma.rubro.findUnique({ where: { id: data.rubroId } }))) {
    return NextResponse.json({ error: 'El rubro no existe' }, { status: 400 })
  }

  const articuloId = await resolveArticulo(prisma, data)
  const yaEsta = await prisma.listaCompraItem.findUnique({
    where: { articuloId_mes_anio: { articuloId, mes: data.mes, anio: data.anio } },
  })
  if (yaEsta) return NextResponse.json({ error: 'El artículo ya está en la lista de este mes' }, { status: 409 })

  const fila = await prisma.listaCompraItem.create({
    data: {
      articuloId,
      mes: data.mes,
      anio: data.anio,
      cantidad: data.cantidad,
      precioUnitario: data.precioUnitario,
    },
    include: INCLUDE_ITEM,
  })
  return NextResponse.json(toItemResponse(fila, null), { status: 201 })
}
