import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { computeResumen } from '@/lib/resumen-compute'
import { buildIngresosWhere } from '@/lib/ingresos-compute'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const mes = searchParams.get('mes')
  const anio = searchParams.get('anio')
  const casa_id = searchParams.get('casa_id')
  const todayParam = searchParams.get('today')
  const d = new Date()
  const today = todayParam ?? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

  const where: any = {}
  if (mes) where.mes = Number(mes)
  if (anio) where.anio = Number(anio)
  if (casa_id) where.casaId = Number(casa_id)

  // Leer y crear sólo si falta: un upsert escribiría la fila en cada carga del dashboard.
  const settings = await prisma.settings.findUnique({ where: { id: 1 } })
    ?? await prisma.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } })
  const mesesAtras = settings.estimMesesAtras

  const baseWhere: any = {}
  if (casa_id) baseWhere.casaId = Number(casa_id)
  const mesNum = mes ? Number(mes) : new Date().getMonth() + 1
  const anioNum = anio ? Number(anio) : new Date().getFullYear()

  // Genera la lista de {mes, anio} para los `mesesAtras` meses previos
  const prevMonths: { mes: number; anio: number }[] = []
  let pm = mesNum
  let pa = anioNum
  for (let i = 0; i < mesesAtras; i++) {
    if (pm === 1) { pm = 12; pa -= 1 } else { pm -= 1 }
    prevMonths.push({ mes: pm, anio: pa })
  }

  const [ingresos, gastos, previos] = await Promise.all([
    prisma.ingreso.findMany({ where: buildIngresosWhere(mes, anio, casa_id), select: { montoMoneda: true, tipoCambio: true } }),
    // El concepto (del gasto y de cada sub-item) sólo hace falta para rotular el detalle del estimado.
    prisma.gasto.findMany({
      where,
      include: {
        pagos: true,
        concepto: { select: { nombre: true } },
        items: { include: { concepto: { select: { nombre: true } } } },
      },
    }),
    // Todos los meses previos en una sola consulta, en vez de una por mes.
    prevMonths.length > 0
      ? prisma.gasto.findMany({ where: { ...baseWhere, OR: prevMonths }, include: { items: true } })
      : [],
  ])

  const prevGastos = prevMonths.map(p => previos.filter(g => g.mes === p.mes && g.anio === p.anio))

  const resumen = computeResumen(gastos, prevGastos, settings, today, ingresos, prevMonths)
  return NextResponse.json(resumen)
}
