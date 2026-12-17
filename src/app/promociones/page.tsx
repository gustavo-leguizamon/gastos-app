'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CircularProgress from '@mui/material/CircularProgress'
import FormControlLabel from '@mui/material/FormControlLabel'
import IconButton from '@mui/material/IconButton'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'
import AddIcon from '@mui/icons-material/Add'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import toast from 'react-hot-toast'
import ConfirmDialog from '@/components/shared/ConfirmDialog'
import MediosPromo from '@/components/promociones/MediosPromo'
import PromoCard from '@/components/promociones/PromoCard'
import PromocionDialog from '@/components/promociones/PromocionDialog'
import SaldosReintegros from '@/components/promociones/SaldosReintegros'
import SaldoUsoDialog from '@/components/promociones/SaldoUsoDialog'
import VencimientoReintegroDialog from '@/components/promociones/VencimientoReintegroDialog'
import SemanaPromos from '@/components/promociones/SemanaPromos'
import AsociarGastosDialog from '@/components/promociones/AsociarGastosDialog'
import UsoPromoDialog from '@/components/promociones/UsoPromoDialog'
import { useGastosStore } from '@/store/gastosStore'
import { shiftMonth } from '@/lib/fechas'
import { DIAS_SEMANA, coincideModalidad, completadaOVencida, diaSemanaDeFecha, ordenarPorDisponible, promosDeHoy, textoFaltaTope, textoReintegro, totalesPromociones } from '@/lib/promociones-compute'
import type { FiltroModalidad } from '@/lib/promociones-compute'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import type { Promocion, PromocionConProgreso, PromocionesResponse, ReintegroPromo, Tarjeta } from '@/lib/types'

/** Preferencia del navegador: esconder las promos sin nada por aprovechar. */
const CLAVE_OCULTAR = 'promociones-ocultar-terminadas'

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

const fmtARS = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n)

/** Fecha local `YYYY-MM-DD` (nunca `toISOString`, que es UTC y corre el día de noche en Argentina). */
function hoyLocal() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function Kpi({ label, valor, color, sub }: { label: string; valor: string; color?: string; sub?: string }) {
  return (
    <Card variant="outlined" sx={{ flex: 1, minWidth: 150 }}>
      <CardContent sx={{ '&:last-child': { pb: 2 } }}>
        <Typography variant="caption" color="text.secondary">{label}</Typography>
        <Typography variant="h5" fontWeight={800} color={color}>{valor}</Typography>
        {sub && <Typography variant="caption" color="text.secondary">{sub}</Typography>}
      </CardContent>
    </Card>
  )
}

export default function PromocionesPage() {
  // Comparte el período con el resto de la app: cambiar de mes acá lo cambia en Gastos.
  const filtros = useGastosStore(s => s.filtros)
  const setFiltros = useGastosStore(s => s.setFiltros)

  const [data, setData] = useState<PromocionesResponse | null>(null)
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>([])
  const [loading, setLoading] = useState(true)
  const [modalidadFiltro, setModalidadFiltro] = useState<FiltroModalidad>('todas')
  const [ocultarTerminadas, setOcultarTerminadas] = useState(false)
  const [dialogAbierto, setDialogAbierto] = useState(false)
  const [editando, setEditando] = useState<Promocion | null>(null)
  const [aBorrar, setABorrar] = useState<PromocionConProgreso | null>(null)
  const [usoDe, setUsoDe] = useState<PromocionConProgreso | null>(null)
  const [asociarDe, setAsociarDe] = useState<PromocionConProgreso | null>(null)
  const [saldoDe, setSaldoDe] = useState<PromocionConProgreso | null>(null)
  const [vencDe, setVencDe] = useState<{
    promocionId: number; lugar: string; mes: number; anio: number; actual: ReintegroPromo | null
  } | null>(null)

  const hoy = hoyLocal()
  const [hoyAnio, hoyMes] = hoy.split('-').map(Number)
  const esMesActual = filtros.mes === hoyMes && filtros.anio === hoyAnio
  const diaHoy = diaSemanaDeFecha(hoy)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      // En el mes actual se mira el ciclo EN CURSO de cada promo (con reinicio el 5, el 3 todavía
      // es el ciclo anterior); en otro mes, el ciclo que empieza en ese mes. El saldo es siempre a hoy.
      const qs = new URLSearchParams({ mes: String(filtros.mes), anio: String(filtros.anio), hoy })
      if (esMesActual) qs.set('actual', '1')
      const r = await fetch(`/api/promociones?${qs}`, { cache: 'no-store' })
      setData(r.ok ? await r.json() : null)
    } catch {
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [filtros.mes, filtros.anio, hoy, esMesActual])

  useEffect(() => { load() }, [load])
  useEffect(() => { fetch('/api/tarjetas').then(r => r.json()).then(setTarjetas).catch(() => {}) }, [])

  // Se lee al montar (no en el estado inicial: el server no tiene localStorage y desajustaría el HTML).
  useEffect(() => {
    try { setOcultarTerminadas(localStorage.getItem(CLAVE_OCULTAR) === '1') } catch { /* sin storage: se ven todas */ }
  }, [])
  const cambiarOcultar = (ocultar: boolean) => {
    setOcultarTerminadas(ocultar)
    try { localStorage.setItem(CLAVE_OCULTAR, ocultar ? '1' : '0') } catch { /* ignorar */ }
  }

  const todas = useMemo(() => data?.promociones ?? [], [data])
  const promos = useMemo(() => todas.filter(p => coincideModalidad(p, modalidadFiltro)), [todas, modalidadFiltro])
  const terminadas = useMemo(() => promos.filter(p => completadaOVencida(p, hoy)).length, [promos, hoy])
  const visibles = useMemo(
    () => (ocultarTerminadas ? promos.filter(p => !completadaOVencida(p, hoy)) : promos),
    [promos, ocultarTerminadas, hoy],
  )
  // Con filtro de modalidad, los KPIs se recalculan (los del server son de todas las promos). Ocultar
  // las terminadas no los toca: lo que ya reintegró una promo completada sigue siendo del mes.
  const t = useMemo(
    () => (data ? (modalidadFiltro === 'todas' ? data.totales : totalesPromociones(promos)) : undefined),
    [data, promos, modalidadFiltro],
  )
  // Tarjetas a mano para las que no tengan fila de promo todavía: orden de las cards = lo más
  // útil primero (activas con tope por aprovechar, después las completas y las inactivas).
  const ordenadas = useMemo(() => {
    const efectivas = (p: PromocionConProgreso) => p.activa && p.vigente
    return [...ordenarPorDisponible(visibles.filter(efectivas)), ...visibles.filter(p => !efectivas(p))]
  }, [visibles])
  const deHoy = useMemo(
    () => (esMesActual ? ordenarPorDisponible(promosDeHoy(visibles, hoy)) : []),
    [visibles, esMesActual, hoy],
  )

  const abrirNueva = () => { setEditando(null); setDialogAbierto(true) }
  const abrirEditar = (p: Promocion) => { setEditando(p); setDialogAbierto(true) }

  const handleBorrar = async () => {
    if (!aBorrar) return
    const res = await fetch(`/api/promociones/${aBorrar.id}`, { method: 'DELETE' })
    if (!res.ok) { toast.error('Error al borrar'); return }
    setABorrar(null)
    toast.success('Promoción eliminada')
    await load()
  }

  const handleBorrarUso = async (promoId: number, usoId: number) => {
    const res = await fetch(`/api/promociones/${promoId}/usos/${usoId}`, { method: 'DELETE' })
    if (!res.ok) { toast.error('Error al quitar el uso'); return }
    await load()
  }

  const handleBorrarSaldoUso = async (promoId: number, usoId: number) => {
    const res = await fetch(`/api/promociones/${promoId}/saldo-usos/${usoId}`, { method: 'DELETE' })
    if (!res.ok) { toast.error('Error al quitar el uso del saldo'); return }
    await load()
  }

  const irAMes = (delta: number) => {
    const n = shiftMonth(filtros.mes, filtros.anio, delta)
    setFiltros({ mes: n.mes, anio: n.anio })
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, p: { xs: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <IconButton onClick={() => irAMes(-1)} aria-label="Mes anterior"><ChevronLeftIcon /></IconButton>
          <Typography variant="h5" fontWeight={800} sx={{ minWidth: 190, textAlign: 'center' }}>
            {MESES[filtros.mes - 1]} {filtros.anio}
          </Typography>
          <IconButton onClick={() => irAMes(1)} aria-label="Mes siguiente"><ChevronRightIcon /></IconButton>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={abrirNueva}>Nueva promoción</Button>
      </Box>

      <SaldosReintegros
        promos={todas}
        hoy={hoy}
        onVencimiento={(p, l) => setVencDe({
          promocionId: p.id, lugar: p.lugar, mes: l.mes, anio: l.anio,
          actual: { vence_el: l.vence_el, utilizado: l.utilizado },
        })}
        onUsarSaldo={setSaldoDe}
      />

      {loading && !data && <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>}
      {!loading && !data && <Alert severity="error">No se pudieron cargar las promociones.</Alert>}

      {data && todas.length > 0 && (
        <Box sx={{ display: 'flex', alignItems: 'center', columnGap: 3, rowGap: 1, flexWrap: 'wrap' }}>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={modalidadFiltro}
            onChange={(_, v) => v && setModalidadFiltro(v)}
            aria-label="Modalidad"
          >
            <ToggleButton value="todas">Todas</ToggleButton>
            <ToggleButton value="presencial">Presencial</ToggleButton>
            <ToggleButton value="virtual">Virtual</ToggleButton>
          </ToggleButtonGroup>
          <FormControlLabel
            control={<Switch size="small" checked={ocultarTerminadas} onChange={e => cambiarOcultar(e.target.checked)} />}
            label={`Ocultar completadas y vencidas (${terminadas})`}
            slotProps={{ typography: { variant: 'body2' } }}
          />
        </Box>
      )}

      {data && todas.length > 0 && promos.length === 0 && (
        <Alert severity="info">No hay promociones {modalidadFiltro === 'presencial' ? 'presenciales' : 'virtuales'}.</Alert>
      )}

      {data && todas.length === 0 && (
        <Alert severity="info" action={<Button color="inherit" size="small" onClick={abrirNueva}>Crear la primera</Button>}>
          Todavía no cargaste promociones. Cargá lugar, % de reintegro, tope mensual, días y tarjetas, y acá vas a ver
          cuánto gastar para aprovechar cada tope.
        </Alert>
      )}

      {data && promos.length > 0 && t && (
        <>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <Kpi label="Reintegrado en el mes" valor={fmtARS(t.reintegrado)} color="success.main" />
            <Kpi label="Por reintegrar" valor={fmtARS(t.disponible)} color="primary.main" sub="Lo que todavía podés recuperar" />
            <Kpi label="Saldo a favor" valor={fmtARS(t.saldo)} color="secondary.main" sub="Reintegrado sin usar ni vencer" />
            <Kpi label="Tope total" valor={fmtARS(t.tope_total)} sub={`${t.completas} ${t.completas === 1 ? 'promo completa' : 'promos completas'}`} />
          </Box>

          {esMesActual && diaHoy != null && (
            <Card variant="outlined" sx={{ borderColor: 'primary.main' }}>
              <CardContent>
                <Typography variant="subtitle1" fontWeight={800} gutterBottom>
                  Hoy, {DIAS_SEMANA[diaHoy].toLowerCase()}
                </Typography>
                {deHoy.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    {ocultarTerminadas && promosDeHoy(promos, hoy).length > 0
                      ? 'Hoy no quedan promociones por aprovechar.'
                      : 'Hoy no hay promociones.'}
                  </Typography>
                ) : (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {deHoy.map(p => {
                      const completa = p.progreso.estado === 'tope_alcanzado'
                      return (
                        <Box key={p.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                          <Typography fontWeight={700} sx={{ minWidth: 120 }}>{p.lugar}</Typography>
                          <Typography fontWeight={800} color="primary.main">{textoReintegro(p)}</Typography>
                          <MediosPromo promo={p} size={20} />
                          <Typography variant="body2" color={completa ? 'success.main' : 'text.secondary'}>
                            {completa
                              ? 'Tope alcanzado este mes'
                              : `Podés recuperar ${fmtARS(p.progreso.disponible)} · ${textoFaltaTope(p, p.progreso)}`}
                          </Typography>
                        </Box>
                      )
                    })}
                  </Box>
                )}
              </CardContent>
            </Card>
          )}

          {visibles.length === 0 && (
            <Alert severity="info">Todas las promociones están completadas o vencidas.</Alert>
          )}

          {visibles.length > 0 && (<>
          <Box>
            <Typography variant="subtitle1" fontWeight={800} gutterBottom>Semana</Typography>
            <SemanaPromos promos={visibles} hoy={esMesActual ? diaHoy : null} onSelect={abrirEditar} />
          </Box>

          <Box>
            <Typography variant="subtitle1" fontWeight={800} gutterBottom>Progreso del mes</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, 1fr)' }, gap: 2 }}>
              {ordenadas.map(p => (
                <PromoCard
                  key={p.id}
                  promo={p}
                  hoy={esMesActual ? diaHoy : null}
                  hoyFecha={hoy}
                  onVencimiento={() => setVencDe({
                    // El vencimiento es del ciclo que muestra la card (en el mes actual, el en curso).
                    promocionId: p.id, lugar: p.lugar, mes: p.ciclo.mes, anio: p.ciclo.anio, actual: p.reintegro,
                  })}
                  onUso={() => setUsoDe(p)}
                  onUsarSaldo={() => setSaldoDe(p)}
                  onAsociar={() => setAsociarDe(p)}
                  onEditar={() => abrirEditar(p)}
                  onBorrar={() => setABorrar(p)}
                  onBorrarUso={usoId => handleBorrarUso(p.id, usoId)}
                  onBorrarSaldoUso={usoId => handleBorrarSaldoUso(p.id, usoId)}
                />
              ))}
            </Box>
          </Box>
          </>)}
        </>
      )}

      <PromocionDialog
        open={dialogAbierto}
        onClose={() => setDialogAbierto(false)}
        onSaved={load}
        editando={editando}
        tarjetas={tarjetas}
        mes={filtros.mes}
        anio={filtros.anio}
      />
      <UsoPromoDialog
        promo={usoDe}
        fechaInicial={esMesActual ? hoy : `${filtros.anio}-${String(filtros.mes).padStart(2, '0')}-01`}
        onClose={() => setUsoDe(null)}
        onSaved={load}
      />
      <AsociarGastosDialog
        promo={asociarDe}
        mes={filtros.mes}
        anio={filtros.anio}
        onClose={() => setAsociarDe(null)}
        onSaved={load}
      />
      <SaldoUsoDialog promo={saldoDe} hoy={hoy} onClose={() => setSaldoDe(null)} onSaved={load} />
      <VencimientoReintegroDialog objetivo={vencDe} onClose={() => setVencDe(null)} onSaved={load} />
      <ConfirmDialog
        open={!!aBorrar}
        title="Eliminar promoción"
        message={`¿Eliminar la promoción de ${aBorrar?.lugar ?? ''}? También se borran los usos que registraste a mano.`}
        onConfirm={handleBorrar}
        onCancel={() => setABorrar(null)}
      />
    </Box>
  )
}
