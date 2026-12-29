import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { toGastoResponse } from '@/lib/gastos-compute'
import { shiftMonth } from '@/lib/fechas'
import { vencimientosPendientes } from '@/lib/vencimientos'

const FECHA_RE = /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/

/**
 * Vencimientos de hoy y atrasados para el popup de `/gastos`, con `today` = fecha local del usuario.
 * Mira el mes de `today` y el anterior (un atraso de fin de mes no desaparece el día 1), y trae sólo lo
 * que la regla usa: pedir los dos meses completos a `/api/gastos` era lo más pesado al abrir la pantalla.
 */
export async function GET(req: NextRequest) {
  const today = new URL(req.url).searchParams.get('today') ?? ''
  if (!FECHA_RE.test(today)) {
    return NextResponse.json({ error: 'today debe ser YYYY-MM-DD' }, { status: 400 })
  }
  const [anio, mes] = today.split('-').map(Number)

  const gastos = await prisma.gasto.findMany({
    // Los no confirmados nunca vencen (ver `vencimientosPendientes`).
    where: { confirmado: true, OR: [{ mes, anio }, shiftMonth(mes, anio, -1)] },
    select: {
      id: true, fechaVencimiento: true, totalMoneda: true, tipoCambio: true, confirmado: true, esTarjeta: true,
      casa: { select: { nombre: true } },
      concepto: { select: { nombre: true } },
      pagos: { select: { monto: true } },
      items: {
        select: {
          id: true, monto: true, fecha: true, incluyeEnTotal: true, incluyeEnVencimiento: true,
          concepto: { select: { nombre: true } },
        },
      },
    },
    orderBy: [{ fechaVencimiento: 'asc' }, { id: 'asc' }],
  })
  return NextResponse.json(vencimientosPendientes(gastos.map(toGastoResponse), today))
}
