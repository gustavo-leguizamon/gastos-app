'use client'

import { memo, useEffect, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import Checkbox from '@mui/material/Checkbox'
import Collapse from '@mui/material/Collapse'
import IconButton from '@mui/material/IconButton'
import LinearProgress from '@mui/material/LinearProgress'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { alpha, type Theme } from '@mui/material/styles'
import AddIcon from '@mui/icons-material/Add'
import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCart'
import CalculateIcon from '@mui/icons-material/Calculate'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import RemoveIcon from '@mui/icons-material/Remove'
import toast from 'react-hot-toast'
import TextField from '@/components/shared/AppTextField'
import { aCantidadBase, ajustarLlevo, aPrecioBase, desdeCantidadBase, desdePrecioBase, precioSugerido, textoAlCambiarUnidad, variacionPrecio } from '@/lib/lista-compras-compute'
import type { ListaCompraCompra, ListaCompraItem } from '@/lib/types'
import CalculadoraPrecio from './CalculadoraPrecio'
import CampoCantidad from './CampoCantidad'
import CatalogoSelect from './CatalogoSelect'
import { fmtARS, fmtCantidad, fmtPrecioUnitario, parseNum, precioCampo } from './formato'
import type { CambioItem, OpcionCatalogo } from './useListaCompras'

interface Props {
  item: ListaCompraItem
  unidades: OpcionCatalogo[]
  rubros: OpcionCatalogo[]
  onCrearUnidad: (nombre: string) => Promise<OpcionCatalogo | null>
  onCrearRubro: (nombre: string) => Promise<OpcionCatalogo | null>
  onCambiar: (id: number, c: CambioItem) => void
  onEliminar: (item: ListaCompraItem) => void
  /** Abre el diálogo para registrar una compra de la línea. */
  onRegistrarCompra: (item: ListaCompraItem) => void
  onEditarCompra: (item: ListaCompraItem, compra: ListaCompraCompra) => void
  onBorrarCompra: (item: ListaCompraItem, compra: ListaCompraCompra) => void
  /** Pantalla chica: fila apilada, con botones grandes y +/− en lo llevado. */
  compacta?: boolean
}

/** Estado local de los campos editables de una fila y sus guardados (comparten escritorio y móvil). */
function useCamposFila(item: ListaCompraItem, onCambiar: Props['onCambiar']) {
  // Con unidad g/ml el precio se carga y se ve por kg/litro; se guarda siempre por la unidad de la línea.
  const base = item.subunidad_de
  const verPrecio = (p: number | null) => (p == null ? '' : precioCampo(aPrecioBase(p, base)))
  // Las cantidades se registran en la unidad del artículo (g/ml). En g/ml se ven y se cargan en
  // la unidad que el artículo tiene guardada como preferencia (`mostrar_en_multiplo`): elegir kg en
  // cualquiera de los campos la cambia para el artículo (todos los meses, todos los dispositivos).
  // `kgSel` es la copia local, para que el cambio se vea antes de que vuelva el server.
  const [kgSel, setKgSel] = useState(item.mostrar_en_multiplo)
  useEffect(() => { setKgSel(item.mostrar_en_multiplo) }, [item.mostrar_en_multiplo])
  // Si el artículo deja de estar en g/ml (se le cambió la unidad), no hay kg/l que aplicar.
  const kg = kgSel && base != null
  const ver = (n: number, enKg: boolean) => String(desdeCantidadBase(n, enKg))
  const [cantidad, setCantidad] = useState(ver(item.cantidad, kg))
  const [precio, setPrecio] = useState(verPrecio(item.precio_unitario))
  const [llevo, setLlevo] = useState(ver(item.cantidad_comprada, kg))

  // Si el server devuelve otro valor (recarga, otro mes), el input lo sigue.
  // También al cambiar la unidad o la preferencia: el texto en kg dejaría de significar lo mismo.
  useEffect(() => { setCantidad(ver(item.cantidad, kg)) }, [item.cantidad, base, item.mostrar_en_multiplo]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setLlevo(ver(item.cantidad_comprada, kg)) }, [item.cantidad_comprada, base, item.mostrar_en_multiplo]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPrecio(verPrecio(item.precio_unitario)) }, [item.precio_unitario, item.subunidad_de]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Cambio de unidad en un campo: vale para los dos (es del artículo); cada uno convierte su texto si no se tocó. */
  const elegirUnidad = (nuevo: boolean) => {
    setCantidad((t) => textoAlCambiarUnidad(t, kg, nuevo, item.cantidad))
    setLlevo((t) => textoAlCambiarUnidad(t, kg, nuevo, item.cantidad_comprada))
    setKgSel(nuevo)
  }
  /** La preferencia viaja en el mismo guardado que la cantidad, sólo si cambió. */
  const preferencia = (enKg: boolean): CambioItem =>
    base != null && enKg !== item.mostrar_en_multiplo ? { mostrar_en_multiplo: enKg } : {}

  /** Lo llevado es el acumulado (no el de una compra): se completa de a poco hasta llegar a la cantidad. */
  const guardarLlevo = (texto: string, enKg: boolean) => {
    const n = parseNum(texto)
    if (n == null || !Number.isFinite(n) || n < 0) {
      toast.error('La cantidad comprada no es válida')
      setLlevo(ver(item.cantidad_comprada, enKg))
      return
    }
    const enBase = aCantidadBase(n, enKg)
    const cambio = { ...(enBase !== item.cantidad_comprada ? { cantidad_comprada: enBase } : {}), ...preferencia(enKg) }
    if (Object.keys(cambio).length) onCambiar(item.id, cambio)
  }

  /** Botones +/−: suman o restan un paso (en la unidad del artículo) a lo que se ve y guardan al toque. */
  const ajustar = (direccion: 1 | -1) => {
    const actual = parseNum(llevo)
    const desde = actual != null && Number.isFinite(actual) ? aCantidadBase(actual, kg) : item.cantidad_comprada
    const nuevo = ajustarLlevo(desde, direccion, base)
    setLlevo(ver(nuevo, kg))
    onCambiar(item.id, { cantidad_comprada: nuevo })
  }

  const guardarCantidad = (texto: string, enKg: boolean) => {
    const n = parseNum(texto)
    if (n == null || !Number.isFinite(n) || n <= 0) {
      toast.error('La cantidad tiene que ser mayor a 0')
      setCantidad(ver(item.cantidad, enKg))
      return
    }
    const enBase = aCantidadBase(n, enKg)
    const cambio = { ...(enBase !== item.cantidad ? { cantidad: enBase } : {}), ...preferencia(enKg) }
    if (Object.keys(cambio).length) onCambiar(item.id, cambio)
  }

  const guardarPrecio = () => {
    // Lo que se ve está redondeado a centavos: salir del campo sin tocarlo no pisa el guardado.
    if (precio === verPrecio(item.precio_unitario)) return
    const n = parseNum(precio)
    if (n !== null && (!Number.isFinite(n) || n < 0)) {
      toast.error('El precio no es válido')
      setPrecio(verPrecio(item.precio_unitario))
      return
    }
    const guardado = n == null ? null : desdePrecioBase(n, base)
    if (guardado !== item.precio_unitario) onCambiar(item.id, { precio_unitario: guardado })
  }

  const parcial = !item.comprado && item.cantidad_comprada > 0
  const ref = item.referencia
  // Con compras registradas, lo llevado y el precio salen de ellas y no se editan a mano.
  const tiene = item.compras.length > 0
  return {
    tiene,
    base, cantidad, setCantidad, precio, setPrecio, llevo, setLlevo,
    kg, elegirUnidad,
    guardarLlevo, guardarCantidad, guardarPrecio, ajustar,
    parcial,
    progreso: Math.min(100, (item.cantidad_comprada / item.cantidad) * 100),
    ref,
    variacion: variacionPrecio(item.precio_unitario, ref?.precio_unitario ?? null),
    placeholderPrecio: ref ? precioCampo(aPrecioBase(ref.precio_unitario, base)) : '',
    labelPrecio: tiene ? (base ? `Precio promedio por ${base}` : 'Precio promedio') : base ? `Precio por ${base}` : 'Precio unitario',
  }
}

const alEnter = (e: React.KeyboardEvent) => {
  if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
}

/**
 * Nombre del artículo con su rubro y unidad debajo, de sólo lectura: casi nunca cambian, así que
 * los campos para editarlos (`EditorArticulo`) aparecen sólo al tocar el lápiz.
 */
function NombreArticulo({ item, editando, onEditar, variant }: { item: ListaCompraItem; editando: boolean; onEditar: () => void; variant: 'body1' | 'body2' }) {
  const tachado = item.estado_cantidad === 'completo' ? 'line-through' : 'none'
  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
        <Typography variant={variant} fontWeight={600} sx={{ textDecoration: tachado, wordBreak: 'break-word' }}>
          {item.nombre}
        </Typography>
        <Tooltip title={editando ? 'Cerrar edición del artículo' : 'Editar artículo (nombre, rubro y unidad)'}>
          <IconButton
            size="small"
            onClick={onEditar}
            color={editando ? 'primary' : 'default'}
            aria-label={`Editar ${item.nombre}`}
            aria-expanded={editando}
            sx={{ p: 0.5 }}
          >
            <EditIcon sx={{ fontSize: 15 }} />
          </IconButton>
        </Tooltip>
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
        {item.rubro ?? 'Sin rubro'} · {item.unidad}
      </Typography>
    </Box>
  )
}

/**
 * Edición del artículo (nombre, rubro y unidad), plegada detrás del lápiz del nombre. Son datos
 * del artículo: el cambio se ve en todos los meses. El nombre se guarda al salir del campo o con
 * Enter (Esc lo deshace y cierra); rubro y unidad, al elegirlos.
 */
function EditorArticulo({
  item, unidades, rubros, onCrearUnidad, onCrearRubro, onCambiar, onCerrar, compacta,
}: Pick<Props, 'item' | 'unidades' | 'rubros' | 'onCrearUnidad' | 'onCrearRubro' | 'onCambiar'> & { onCerrar: () => void; compacta?: boolean }) {
  const [nombre, setNombre] = useState(item.nombre)
  useEffect(() => { setNombre(item.nombre) }, [item.nombre])

  const guardarNombre = () => {
    const n = nombre.trim().replace(/\s+/g, ' ')
    if (!n) { toast.error('El nombre no puede quedar vacío'); setNombre(item.nombre); return }
    if (n !== item.nombre) onCambiar(item.id, { nombre: n })
  }

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: compacta ? '1fr 1fr' : 'minmax(200px, 2fr) minmax(150px, 1fr) minmax(110px, 140px) auto',
        alignItems: 'center',
        gap: 1,
        p: 1,
        mt: 0.5,
        border: '1px dashed',
        borderColor: 'primary.main',
        borderRadius: 1,
      }}
    >
      <TextField
        size="small"
        autoFocus
        label="Nombre del artículo"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        onBlur={guardarNombre}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') { setNombre(item.nombre); onCerrar() }
        }}
        sx={compacta ? { gridColumn: '1 / -1' } : undefined}
      />
      <CatalogoSelect
        label="Rubro"
        options={rubros}
        value={item.rubro_id}
        onChange={(id) => { if (id !== item.rubro_id) onCambiar(item.id, { rubro_id: id }) }}
        onCrear={onCrearRubro}
        clearable
        width="100%"
      />
      <CatalogoSelect
        label="Unidad"
        options={unidades}
        value={item.unidad_id}
        onChange={(id) => { if (id != null && id !== item.unidad_id) onCambiar(item.id, { unidad_id: id }) }}
        onCrear={onCrearUnidad}
        width="100%"
      />
      <Button size="small" onClick={onCerrar} sx={compacta ? { gridColumn: '1 / -1' } : undefined}>
        Listo
      </Button>
      <Typography variant="caption" color="text.secondary" sx={{ gridColumn: '1 / -1' }}>
        Se cambia en todos los meses: es del artículo.
      </Typography>
    </Box>
  )
}

/**
 * Precio de sólo lectura en las dos unidades de un artículo en g/ml/mm: por la unidad individual
 * (como se guarda) y por la mayor (kg/l/m, como se carga). Cada valor lleva su unidad en negrita
 * y su nombre ("individual" / "mayor") para no confundirlos. Sin equivalencia o sin precio no
 * muestra nada.
 */
function PreciosPorUnidad({ item, horizontal }: { item: ListaCompraItem; horizontal?: boolean }) {
  const base = item.subunidad_de
  if (!base || item.precio_unitario == null) return null
  const filas = [
    { tipo: 'individual', unidad: item.unidad, valor: fmtPrecioUnitario(item.precio_unitario) },
    { tipo: 'mayor', unidad: base, valor: fmtARS(aPrecioBase(item.precio_unitario, base)) },
  ]
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: horizontal ? '1fr 1fr' : '1fr', gap: horizontal ? 1 : 0.25 }}>
      {filas.map((f) => (
        <Tooltip key={f.tipo} title={`Precio por unidad ${f.tipo} (${f.unidad}), de sólo lectura`}>
          <Box
            sx={{
              display: 'flex',
              flexDirection: horizontal ? 'column' : 'row',
              alignItems: horizontal ? 'flex-start' : 'center',
              justifyContent: 'space-between',
              columnGap: 0.75,
              px: 0.75,
              py: horizontal ? 0.5 : 0.25,
              bgcolor: 'action.hover',
              borderRadius: 1,
            }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap', lineHeight: 1.4 }}>
              {horizontal ? `Unidad ${f.tipo} · ` : ''}por <Box component="b" sx={{ color: 'text.primary' }}>{f.unidad}</Box>
            </Typography>
            <Typography variant="body2" fontWeight={600} sx={{ whiteSpace: 'nowrap' }}>{f.valor}</Typography>
          </Box>
        </Tooltip>
      ))}
    </Box>
  )
}

/**
 * Botón de la calculadora de precio (cuánto debería salir otra cantidad al precio sugerido y si
 * conviene) con su diálogo. Sin precio del mes ni compra anterior no hay con qué calcular.
 */
function BotonCalculadora({ item, size }: { item: ListaCompraItem; size?: 'small' | 'medium' }) {
  const [abierta, setAbierta] = useState(false)
  const hay = precioSugerido(item) != null
  return (
    <>
      <Tooltip title={hay ? 'Calcular el precio de otra cantidad y ver si conviene' : 'Sin precio para calcular (cargá uno o registrá una compra)'}>
        <span>
          <IconButton size={size} onClick={() => setAbierta(true)} disabled={!hay} aria-label={`Calcular precio de ${item.nombre}`}>
            <CalculateIcon fontSize={size === 'small' ? 'small' : 'medium'} />
          </IconButton>
        </span>
      </Tooltip>
      {hay && <CalculadoraPrecio open={abierta} item={item} onClose={() => setAbierta(false)} />}
    </>
  )
}

/** Barra de progreso + "Faltan X u" cuando la compra está en curso o completa. */
function Progreso({ item, progreso }: { item: ListaCompraItem; progreso: number }) {
  const estado = item.estado_cantidad
  if (estado === 'sin_compras') return null
  const color = estado === 'por_encima' ? 'error' : estado === 'por_debajo' ? 'warning' : 'success'
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, my: 0.25 }}>
      <LinearProgress variant="determinate" value={progreso} color={color} sx={{ flex: 1, height: 6, borderRadius: 3 }} />
      <Typography variant="caption" color={`${color}.main`} fontWeight={estado === 'completo' ? 400 : 700} sx={{ whiteSpace: 'nowrap' }}>
        {estado === 'por_encima' && `⚠ Pasaste por ${fmtCantidad(item.exceso, item)}`}
        {estado === 'por_debajo' && `Faltan ${fmtCantidad(item.faltante, item)}`}
        {estado === 'completo' && 'Completo'}
      </Typography>
    </Box>
  )
}

/**
 * Resalte de la fila según lo llevado vs. lo pedido: se pasó → borde y fondo rojos; por debajo →
 * naranjas; justo o sin empezar → sin resalte. Es la parte que se ve de un vistazo en la lista.
 */
function estiloEstado(item: ListaCompraItem) {
  const color = item.estado_cantidad === 'por_encima' ? 'error' : item.estado_cantidad === 'por_debajo' ? 'warning' : null
  return color
    ? { borderLeftColor: `${color}.main`, bgcolor: (t: Theme) => alpha(t.palette[color].main, 0.07) }
    : { borderLeftColor: 'transparent' }
}

/** Referencia de la última compra (por kg/l si la unidad es g/ml). */
function Referencia({ item, c }: { item: ListaCompraItem; c: ReturnType<typeof useCamposFila> }) {
  const { ref, base, variacion } = c
  return (
    <>
      {ref ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
          Última vez: {fmtARS(aPrecioBase(ref.precio_unitario, base))}{base ? `/${base}` : ''} × {fmtCantidad(ref.cantidad, item)} ({String(ref.mes).padStart(2, '0')}/{ref.anio})
          {variacion != null && (
            <Box component="span" sx={{ ml: 0.5, color: variacion > 0 ? 'error.main' : variacion < 0 ? 'success.main' : 'text.secondary' }}>
              {variacion > 0 ? '▲' : variacion < 0 ? '▼' : '='} {Math.abs(variacion).toLocaleString('es-AR', { maximumFractionDigits: 1 })}%
            </Box>
          )}
        </Typography>
      ) : (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Sin compras anteriores</Typography>
      )}
    </>
  )
}

const mesCorto = (p: { mes: number; anio: number }) => `${String(p.mes).padStart(2, '0')}/${p.anio}`

/**
 * Cantidad sugerida para "Necesito" según lo que se **usó de verdad** los meses anteriores (lo que
 * se tuvo menos lo que sobró, ver `sugerenciaCantidad`), con el detalle de cada mes en el tooltip.
 * "Usar" la copia a "Necesito"; no aparece si ya es la misma.
 */
function Sugerencia({ item, onUsar }: { item: ListaCompraItem; onUsar: (cantidad: number) => void }) {
  const s = item.sugerencia
  const sobro = item.remanente != null && (
    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
      Sobró del mes pasado: {fmtCantidad(item.remanente, item)}
    </Typography>
  )
  if (!s) return sobro || null
  const igual = Math.abs(s.cantidad - item.cantidad) < 1e-9
  const ultimo = s.meses[0]
  const detalle = (
    <Box>
      {s.meses.map((m) => (
        <Typography key={`${m.anio}-${m.mes}`} variant="caption" sx={{ display: 'block' }}>
          {mesCorto(m)}: tuviste {fmtCantidad(m.disponible, item)}, sobró {fmtCantidad(m.sobro, item)} → usaste{' '}
          <b>{fmtCantidad(m.consumo, item)}</b> (pediste {fmtCantidad(m.necesitaba, item)})
          {m.agotado ? ' · se terminó, cuenta al menos lo que pediste' : ''}
        </Typography>
      ))}
      <Typography variant="caption" sx={{ display: 'block', mt: 0.5, opacity: 0.8 }}>
        {s.meses.length > 1 ? `Promedio de los últimos ${s.meses.length} meses, redondeado hacia arriba.` : 'Según el mes pasado, redondeado hacia arriba.'}
      </Typography>
    </Box>
  )
  return (
    <>
    {sobro}
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
      <Tooltip title={detalle} enterTouchDelay={0} leaveTouchDelay={6000}>
        <Typography variant="caption" color={igual ? 'text.secondary' : 'info.main'} sx={{ cursor: 'help' }}>
          {s.cantidad > 0 ? <>Sugerido: <b>{fmtCantidad(s.cantidad, item)}</b></> : 'Sin uso'} · usaste{' '}
          {fmtCantidad(ultimo.consumo, item)} en {mesCorto(ultimo)}
        </Typography>
      </Tooltip>
      {!igual && s.cantidad > 0 && (
        <ButtonBase onClick={() => onUsar(s.cantidad)} sx={{ typography: 'caption', color: 'primary.main', fontWeight: 700, px: 0.5 }}>
          Usar
        </ButtonBase>
      )}
    </Box>
    </>
  )
}

/** "dd/mm/aaaa" desde el `YYYY-MM-DD` guardado (sin pasar por Date: correría el día en UTC). */
const fechaCorta = (f: string) => f.split('-').reverse().join('/')

/** Botón que muestra/oculta el detalle de compras: "3 compras ▾". */
function ToggleCompras({ n, abierto, onClick }: { n: number; abierto: boolean; onClick: () => void }) {
  if (n === 0) return null
  return (
    <ButtonBase onClick={onClick} aria-expanded={abierto} sx={{ typography: 'caption', color: 'primary.main', fontWeight: 600, py: 0.5 }}>
      {n} compra{n === 1 ? '' : 's'} {abierto ? '▴' : '▾'}
    </ButtonBase>
  )
}

/** Compras de la línea (fecha, cantidad × precio) con editar/borrar y el promedio ponderado. */
function ComprasDetalle({
  item,
  onEditar,
  onBorrar,
}: {
  item: ListaCompraItem
  onEditar: (c: ListaCompraCompra) => void
  onBorrar: (c: ListaCompraCompra) => void
}) {
  const base = item.subunidad_de
  const conPrecio = item.compras.some((c) => !c.remanente && c.precio_unitario != null)
  return (
    <Box sx={{ mt: 0.5, p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
      {item.compras.map((c) => (
        <Box key={c.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.25 }}>
          <Typography variant="caption" color="text.secondary" sx={{ minWidth: 76 }}>{fechaCorta(c.fecha)}</Typography>
          <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }}>
            {fmtCantidad(c.cantidad, item)}
            {c.remanente
              ? ' · sobrante del mes anterior'
              : c.precio_unitario != null ? ` × ${fmtARS(aPrecioBase(c.precio_unitario, base))}${base ? `/${base}` : ''}` : ' · sin precio'}
            {c.gasto && (
              <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                Gasto: {c.gasto.descripcion}
              </Typography>
            )}
          </Typography>
          <IconButton size="small" onClick={() => onEditar(c)} aria-label="Editar compra"><EditIcon fontSize="small" /></IconButton>
          <IconButton size="small" onClick={() => onBorrar(c)} aria-label="Borrar compra"><DeleteIcon fontSize="small" /></IconButton>
        </Box>
      ))}
      {conPrecio && item.precio_unitario != null && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          Promedio ponderado: <b>{fmtARS(aPrecioBase(item.precio_unitario, base))}{base ? `/${base}` : ''}</b>
        </Typography>
      )}
    </Box>
  )
}

function FilaEscritorio({ item, unidades, rubros, onCrearUnidad, onCrearRubro, onCambiar, onEliminar, onRegistrarCompra, onEditarCompra, onBorrarCompra }: Props) {
  const c = useCamposFila(item, onCambiar)
  const [verCompras, setVerCompras] = useState(false)
  const [editandoArticulo, setEditandoArticulo] = useState(false)
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        flexWrap: 'wrap',
        py: 1,
        borderBottom: '1px solid',
        borderColor: 'divider',
        // Sólo se atenúa lo que quedó justo: lo que se pasó o falta tiene que seguir llamando la atención.
        opacity: item.estado_cantidad === 'completo' ? 0.65 : 1,
        borderLeft: '4px solid',
        pl: 0.5,
        ...estiloEstado(item),
      }}
    >
      <Checkbox
        size="small"
        checked={item.comprado}
        indeterminate={c.parcial}
        disabled={c.tiene}
        onChange={(e) => onCambiar(item.id, { comprado: e.target.checked })}
        inputProps={{ 'aria-label': `Comprado: ${item.nombre}` }}
      />
      <Box sx={{ flex: '1 1 160px', minWidth: 140 }}>
        <NombreArticulo item={item} editando={editandoArticulo} onEditar={() => setEditandoArticulo((v) => !v)} variant="body2" />
        <Progreso item={item} progreso={c.progreso} />
        <Referencia item={item} c={c} />
        <Sugerencia item={item} onUsar={(n) => onCambiar(item.id, { cantidad: n })} />
        <ToggleCompras n={item.compras.length} abierto={verCompras} onClick={() => setVerCompras((v) => !v)} />
      </Box>
      <CampoCantidad
        label="Llevo"
        value={c.llevo}
        onChange={c.setLlevo}
        multiplo={c.kg}
        onMultiplo={c.elegirUnidad}
        unidad={item.unidad}
        base={c.base}
        referencia={item.cantidad_comprada}
        onCommit={c.guardarLlevo}
        onKeyDown={alEnter}
        disabled={c.tiene}
        sx={{ width: 130 }}
      />
      <CampoCantidad
        label="Necesito"
        value={c.cantidad}
        onChange={c.setCantidad}
        multiplo={c.kg}
        onMultiplo={c.elegirUnidad}
        unidad={item.unidad}
        base={c.base}
        referencia={item.cantidad}
        onCommit={c.guardarCantidad}
        onKeyDown={alEnter}
        sx={{ width: 140 }}
      />
      <TextField
        size="small"
        label={c.labelPrecio}
        placeholder={c.placeholderPrecio}
        value={c.precio}
        onChange={(e) => c.setPrecio(e.target.value)}
        onBlur={c.guardarPrecio}
        onKeyDown={alEnter}
        inputProps={{ inputMode: 'decimal' }}
        disabled={c.tiene}
        sx={{ width: 140 }}
      />
      <Box sx={{ width: 150 }}>
        <PreciosPorUnidad item={item} />
      </Box>
      <Typography variant="body2" fontWeight={700} sx={{ width: 110, textAlign: 'right' }}>
        {item.total == null ? '—' : fmtARS(item.total)}
        {c.parcial && !!item.total_llevado && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontWeight: 400 }}>
            llevo {fmtARS(item.total_llevado)}
          </Typography>
        )}
      </Typography>
      <BotonCalculadora item={item} size="small" />
      <Tooltip title="Registrar una compra (cantidad, precio y fecha)">
        <IconButton size="small" color="primary" onClick={() => onRegistrarCompra(item)} aria-label="Registrar compra">
          <AddShoppingCartIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Tooltip title="Quitar de este mes">
        <IconButton size="small" onClick={() => onEliminar(item)}>
          <DeleteIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Collapse in={editandoArticulo} unmountOnExit sx={{ flexBasis: '100%' }}>
        <EditorArticulo
          item={item}
          unidades={unidades}
          rubros={rubros}
          onCrearUnidad={onCrearUnidad}
          onCrearRubro={onCrearRubro}
          onCambiar={onCambiar}
          onCerrar={() => setEditandoArticulo(false)}
        />
      </Collapse>
      {item.compras.length > 0 && (
        <Collapse in={verCompras} unmountOnExit sx={{ flexBasis: '100%' }}>
          <ComprasDetalle item={item} onEditar={(co) => onEditarCompra(item, co)} onBorrar={(co) => onBorrarCompra(item, co)} />
        </Collapse>
      )}
    </Box>
  )
}

/**
 * Fila para pantallas chicas: todo apilado a ancho completo, con áreas de toque de 40px, lo llevado
 * con botones +/− (en el súper se toca, no se tipea) y el nombre/rubro/unidad del artículo —que casi
 * no se tocan— plegados detrás del lápiz del nombre.
 */
function FilaCompacta({ item, unidades, rubros, onCrearUnidad, onCrearRubro, onCambiar, onEliminar, onRegistrarCompra, onEditarCompra, onBorrarCompra }: Props) {
  const c = useCamposFila(item, onCambiar)
  const [editandoArticulo, setEditandoArticulo] = useState(false)
  const [verCompras, setVerCompras] = useState(false)
  const botonPaso = { border: '1px solid', borderColor: 'divider', borderRadius: 1.5 }

  return (
    <Box sx={{ py: 1.5, pl: 1, borderBottom: '1px solid', borderColor: 'divider', borderLeft: '4px solid', opacity: item.estado_cantidad === 'completo' ? 0.65 : 1, ...estiloEstado(item) }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5 }}>
        <Checkbox
          checked={item.comprado}
          indeterminate={c.parcial}
          disabled={c.tiene}
          onChange={(e) => onCambiar(item.id, { comprado: e.target.checked })}
          inputProps={{ 'aria-label': `Comprado: ${item.nombre}` }}
          sx={{ mt: -0.5, ml: -1 }}
        />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <NombreArticulo item={item} editando={editandoArticulo} onEditar={() => setEditandoArticulo((v) => !v)} variant="body1" />
        </Box>
        <Box sx={{ mt: -0.5 }}>
          <BotonCalculadora item={item} />
        </Box>
        <IconButton onClick={() => onEliminar(item)} aria-label="Quitar de este mes" sx={{ mt: -0.5, mr: -1 }}>
          <DeleteIcon />
        </IconButton>
      </Box>

      <Collapse in={editandoArticulo} unmountOnExit>
        <Box sx={{ pb: 1 }}>
          <EditorArticulo
            item={item}
            unidades={unidades}
            rubros={rubros}
            onCrearUnidad={onCrearUnidad}
            onCrearRubro={onCrearRubro}
            onCambiar={onCambiar}
            onCerrar={() => setEditandoArticulo(false)}
            compacta
          />
        </Box>
      </Collapse>

      <Progreso item={item} progreso={c.progreso} />
      <Referencia item={item} c={c} />
      <Sugerencia item={item} onUsar={(n) => onCambiar(item.id, { cantidad: n })} />

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
        {!c.tiene && (
          <IconButton onClick={() => c.ajustar(-1)} disabled={item.cantidad_comprada <= 0} aria-label="Restar lo llevado" sx={botonPaso}>
            <RemoveIcon />
          </IconButton>
        )}
        <CampoCantidad
          label="Llevo"
          value={c.llevo}
          onChange={c.setLlevo}
          multiplo={c.kg}
          onMultiplo={c.elegirUnidad}
          unidad={item.unidad}
          base={c.base}
          referencia={item.cantidad_comprada}
          onCommit={c.guardarLlevo}
          onKeyDown={alEnter}
          disabled={c.tiene}
          size="medium"
          inputStyle={{ textAlign: 'center' }}
          sx={{ flex: 1 }}
        />
        {!c.tiene && (
          <IconButton onClick={() => c.ajustar(1)} aria-label="Sumar lo llevado" sx={botonPaso}>
            <AddIcon />
          </IconButton>
        )}
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, mt: 1.5 }}>
        <CampoCantidad
          label="Necesito"
          value={c.cantidad}
          onChange={c.setCantidad}
          multiplo={c.kg}
          onMultiplo={c.elegirUnidad}
          unidad={item.unidad}
          base={c.base}
          referencia={item.cantidad}
          onCommit={c.guardarCantidad}
          onKeyDown={alEnter}
          size="medium"
        />
        <TextField
          label={c.labelPrecio}
          placeholder={c.placeholderPrecio}
          value={c.precio}
          onChange={(e) => c.setPrecio(e.target.value)}
          onBlur={c.guardarPrecio}
          onKeyDown={alEnter}
          inputProps={{ inputMode: 'decimal' }}
          disabled={c.tiene}
        />
      </Box>

      <Box sx={{ mt: 1 }}>
        <PreciosPorUnidad item={item} horizontal />
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mt: 1 }}>
        <Typography variant="caption" color="text.secondary">
          {c.parcial && item.total_llevado ? `Llevo ${fmtARS(item.total_llevado)}` : ''}
        </Typography>
        <Typography variant="body1" fontWeight={700}>
          {item.total == null ? 'Total —' : `Total ${fmtARS(item.total)}`}
        </Typography>
      </Box>
      <Button variant="outlined" fullWidth startIcon={<AddShoppingCartIcon />} onClick={() => onRegistrarCompra(item)} sx={{ mt: 1.5, py: 1 }}>
        Registrar compra
      </Button>
      <ToggleCompras n={item.compras.length} abierto={verCompras} onClick={() => setVerCompras((v) => !v)} />
      {item.compras.length > 0 && (
        <Collapse in={verCompras} unmountOnExit>
          <ComprasDetalle item={item} onEditar={(co) => onEditarCompra(item, co)} onBorrar={(co) => onBorrarCompra(item, co)} />
        </Collapse>
      )}
    </Box>
  )
}

/**
 * Fila de la lista. Cada una tiene varios campos, botones y tooltips, y un mes ronda las 150: montarlas
 * todas juntas traba la página. Por eso la fila completa se monta recién cuando está por entrar en
 * pantalla (antes ocupa su lugar con el nombre, que el "buscar en la página" del navegador encuentra)
 * y queda montada. `oculta` = no coincide con la búsqueda o el filtro.
 */
function FilaLista({ oculta, ...props }: Props & { oculta?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [montada, setMontada] = useState(false)
  useEffect(() => {
    if (montada || !ref.current) return
    if (typeof IntersectionObserver === 'undefined') { setMontada(true); return }
    const obs = new IntersectionObserver(
      (entradas) => { if (entradas.some((e) => e.isIntersecting)) setMontada(true) },
      { rootMargin: '600px 0px' },
    )
    obs.observe(ref.current)
    return () => obs.disconnect()
  }, [montada])

  return (
    <div ref={ref} style={{ display: oculta ? 'none' : undefined, minHeight: montada ? undefined : props.compacta ? 400 : 90 }}>
      {!montada ? props.item.nombre : props.compacta ? <FilaCompacta {...props} /> : <FilaEscritorio {...props} />}
    </div>
  )
}

export default memo(FilaLista)
