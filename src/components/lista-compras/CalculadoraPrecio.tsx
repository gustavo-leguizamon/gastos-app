'use client'

import { useEffect, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import InputAdornment from '@mui/material/InputAdornment'
import Typography from '@mui/material/Typography'
import TextField from '@/components/shared/AppTextField'
import { aCantidadBase, aPrecioBase, compararPresentacion, precioSugerido } from '@/lib/lista-compras-compute'
import type { ListaCompraItem } from '@/lib/types'
import CampoCantidad from './CampoCantidad'
import { fmtARS, fmtPrecioUnitario, parseNum } from './formato'

interface Props {
  open: boolean
  item: ListaCompraItem
  onClose: () => void
}

/**
 * Calculadora de precio de una presentación: con el precio sugerido del artículo (el del mes o el
 * de la última compra, por kg/litro en g/ml) dice cuánto debería salir la cantidad que se mira y,
 * si se carga lo que cuesta esa presentación, si conviene. No guarda nada (`compararPresentacion`).
 */
export default function CalculadoraPrecio({ open, item, onClose }: Props) {
  const base = item.subunidad_de
  const sugerido = precioSugerido(item)
  const [cantidad, setCantidad] = useState('')
  const [kg, setKg] = useState(false)
  const [precio, setPrecio] = useState('')

  useEffect(() => {
    if (!open) return
    setCantidad('')
    setPrecio('')
    // En g/ml la cantidad de una presentación suele leerse en g (250 g, 500 ml): arranca ahí.
    setKg(false)
  }, [open, item.id])

  if (!sugerido) return null

  const n = parseNum(cantidad)
  const cantBase = n == null || !Number.isFinite(n) ? null : aCantidadBase(n, kg && base != null)
  const p = parseNum(precio)
  const r = cantBase == null ? null : compararPresentacion(sugerido.precio_unitario, cantBase, p)
  const porUnidad = (precioUnitario: number) =>
    base ? `${fmtARS(aPrecioBase(precioUnitario, base))}/${base}` : `${fmtPrecioUnitario(precioUnitario)}/${item.unidad}`
  const ref = item.referencia
  const origen = sugerido.origen === 'linea'
    ? (item.compras.length > 0 ? 'promedio de este mes' : 'precio de este mes')
    : `última compra${ref ? `, ${String(ref.mes).padStart(2, '0')}/${ref.anio}` : ''}`
  const color = r?.conveniencia === 'conviene' ? 'success' : r?.conveniencia === 'no_conviene' ? 'error' : 'info'

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Calcular precio · {item.nombre}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Precio sugerido: <b>{porUnidad(sugerido.precio_unitario)}</b> ({origen})
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
          <CampoCantidad
            label="Cantidad"
            value={cantidad}
            onChange={setCantidad}
            multiplo={kg}
            onMultiplo={setKg}
            unidad={item.unidad}
            base={base}
            autoFocus
            size="medium"
          />
          <TextField
            label="Precio de góndola"
            placeholder="opcional"
            value={precio}
            onChange={(e) => setPrecio(e.target.value)}
            inputProps={{ inputMode: 'decimal' }}
            InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
          />
        </Box>

        {r && (
          <Box sx={{ mt: 2, p: 1.5, borderRadius: 1, bgcolor: 'action.hover' }}>
            <Typography variant="body2">
              Al precio sugerido saldría <b>{fmtARS(r.precio_esperado)}</b>
            </Typography>
            {r.conveniencia && r.precio_unitario_presentacion != null && (
              <>
                <Typography variant="body2" sx={{ mt: 0.5 }}>
                  Esa presentación sale <b>{porUnidad(r.precio_unitario_presentacion)}</b>
                </Typography>
                <Typography variant="body1" fontWeight={700} color={`${color}.main`} sx={{ mt: 1 }}>
                  {r.conveniencia === 'igual' && 'Mismo precio que el sugerido'}
                  {r.conveniencia === 'conviene' && `Conviene: ${fmtARS(-r.diferencia!)} menos`}
                  {r.conveniencia === 'no_conviene' && `No conviene: ${fmtARS(r.diferencia!)} más`}
                  {r.conveniencia !== 'igual' && r.diferencia_pct != null &&
                    ` (${Math.abs(r.diferencia_pct).toLocaleString('es-AR', { maximumFractionDigits: 1 })}%)`}
                </Typography>
              </>
            )}
          </Box>
        )}
        {cantidad.trim() !== '' && !r && (
          <Typography variant="caption" color="error.main" sx={{ display: 'block', mt: 1 }}>
            La cantidad tiene que ser mayor a 0
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  )
}
