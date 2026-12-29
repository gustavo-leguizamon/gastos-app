'use client'

import { useEffect, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'
import toast from 'react-hot-toast'
import AppDateField from '@/components/shared/AppDateField'
import { aCantidadBase, desdeCantidadBase, entradaDePrecio, precargaCompra, precioUnitarioDeEntrada, type ModoPrecio } from '@/lib/lista-compras-compute'
import type { ListaCompraCompra, ListaCompraItem } from '@/lib/types'
import CampoCantidad from './CampoCantidad'
import CampoPrecio from './CampoPrecio'
import GastoCompraSelect from './GastoCompraSelect'
import { fmtARS, fmtCantidad, hoyLocal, parseNum, precioCampo } from './formato'
import type { CompraInput } from './useListaCompras'

interface Props {
  open: boolean
  /** Línea a la que se le registra la compra. */
  item: ListaCompraItem | null
  /** Compra en edición, o `null` para registrar una nueva. */
  compra: ListaCompraCompra | null
  onClose: () => void
  onGuardar: (itemId: number, input: CompraInput, compraId?: number) => Promise<boolean>
}

/**
 * Registrar o editar una compra de una línea: cuánto se compró, a qué precio y cuándo. Al alta se
 * ofrece lo que falta para completar y el último precio conocido (promedio actual o, si no hay,
 * el de la referencia). El precio se puede cargar **unitario** (por kg/litro si la unidad es g/ml)
 * o como **total pagado**, y se calcula el otro: 500 g por $2.000 → $4.000 por kg. Con unidad g/ml
 * arranca en "total pagado" (es lo que dice el ticket); con las demás, en unitario.
 */
/** Lo tipeado en la unidad elegida → unidad del artículo; `null` vacío, NaN si no es un número. */
function cantidadBase(texto: string, kg: boolean): number | null {
  const n = parseNum(texto)
  return n == null || !Number.isFinite(n) ? n : aCantidadBase(n, kg)
}

export default function CompraDialog({ open, item, compra, onClose, onGuardar }: Props) {
  const [cantidad, setCantidad] = useState('')
  // En g/ml la cantidad se puede cargar en kg/l; se registra siempre en la unidad del artículo.
  const [cantidadKg, setCantidadKg] = useState(false)
  const [precio, setPrecio] = useState('')
  const [modo, setModo] = useState<ModoPrecio>('unitario')
  const [fecha, setFecha] = useState(hoyLocal())
  // Lo que sobró del mes anterior: cubre lo pedido como una compra, pero sin precio (ya se pagó).
  const [remanente, setRemanente] = useState(false)
  const [gastoId, setGastoId] = useState<number | null>(null)
  const [guardando, setGuardando] = useState(false)
  const base = item?.subunidad_de ?? null

  useEffect(() => {
    if (!open || !item) return
    const modoInicial: ModoPrecio = base ? 'total' : 'unitario'
    const precarga = precargaCompra(item, null)
    const cant = compra ? compra.cantidad : precarga.cantidad ?? item.cantidad
    const precioInicial = compra ? compra.precio_unitario : precarga.precio_unitario
    const entrada = precioInicial == null ? null : entradaDePrecio(modoInicial, precioInicial, cant, base)
    setModo(modoInicial)
    // Arranca en la unidad en que el artículo se muestra (kg/l si lo prefiere); se registra igual en g/ml.
    const enKg = item.mostrar_en_multiplo && base != null
    setCantidadKg(enKg)
    setCantidad(String(desdeCantidadBase(cant, enKg)))
    setPrecio(entrada == null ? '' : precioCampo(entrada))
    setFecha(compra ? compra.fecha : hoyLocal())
    setRemanente(compra?.remanente ?? false)
    setGastoId(compra?.gasto?.id ?? null)
    // Sólo al abrir o cambiar de línea/compra: si la lista se recarga con el diálogo abierto, no pisa lo tipeado.
  }, [open, item?.id, compra?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!item) return null

  /** Al cambiar entre unitario y total, el campo se convierte (no queda un número con otro significado). */
  const cambiarModo = (nuevo: ModoPrecio) => {
    const c = cantidadBase(cantidad, cantidadKg)
    const p = parseNum(precio)
    if (p != null && Number.isFinite(p) && p >= 0) {
      const unitario = precioUnitarioDeEntrada(modo, p, c != null && Number.isFinite(c) ? c : null, base)
      const entrada = unitario == null ? null : entradaDePrecio(nuevo, unitario, c != null && Number.isFinite(c) ? c : null, base)
      if (entrada != null) setPrecio(precioCampo(entrada))
    }
    setModo(nuevo)
  }

  /**
   * Al marcar "sobró del mes anterior" en una compra nueva se ofrece lo que se llevó de más el mes
   * pasado (lo que sobraría usando justo lo pedido); se corrige con lo que quedó de verdad.
   */
  const cambiarRemanente = (v: boolean) => {
    setRemanente(v)
    if (compra) return
    const enKg = cantidadKg
    if (v) setCantidad(item.excedente_anterior != null ? String(desdeCantidadBase(item.excedente_anterior, enKg)) : '')
    else setCantidad(String(desdeCantidadBase(precargaCompra(item, null).cantidad ?? item.cantidad, enKg)))
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const c = cantidadBase(cantidad, cantidadKg)
    const p = parseNum(precio)
    if (remanente) {
      // 0 = "no sobró nada": es un dato (cierra el consumo del mes pasado), no un error.
      if (c == null || !Number.isFinite(c) || c < 0) return toast.error('La cantidad no es válida')
    } else if (c == null || !Number.isFinite(c) || c <= 0) return toast.error('La cantidad tiene que ser mayor a 0')
    if (!remanente && p !== null && (!Number.isFinite(p) || p < 0)) return toast.error('El precio no es válido')
    if (!fecha) return toast.error('Completá la fecha')
    setGuardando(true)
    const ok = await onGuardar(
      item.id,
      remanente
        ? { cantidad: c, precio_unitario: null, fecha, remanente: true }
        : { cantidad: c, precio_unitario: p == null ? null : precioUnitarioDeEntrada(modo, p, c, base), fecha, gasto_id: gastoId },
      compra?.id,
    )
    setGuardando(false)
    if (ok) onClose()
  }

  const c = cantidadBase(cantidad, cantidadKg)
  const p = parseNum(precio)
  const cantidadValida = c != null && Number.isFinite(c) ? c : null
  const unitario = p != null && Number.isFinite(p) ? precioUnitarioDeEntrada(modo, p, cantidadValida, base) : null
  const importe = !remanente && cantidadValida != null && unitario != null ? cantidadValida * unitario : null

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <Box component="form" onSubmit={submit}>
        <DialogTitle fontWeight={700}>
          {compra ? (remanente ? 'Editar sobrante' : 'Editar compra') : remanente ? 'Cargar sobrante' : 'Registrar compra'} · {item.nombre}
        </DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          <Box>
            <FormControlLabel
              control={<Switch checked={remanente} onChange={(e) => cambiarRemanente(e.target.checked)} />}
              label="Es lo que sobró del mes anterior"
            />
            {remanente && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                Cuenta como llevado pero no suma a lo gastado, y sirve para calcular cuánto usaste el mes pasado.
                Si no sobró nada, cargá 0.
                {!compra && item.excedente_anterior != null && item.excedente_anterior > 0 && (
                  <> El mes pasado llevaste {fmtCantidad(item.excedente_anterior, item)} de más.</>
                )}
              </Typography>
            )}
          </Box>
          <CampoCantidad
            label="Cantidad"
            value={cantidad}
            onChange={setCantidad}
            multiplo={cantidadKg}
            onMultiplo={setCantidadKg}
            unidad={item.unidad}
            base={base}
            referencia={compra ? compra.cantidad : item.faltante > 0 ? item.faltante : item.cantidad}
            size="medium"
            autoFocus
            helperText={!compra && !remanente && item.faltante > 0 ? `Faltan ${fmtCantidad(item.faltante, item)}` : undefined}
          />
          {/* Lo que sobró ya se pagó el mes pasado: no lleva precio. */}
          {!remanente && (
            <>
              <CampoPrecio
                modo={modo}
                onModo={cambiarModo}
                value={precio}
                onChange={setPrecio}
                base={base}
                unidad={item.unidad}
                cantidad={cantidadValida}
                size="medium"
                opcional
              />
              <Typography variant="caption" color="text.secondary" sx={{ mt: -1 }}>
                Sin precio, la compra suma cantidad pero no entra al promedio.
              </Typography>
            </>
          )}
          <AppDateField label="Fecha" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          {/* Un sobrante ya se pagó el mes pasado: no tiene gasto. */}
          {!remanente && <GastoCompraSelect fecha={fecha} value={gastoId} onChange={setGastoId} sugerir={!compra} size="medium" />}
          {importe != null && (
            <Typography variant="body2" color="text.secondary">Importe de esta compra: <b>{fmtARS(importe)}</b></Typography>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={guardando}>{compra ? 'Guardar' : remanente ? 'Cargar' : 'Registrar'}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}
