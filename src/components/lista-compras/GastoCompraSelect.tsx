'use client'

import { useEffect, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import AppSelect from '@/components/shared/AppSelect'
import type { GastoCandidato } from '@/lib/compras-gasto'
import { fmtARS } from './formato'

interface Props {
  /** Fecha de la compra: decide qué gastos se ofrecen y en qué orden. */
  fecha: string
  value: number | null
  onChange: (id: number | null) => void
  /** Preseleccionar el gasto que ya tiene otras compras de ese día (sólo en altas). */
  sugerir?: boolean
  size?: 'small' | 'medium'
  sx?: any
}

const fechaCorta = (f: string) => f.split('-').reverse().slice(0, 2).join('/')

/** Gasto con el que se pagó una compra: los más cercanos a la fecha primero. Opcional. */
export default function GastoCompraSelect({ fecha, value, onChange, sugerir = false, size = 'small', sx }: Props) {
  const [gastos, setGastos] = useState<GastoCandidato[]>([])
  const [error, setError] = useState(false)
  // Si ya se eligió (o se quitó) a mano, la sugerencia no lo pisa.
  const tocado = useRef(false)

  useEffect(() => {
    if (!fecha) return
    let cancelado = false
    const params = new URLSearchParams({ fecha })
    // El elegido viaja siempre: al cambiar la fecha no puede desaparecer de las opciones.
    if (value != null) params.set('gasto_id', String(value))
    fetch(`/api/lista-compras/gastos?${params}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: GastoCandidato[]) => {
        if (cancelado) return
        setGastos(data)
        setError(false)
        if (sugerir && !tocado.current) onChange(data.find((g) => g.sugerido)?.id ?? null)
      })
      .catch(() => { if (!cancelado) setError(true) })
    return () => { cancelado = true }
  }, [fecha, value]) // eslint-disable-line react-hooks/exhaustive-deps

  const elegido = gastos.find((g) => g.id === value)
  const ayuda = error
    ? 'No se pudieron cargar los gastos'
    : elegido && elegido.asociado > 0
      ? `Compras ya asociadas: ${fmtARS(elegido.asociado)} de ${fmtARS(elegido.total_ars)}`
      : undefined

  return (
    <AppSelect
      label="Gasto (opcional)"
      emptyLabel="Sin asociar"
      size={size}
      sx={sx}
      fullWidth
      error={error}
      helperText={ayuda}
      value={value}
      onChange={(v) => { tocado.current = true; onChange(v == null ? null : Number(v)) }}
      options={gastos.map((g) => ({
        value: g.id,
        label: `${g.descripcion} · ${fmtARS(g.total_ars)} · ${fechaCorta(g.fecha)}`,
        render: () => (
          <Box>
            <Typography variant="body2">{g.descripcion} · {fmtARS(g.total_ars)}</Typography>
            <Typography variant="caption" color="text.secondary">
              {fechaCorta(g.fecha)}{g.dias === 0 ? ' (mismo día)' : ''}{g.tarjeta ? ` · ${g.tarjeta}` : ''}
              {g.asociado > 0 ? ` · ${fmtARS(g.asociado)} asociados` : ''}
            </Typography>
          </Box>
        ),
      }))}
    />
  )
}
