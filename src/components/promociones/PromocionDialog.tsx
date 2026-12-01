'use client'

import { useEffect, useMemo, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import toast from 'react-hot-toast'
import { TarjetaOpcion, tarjetaLabel, ordenarTarjetas } from '@/components/shared/TarjetaIconos'
import AppDateField from '@/components/shared/AppDateField'
import AppMultiSelect from '@/components/shared/AppMultiSelect'
import AppTextField from '@/components/shared/AppTextField'
import PaymentsIcon from '@mui/icons-material/Payments'
import AppToggle from '@/components/shared/AppToggle'
import { DIAS_CORTOS, DIAS_SEMANA } from '@/lib/promociones-compute'
import { tarjetasVisiblesEn } from '@/lib/tarjetas-baja'
import type { Promocion, Tarjeta } from '@/lib/types'

/** Concepto, categoría o etiqueta: lo único que el dialog necesita de cada uno. */
interface Opcion { id: number; nombre: string }

interface Props {
  open: boolean
  onClose: () => void
  onSaved: () => void
  /** Promo en edición, o `null` para un alta. */
  editando: Promocion | null
  tarjetas: Tarjeta[]
  /** Período que se está mirando: decide qué tarjetas (no dadas de baja) se ofrecen. */
  mes: number
  anio: number
}

/** Valor centinela de "Débito / Efectivo" dentro de la lista de medios (el resto son ids de tarjeta). */
const EFECTIVO = 'efectivo'
const EFECTIVO_OPCION = {
  value: EFECTIVO,
  label: 'Débito / Efectivo',
  render: () => (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
      <PaymentsIcon sx={{ fontSize: 22, color: 'success.main' }} />
      <span>Débito / Efectivo</span>
    </Box>
  ),
}

const fmtARS = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n)

export default function PromocionDialog({ open, onClose, onSaved, editando, tarjetas, mes, anio }: Props) {
  const [conceptos, setConceptos] = useState<Opcion[]>([])
  const [categorias, setCategorias] = useState<Opcion[]>([])
  const [etiquetas, setEtiquetas] = useState<Opcion[]>([])
  const [lugar, setLugar] = useState('')
  const [conceptoIds, setConceptoIds] = useState<number[]>([])
  const [categoriaIds, setCategoriaIds] = useState<number[]>([])
  const [etiquetaIds, setEtiquetaIds] = useState<number[]>([])
  const [tipo, setTipo] = useState<Promocion['tipo']>('porcentaje')
  const [porcentaje, setPorcentaje] = useState('')
  const [montoReintegro, setMontoReintegro] = useState('')
  const [compraMinima, setCompraMinima] = useState('')
  const [tope, setTope] = useState('')
  const [dias, setDias] = useState<number[]>([])
  const [tarjetaIds, setTarjetaIds] = useState<number[]>([])
  const [efectivo, setEfectivo] = useState(false)
  const [modalidad, setModalidad] = useState<Promocion['modalidad']>('virtual')
  const [activa, setActiva] = useState(true)
  const [notas, setNotas] = useState('')
  const [vigenteDesde, setVigenteDesde] = useState('')
  const [vigenteHasta, setVigenteHasta] = useState('')
  const [diaReinicio, setDiaReinicio] = useState('1')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    fetch('/api/conceptos').then(r => r.json()).then(setConceptos).catch(() => {})
    fetch('/api/categorias').then(r => r.json()).then(setCategorias).catch(() => {})
    fetch('/api/etiquetas').then(r => r.json()).then(setEtiquetas).catch(() => {})
    setLugar(editando?.lugar ?? '')
    setConceptoIds(editando?.concepto_ids ?? [])
    setCategoriaIds(editando?.categoria_ids ?? [])
    setEtiquetaIds(editando?.etiqueta_ids ?? [])
    setTipo(editando?.tipo ?? 'porcentaje')
    setPorcentaje(editando && editando.tipo !== 'monto_fijo' ? String(editando.porcentaje) : '')
    setMontoReintegro(editando?.monto_reintegro != null ? String(editando.monto_reintegro) : '')
    setCompraMinima(editando?.compra_minima != null ? String(editando.compra_minima) : '')
    setTope(editando ? String(editando.tope_mensual) : '')
    setDias(editando?.dias ?? [])
    setTarjetaIds(editando?.tarjeta_ids ?? [])
    setEfectivo(editando?.efectivo ?? false)
    setModalidad(editando?.modalidad ?? 'virtual')
    setActiva(editando?.activa ?? true)
    setNotas(editando?.notas ?? '')
    setVigenteDesde(editando?.vigente_desde ?? '')
    setVigenteHasta(editando?.vigente_hasta ?? '')
    setDiaReinicio(String(editando?.dia_reinicio ?? 1))
  }, [open, editando])

  // El reinicio sólo importa si la promo dura más que un mes: una vigencia dentro del mismo mes
  // calendario es un único ciclo.
  const variosMeses = !(vigenteDesde && vigenteHasta && vigenteDesde.slice(0, 7) === vigenteHasta.slice(0, 7))
  const diaReinicioNum = variosMeses ? Number(diaReinicio) : 1

  // Las dadas de baja no se ofrecen para promos nuevas, pero una ya elegida se conserva.
  const opcionesMedios = useMemo(
    () => [EFECTIVO_OPCION, ...ordenarTarjetas(tarjetasVisiblesEn(tarjetas, mes, anio, tarjetaIds)).map(t => ({
      // Mismo formato que el select de tarjeta en la carga de gastos: ícono + "Banco (Marca)".
      value: t.id,
      label: tarjetaLabel(t),
      render: () => <TarjetaOpcion t={t} />,
    }))],
    [tarjetas, mes, anio, tarjetaIds],
  )

  const fijo = tipo === 'monto_fijo'
  const pct = Number(porcentaje.replace(',', '.'))
  const montoNum = Number(montoReintegro.replace(',', '.'))
  const minimaNum = compraMinima.trim() ? Number(compraMinima.replace(',', '.')) : 0
  // En monto fijo el tope es opcional: vacío = un solo reintegro por ciclo.
  const topeNum = fijo && !tope.trim() ? montoNum : Number(tope.replace(',', '.'))
  // El dato que hace útil la promo: cuánto hay que gastar para exprimir el tope.
  const gastoMinimo = !fijo && pct > 0 && topeNum > 0 ? topeNum / (pct / 100) : null
  const comprasTope = fijo && montoNum > 0 && topeNum > 0 ? Math.ceil(topeNum / montoNum - 1e-9) : null

  const submit = async () => {
    if (!lugar.trim()) return toast.error('Poné el lugar de la promo')
    if (!fijo && !(pct > 0 && pct <= 100)) return toast.error('El porcentaje debe estar entre 0 y 100')
    if (fijo && !(montoNum > 0)) return toast.error('Poné cuánto te reintegran por compra')
    if (!(minimaNum >= 0)) return toast.error('La compra mínima no puede ser negativa')
    if (!(topeNum > 0)) return toast.error('El tope mensual debe ser mayor a 0')
    if (dias.length === 0) return toast.error('Elegí al menos un día')
    if (tarjetaIds.length === 0 && !efectivo) return toast.error('Elegí al menos un medio de pago')
    if (vigenteDesde && vigenteHasta && vigenteHasta < vigenteDesde) return toast.error('La vigencia termina antes de empezar')
    if (!(Number.isInteger(diaReinicioNum) && diaReinicioNum >= 1 && diaReinicioNum <= 31)) {
      return toast.error('El día de reinicio debe estar entre 1 y 31')
    }

    setSaving(true)
    try {
      const res = await fetch(editando ? `/api/promociones/${editando.id}` : '/api/promociones', {
        method: editando ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lugar,
          concepto_ids: conceptoIds,
          categoria_ids: categoriaIds,
          etiqueta_ids: etiquetaIds,
          tipo,
          porcentaje: fijo ? null : pct,
          tope_mensual: fijo && !tope.trim() ? null : topeNum,
          monto_reintegro: fijo ? montoNum : null,
          compra_minima: minimaNum > 0 ? minimaNum : null,
          dias,
          tarjeta_ids: tarjetaIds,
          efectivo,
          modalidad,
          activa,
          notas,
          vigente_desde: vigenteDesde || null,
          vigente_hasta: vigenteHasta || null,
          dia_reinicio: diaReinicioNum,
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) return toast.error(d.error ?? 'Error al guardar')
      toast.success(editando ? 'Promoción actualizada' : 'Promoción creada')
      onSaved()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle fontWeight={700}>{editando ? 'Editar promoción' : 'Nueva promoción'}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          <AppTextField label="Lugar" size="small" fullWidth value={lugar} onChange={e => setLugar(e.target.value)} autoFocus />

          <Box>
            <Typography variant="caption" color="text.secondary">Tipo de reintegro</Typography>
            <ToggleButtonGroup
              exclusive
              fullWidth
              size="small"
              value={tipo}
              onChange={(_, v) => v && setTipo(v)}
            >
              <ToggleButton value="porcentaje">Porcentaje</ToggleButton>
              <ToggleButton value="monto_fijo">Monto fijo</ToggleButton>
            </ToggleButtonGroup>
          </Box>

          {fijo ? (
            <Box sx={{ display: 'flex', gap: 2, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
              <AppTextField
                label="Reintegro por compra ($)" size="small" fullWidth value={montoReintegro}
                onChange={e => setMontoReintegro(e.target.value)} inputProps={{ inputMode: 'decimal' }}
              />
              <AppTextField
                label="Compra mínima ($)" size="small" fullWidth value={compraMinima}
                onChange={e => setCompraMinima(e.target.value)} inputProps={{ inputMode: 'decimal' }}
              />
              <AppTextField
                label="Tope por mes ($, opcional)" size="small" fullWidth value={tope}
                onChange={e => setTope(e.target.value)} inputProps={{ inputMode: 'decimal' }}
              />
            </Box>
          ) : (
            <Box sx={{ display: 'flex', gap: 2, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
              <AppTextField
                label="Reintegro %" size="small" fullWidth value={porcentaje}
                onChange={e => setPorcentaje(e.target.value)} inputProps={{ inputMode: 'decimal' }}
              />
              <AppTextField
                label="Compra mínima ($, opcional)" size="small" fullWidth value={compraMinima}
                onChange={e => setCompraMinima(e.target.value)} inputProps={{ inputMode: 'decimal' }}
              />
              <AppTextField
                label="Tope por mes ($)" size="small" fullWidth value={tope}
                onChange={e => setTope(e.target.value)} inputProps={{ inputMode: 'decimal' }}
              />
            </Box>
          )}

          {gastoMinimo != null && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: -1 }}>
              Para aprovechar el tope completo tenés que gastar <b>{fmtARS(gastoMinimo)}</b> en el mes
              {minimaNum > 0 ? <>, en compras de al menos <b>{fmtARS(minimaNum)}</b></> : ''}.
            </Typography>
          )}
          {comprasTope != null && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: -1 }}>
              Cada compra{minimaNum > 0 ? <> de al menos <b>{fmtARS(minimaNum)}</b></> : null} te devuelve{' '}
              <b>{fmtARS(montoNum)}</b>.{' '}
              {comprasTope === 1
                ? 'Vale una sola vez por mes (sin tope, o con tope igual al reintegro).'
                : <>Para el tope completo hacen falta <b>{comprasTope}</b> compras en el mes.</>}
            </Typography>
          )}

          <Box>
            <Typography variant="caption" color="text.secondary">Días</Typography>
            <ToggleButtonGroup
              value={dias}
              onChange={(_, v: number[]) => setDias(v)}
              size="small"
              fullWidth
              sx={{ display: 'flex', mt: 0.5 }}
            >
              {DIAS_CORTOS.map((d, i) => (
                <ToggleButton key={i} value={i} aria-label={DIAS_SEMANA[i]} sx={{ flex: 1, px: 0.5 }}>{d}</ToggleButton>
              ))}
            </ToggleButtonGroup>
            <Box sx={{ display: 'flex', gap: 1, mt: 0.5 }}>
              <Button size="small" onClick={() => setDias([0, 1, 2, 3, 4])}>Lun–Vie</Button>
              <Button size="small" onClick={() => setDias([5, 6])}>Fin de semana</Button>
              <Button size="small" onClick={() => setDias([0, 1, 2, 3, 4, 5, 6])}>Todos</Button>
            </Box>
          </Box>

          <AppMultiSelect
            label="Medios de pago"
            size="small"
            fullWidth
            options={opcionesMedios}
            value={efectivo ? [EFECTIVO, ...tarjetaIds] : tarjetaIds}
            onChange={v => {
              setEfectivo(v.includes(EFECTIVO))
              setTarjetaIds(v.filter(x => x !== EFECTIVO).map(Number))
            }}
          />

          <Box>
            <Typography variant="caption" color="text.secondary">Modalidad</Typography>
            <ToggleButtonGroup
              exclusive
              fullWidth
              size="small"
              value={modalidad}
              onChange={(_, v) => v && setModalidad(v)}
            >
              <ToggleButton value="presencial">Presencial</ToggleButton>
              <ToggleButton value="virtual">Virtual</ToggleButton>
              <ToggleButton value="ambas">Ambas</ToggleButton>
            </ToggleButtonGroup>
          </Box>

          <AppMultiSelect
            label="Conceptos vinculados (opcional)"
            size="small"
            fullWidth
            options={conceptos.map(c => ({ value: c.id, label: c.nombre }))}
            value={conceptoIds}
            onChange={v => {
              const ids = v.map(Number)
              setConceptoIds(ids)
              if (ids.length && !lugar.trim()) setLugar(conceptos.find(c => c.id === ids[0])?.nombre ?? '')
            }}
          />
          <AppMultiSelect
            label="Categorías vinculadas (opcional)"
            size="small"
            fullWidth
            options={categorias.map(c => ({ value: c.id, label: c.nombre }))}
            value={categoriaIds}
            onChange={v => setCategoriaIds(v.map(Number))}
          />
          <AppMultiSelect
            label="Etiquetas vinculadas (opcional)"
            size="small"
            fullWidth
            options={etiquetas.map(e => ({ value: e.id, label: e.nombre }))}
            value={etiquetaIds}
            onChange={v => setEtiquetaIds(v.map(Number))}
          />
          <Typography variant="caption" color="text.secondary" sx={{ mt: -1.5 }}>
            Al cargar un gasto de cualquiera de esos conceptos, categorías o etiquetas con uno de estos medios de
            pago, la promo se te sugiere y queda asociada (alcanza con que coincida uno). Sin vincular nada no se
            sugiere: sólo suman los gastos que asocies a mano y los usos manuales.
          </Typography>

          <Box sx={{ display: 'flex', gap: 2 }}>
            <AppDateField label="Vigente desde (opcional)" size="small" fullWidth value={vigenteDesde} onChange={e => setVigenteDesde(e.target.value)} />
            <AppDateField label="Vigente hasta (opcional)" size="small" fullWidth value={vigenteHasta} onChange={e => setVigenteHasta(e.target.value)} />
          </Box>
          <Typography variant="caption" color="text.secondary" sx={{ mt: -1.5 }}>
            Fuera de ese rango no se sugiere ni cuenta en el mes. Sirve cuando la promo arranca o termina a mitad de mes.
          </Typography>

          {variosMeses && (
            <>
              <AppTextField
                label="El tope se reinicia el día"
                size="small"
                fullWidth
                value={diaReinicio}
                onChange={e => setDiaReinicio(e.target.value.replace(/\D/g, '').slice(0, 2))}
                inputProps={{ inputMode: 'numeric' }}
              />
              <Typography variant="caption" color="text.secondary" sx={{ mt: -1.5 }}>
                Casi siempre el 1. Si es otro día (por ejemplo el 5), el tope corre del 5 al 4 del mes siguiente: lo que
                no usaste del tope se pierde al reiniciarse, pero lo que ya te reintegraron queda como saldo a favor
                hasta que lo uses o venza.
              </Typography>
            </>
          )}

          <AppTextField label="Notas" size="small" fullWidth multiline minRows={2} value={notas} onChange={e => setNotas(e.target.value)} />
          <AppToggle label="Promoción activa" checked={activa} onChange={e => setActiva(e.target.checked)} />
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancelar</Button>
        <Button onClick={submit} variant="contained" disabled={saving}>Guardar</Button>
      </DialogActions>
    </Dialog>
  )
}
