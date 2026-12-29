import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { candidatosDeCompra, whereGastosDeCompra } from '@/lib/compras-gasto'
import { fechaValida } from '@/lib/lista-compras-compute'

/**
 * Gastos a los que se puede asociar una compra de la lista, los más cercanos a su `fecha` primero.
 * `gasto_id` (opcional) incluye siempre ese gasto: el ya asociado no puede desaparecer del select.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const fecha = searchParams.get('fecha')
  if (!fechaValida(fecha)) return NextResponse.json({ error: 'fecha (YYYY-MM-DD) es requerida' }, { status: 400 })
  const n = Number(searchParams.get('gasto_id'))
  const gastoId = Number.isInteger(n) && n > 0 ? n : null

  const filas = await prisma.gasto.findMany({
    where: whereGastosDeCompra(fecha, gastoId),
    include: {
      concepto: { select: { nombre: true } },
      tarjeta: { select: { nombre: true } },
      comprasLista: { select: { fecha: true, cantidad: true, precioUnitario: true } },
    },
  })
  return NextResponse.json(candidatosDeCompra(filas, fecha, gastoId))
}
