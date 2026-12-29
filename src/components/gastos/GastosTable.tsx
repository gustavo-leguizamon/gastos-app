'use client'

import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { GridColDef, GridRenderCellParams, GridSortModel } from '@mui/x-data-grid'
import AppDataGrid from '@/components/shared/AppDataGrid'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import Switch from '@mui/material/Switch'
import Checkbox from '@mui/material/Checkbox'
import Button from '@mui/material/Button'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import HomeIcon from '@mui/icons-material/Home'
import PaymentsIcon from '@mui/icons-material/Payments'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import ViewListIcon from '@mui/icons-material/ViewList'
import SubdirectoryArrowRightIcon from '@mui/icons-material/SubdirectoryArrowRight'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import ShowChartIcon from '@mui/icons-material/ShowChart'
import DriveFileMoveIcon from '@mui/icons-material/DriveFileMove'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import ChecklistIcon from '@mui/icons-material/Checklist'
import FileDownloadIcon from '@mui/icons-material/FileDownload'
import MarcaLogo from '@/components/shared/MarcaLogo'
import TarjetaConMarca, { type TarjetaConMarcaData } from '@/components/shared/TarjetaConMarca'
import BancoLogo from '@/components/shared/BancoLogo'
import CategoriasCell from '@/components/shared/CategoriasCell'
import BulkAccionesBar from './BulkAccionesBar'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import StickyNote2OutlinedIcon from '@mui/icons-material/StickyNote2Outlined'
import toast from 'react-hot-toast'
import { useGastosStore } from '@/store/gastosStore'
import ConfirmDialog from '@/components/shared/ConfirmDialog'
import PagoDialog from './PagoDialog'
import GastoItemDialog from './GastoItemDialog'
import CopiarGastoDialog from './CopiarGastoDialog'
import EvolucionGastoDialog from './EvolucionGastoDialog'
import MoverGastoDialog from './MoverGastoDialog'
import { hasBancoIcono } from '@/lib/bancos'
import { tarjetaTitulo } from '@/lib/marcas'
import { checkSubitemsTotal } from '@/lib/subitems-total'
import { matchBusqueda } from '@/lib/gastos-filtro'
import { totalesSeleccion } from '@/lib/gastos-seleccion'
import { gastosACsv, subitemsACsv, aplanarSubitems } from '@/lib/csv-export'
import { descargarCsv } from '@/lib/csv-descargar'
import { nombreArchivo } from '@/lib/csv'
import type { Gasto, GastoItem, FiltrosGastos, Tarjeta } from '@/lib/types'

function fmtARS(n: number) {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 }).format(n)
}

function fmtNum(n: number, simbolo: string) {
  return `${simbolo} ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(n)}`
}

/**
 * Icono de nota al lado de la descripción. Las notas se cargaban en el form pero no se
 * veían en ningún lado: había que abrir a editar el gasto para saber que existían. El
 * tooltip muestra el texto completo, con los saltos de línea respetados.
 */
function NotasIcon({ notas }: { notas?: string | null }) {
  if (!notas?.trim()) return null
  return (
    <Tooltip title={<span style={{ whiteSpace: 'pre-wrap' }}>{notas}</span>}>
      <StickyNote2OutlinedIcon
        sx={{ fontSize: 14, color: 'text.disabled', flexShrink: 0, cursor: 'help' }}
      />
    </Tooltip>
  )
}

/**
 * Icono al lado del total cargado cuando el subtotal de los sub-items no
 * coincide con él. El tooltip muestra ambos montos y la diferencia; el click
 * expande los sub-items para ver el detalle.
 */
function SubtotalDifiereIcon({
  items,
  totalArs,
  onClick,
  size = 15,
}: {
  items: GastoItem[] | undefined
  totalArs: number
  onClick?: () => void
  size?: number
}) {
  const { hasItems, matches, itemsTotal, gastoTotal, diferencia } = checkSubitemsTotal(items, totalArs)
  if (!hasItems || matches) return null
  const signo = diferencia > 0 ? '+' : '-'
  return (
    <Tooltip
      arrow
      title={
        <Box>
          <Typography variant="caption" sx={{ display: 'block', fontWeight: 700 }}>
            El subtotal de sub-items no coincide
          </Typography>
          <Typography variant="caption" sx={{ display: 'block' }}>
            <strong>Sub-items:</strong> {fmtARS(itemsTotal)}
          </Typography>
          <Typography variant="caption" sx={{ display: 'block' }}>
            <strong>Total cargado:</strong> {fmtARS(gastoTotal)}
          </Typography>
          <Typography variant="caption" sx={{ display: 'block' }}>
            <strong>Diferencia:</strong> {signo}{fmtARS(Math.abs(diferencia))}
          </Typography>
        </Box>
      }
    >
      <Box
        component="span"
        onClick={onClick ? (e) => { e.stopPropagation(); onClick() } : undefined}
        sx={{ display: 'inline-flex', alignItems: 'center', cursor: onClick ? 'pointer' : 'default', flexShrink: 0 }}
      >
        <ErrorOutlineIcon sx={{ fontSize: size, color: '#ef4444' }} />
      </Box>
    </Tooltip>
  )
}

/** Datos de la tarjeta de un gasto en la forma que pide `TarjetaConMarca`. */
function tarjetaDeGasto(g: Gasto, iconos: Record<number, string>): TarjetaConMarcaData {
  return {
    nombre: g.tarjeta_nombre ?? '',
    banco: g.tarjeta_banco,
    banco_logo: g.tarjeta_banco_logo,
    banco_icono: g.tarjeta_id != null ? iconos[g.tarjeta_id] : undefined,
    marca: g.tarjeta_marca,
  }
}

// Badge superpuesto en una esquina del chip "Crédito" (marca a la derecha, banco
// a la izquierda). El fondo `background.paper` lo despega del borde del chip.
const badgeSx = {
  position: 'absolute' as const,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  bgcolor: 'background.paper',
  borderRadius: 0.5,
  p: '1px',
  boxShadow: 1,
}

/**
 * Contenido de una celda, memoizado por fila. El DataGrid re-renderiza todas sus celdas ante cualquier
 * cambio (filtrar, desplegar, tildar), y las nuestras son caras: varios botones y tooltips por gasto.
 */
const Celda = memo(
  function Celda({ render, params }: { render: NonNullable<GridColDef['renderCell']>; params: GridRenderCellParams }) {
    return <>{render(params)}</>
  },
  (a, b) => a.render === b.render && a.params.row === b.params.row && a.params.value === b.params.value,
)

/** Envuelve en `Celda` el `renderCell` de cada columna. */
const memoizarCeldas = (columnas: GridColDef[]): GridColDef[] =>
  columnas.map((c) => {
    const render = c.renderCell
    return render ? { ...c, renderCell: (params) => <Celda render={render} params={params} /> } : c
  })

interface Props {
  filtros: FiltrosGastos
  refreshKey: number
  estadoPago: 'todos' | 'pendiente' | 'saldado'
  busqueda: string
  fecha: string
  categoriaIds: number[]
  etiquetaIds: number[]
  tarjetaIds: number[]
  onEdit: (gasto: Gasto) => void
  onDeleted: () => void
}

function GastosTable({ filtros, refreshKey, estadoPago, busqueda, fecha, categoriaIds, etiquetaIds, tarjetaIds, onEdit, onDeleted }: Props) {
  const triggerResumenRefresh = useGastosStore(s => s.triggerResumenRefresh)
  const triggerRefresh = useGastosStore(s => s.triggerRefresh)
  const [gastos, setGastos] = useState<Gasto[]>([])
  const [loading, setLoading] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [pagoGasto, setPagoGasto] = useState<Gasto | null>(null)
  const [itemGasto, setItemGasto] = useState<Gasto | null>(null)
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set())
  const [copiarGasto, setCopiarGasto] = useState<Gasto | null>(null)
  const [evolucionGasto, setEvolucionGasto] = useState<Gasto | null>(null)
  const [moverGasto, setMoverGasto] = useState<Gasto | null>(null)
  const [selectedGastoId, setSelectedGastoId] = useState<number | null>(null)
  const [sortModel, setSortModel] = useState<GridSortModel>([])
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [tarjetaIconos, setTarjetaIconos] = useState<Record<number, string>>({})
  const filasRef = useRef(new WeakMap<Gasto, any>())
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null)

  const sortGastos = (rows: Gasto[]) => {
    if (sortModel.length === 0) return rows
    const { field, sort } = sortModel[0]
    if (!sort) return rows
    const sign = sort === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const va = (a as any)[field]
      const vb = (b as any)[field]
      if (va == null && vb == null) return 0
      if (va == null) return 1
      if (vb == null) return -1
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * sign
      return String(va).localeCompare(String(vb)) * sign
    })
  }
  const [menuAnchor, setMenuAnchor] = useState<{ el: HTMLElement; gasto: Gasto } | null>(null)

  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'))

  const loadGastos = () => {
    setLoading(true)
    const params = new URLSearchParams({
      mes: String(filtros.mes),
      anio: String(filtros.anio),
      ...(filtros.casa_id ? { casa_id: String(filtros.casa_id) } : {}),
      ...(filtros.tipo_pago ? { tipo_pago: filtros.tipo_pago } : {}),
    })
    fetch(`/api/gastos?${params}`)
      .then(r => r.json())
      .then(data => setGastos(data))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadGastos() }, [filtros, refreshKey])

  // Iconos de banco subidos por el usuario (data URIs). No viajan en la response
  // de cada gasto para no inflar el payload del grid: se traen una vez y se
  // resuelven por `tarjeta_id`.
  useEffect(() => {
    fetch('/api/tarjetas', { cache: 'no-store' })
      .then(r => r.json())
      .then((data: Tarjeta[]) => {
        if (!Array.isArray(data)) return
        const map: Record<number, string> = {}
        for (const t of data) if (t.banco_icono) map[t.id] = t.banco_icono
        setTarjetaIconos(map)
      })
      .catch(() => setTarjetaIconos({}))
  }, [refreshKey])

  // Salir del modo selección al cambiar de período o ante un refresh global.
  useEffect(() => { setSelectionMode(false); setSelectedIds(new Set()) }, [filtros, refreshKey])

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const applyBulk = async (
    endpoint: 'categorias' | 'etiquetas',
    payload: Record<string, unknown>,
    action: 'add' | 'remove',
    labels: { add: string; remove: string },
  ) => {
    const ids = [...selectedIds]
    if (ids.length === 0) return
    try {
      const res = await fetch(`/api/gastos/${endpoint}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gasto_ids: ids, action, ...payload }),
      })
      if (!res.ok) throw new Error()
      toast.success(action === 'add' ? labels.add : labels.remove)
      loadGastos()
    } catch {
      toast.error('Error al actualizar la clasificación')
    }
  }

  const applyBulkCategoria = (categoriaId: number, action: 'add' | 'remove') =>
    applyBulk('categorias', { categoria_id: categoriaId }, action, { add: 'Categoría asignada', remove: 'Categoría quitada' })

  const applyBulkEtiqueta = (etiquetaId: number, action: 'add' | 'remove') =>
    applyBulk('etiquetas', { etiqueta_id: etiquetaId }, action, { add: 'Etiqueta agregada', remove: 'Etiqueta quitada' })

  // Borrado masivo de los gastos seleccionados (`DELETE /api/gastos`, todo o nada).
  const handleBulkDelete = async () => {
    const ids = [...selectedIds]
    if (ids.length === 0) return
    try {
      const res = await fetch('/api/gastos', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gasto_ids: ids }),
      })
      if (!res.ok) throw new Error()
      toast.success(`${ids.length} gasto${ids.length !== 1 ? 's' : ''} eliminado${ids.length !== 1 ? 's' : ''}`)
      setBulkDeleteOpen(false)
      setSelectionMode(false)
      setSelectedIds(new Set())
      onDeleted()
    } catch {
      toast.error('Error al eliminar los gastos')
    }
  }

  const handleDelete = async () => {
    if (!deleteId) return
    try {
      await fetch(`/api/gastos/${deleteId}`, { method: 'DELETE' })
      toast.success('Gasto eliminado')
      setDeleteId(null)
      onDeleted()
    } catch {
      toast.error('Error al eliminar')
    }
  }

  const toggleExpand = (id: number) => {
    setExpandedIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const handleToggleItemField = async (gastoId: number, itemId: number, field: 'incluye_en_total' | 'incluye_en_vencimiento', value: boolean) => {
    try {
      const res = await fetch(`/api/gastos/${gastoId}/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: value }),
      })
      if (!res.ok) throw new Error()
      setGastos(prev => prev.map(g => {
        if (g.id !== gastoId) return g
        return { ...g, items: g.items.map(i => i.id === itemId ? { ...i, [field]: value } : i) }
      }))
      if (field === 'incluye_en_vencimiento') triggerResumenRefresh()
    } catch {
      toast.error('Error al actualizar')
    }
  }

  const refreshGasto = (gastoId: number, updateDialog?: (g: Gasto) => void) => {
    return fetch(`/api/gastos/${gastoId}`)
      .then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then(updated => {
        setGastos(prev => prev.map(g => g.id === updated.id ? updated : g))
        updateDialog?.(updated)
      })
  }

  const d = new Date()
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

  // Columnas y filas estables: el contenido de una celda se re-renderiza sólo si cambió el objeto de su
  // fila (ver `Celda`). Por eso las celdas leen `_expandido`/`_seleccionado` de la fila (ver `filaDeGasto`) y no
  // del estado: usar `expandedIds` o `selectedIds` acá adentro mostraría datos viejos.
  const selectColumn = useMemo((): GridColDef => ({
    field: '_select',
    headerName: '',
    width: 50,
    sortable: false,
    disableColumnMenu: true,
    renderCell: ({ row }) => {
      if (row._type !== 'gasto') return null
      return (
        <Checkbox
          size="small"
          checked={!!row._seleccionado}
          onChange={() => toggleSelect(row.id)}
          onClick={(e) => e.stopPropagation()}
        />
      )
    },
  }), [])

  const columns = useMemo((): GridColDef[] => memoizarCeldas([
    {
      field: '_expand',
      headerName: '',
      // Ancho para warning + toggle + logos de banco/marca en filas de tarjeta.
      width: 112,
      sortable: false,
      disableColumnMenu: true,
      renderCell: ({ row }) => {
        if (row._type === 'item' || row._type === 'items_total') return null
        const hasItems = (row.items?.length ?? 0) > 0
        const expanded = !!row._expandido
        return (
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            {row.confirmado === false && (
              <Tooltip title="Gasto no confirmado">
                <WarningAmberIcon sx={{ fontSize: 16, color: '#f59e0b' }} />
              </Tooltip>
            )}
            {hasItems && (
              <Tooltip title={expanded ? 'Ocultar sub-items' : 'Ver sub-items'}>
                <IconButton size="small" onClick={() => toggleExpand(row.id)}>
                  {expanded ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
                </IconButton>
              </Tooltip>
            )}
            {row.es_tarjeta && (
              <Tooltip
                arrow
                title={
                  row.cierre ? (
                    <Box>
                      <Typography variant="caption" sx={{ display: 'block' }}>
                        <strong>Cierre:</strong> {row.cierre.fecha_cierre || '—'}
                      </Typography>
                      <Typography variant="caption" sx={{ display: 'block' }}>
                        <strong>Vencimiento:</strong> {row.cierre.fecha_vencimiento || '—'}
                      </Typography>
                      <Typography variant="caption" sx={{ display: 'block' }}>
                        <strong>Próximo cierre:</strong> {row.cierre.fecha_proximo_cierre || '—'}
                      </Typography>
                    </Box>
                  ) : 'Sin cierre cargado para este mes/año — configurarlo en /configuracion'
                }
              >
                <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', ml: 0.5 }}>
                  <TarjetaConMarca t={tarjetaDeGasto(row, tarjetaIconos)} size={20} tooltip={false} />
                </Box>
              </Tooltip>
            )}
          </Box>
        )
      },
    },
    {
      field: 'fecha_vencimiento',
      headerName: 'Vencimiento',
      width: 110,
      renderCell: ({ value, row }) => {
        if (row._type === 'items_total') return null
        if (row._type === 'item') return (
          <Typography variant="caption" color="text.disabled" sx={{ pl: 1 }}>{row._fecha ?? ''}</Typography>
        )
        const isToday = value === today
        const isPast = value < today && row.total_restante > 0
        return (
          <span style={{ color: isToday ? '#ef4444' : isPast ? '#f59e0b' : undefined, fontWeight: isToday || isPast ? 600 : undefined }}>
            {value}
          </span>
        )
      },
    },
    {
      field: 'descripcion',
      headerName: 'Descripción',
      flex: 1,
      minWidth: 150,
      renderCell: ({ value, row }) => {
        if (row._type === 'items_total') {
          const matches = row._matches
          return (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pl: 1 }}>
              <Typography variant="caption" fontWeight={700} color="text.secondary">
                TOTAL SUB-ITEMS
              </Typography>
              <Typography variant="caption" sx={{ color: matches ? '#22c55e' : '#ef4444', fontWeight: 700 }}>
                {matches ? '✓ Coincide' : '✗ No coincide'}
              </Typography>
            </Box>
          )
        }
        if (row._type === 'item') return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, pl: 1 }}>
            <SubdirectoryArrowRightIcon sx={{ fontSize: 14, color: 'text.disabled', flexShrink: 0 }} />
            <Typography variant="body2" color="text.secondary" noWrap>{value}</Typography>
          </Box>
        )
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
            <Typography variant="body2" noWrap>{value}</Typography>
            <NotasIcon notas={row.notas} />
          </Box>
        )
      },
    },
    {
      field: 'tipo_pago',
      headerName: 'Pago',
      width: 120,
      renderCell: ({ value, row }) => {
        if (row._type === 'item' || row._type === 'items_total') return null
        const showTarjeta = value === 'C' && row.tarjeta_id != null
        const tarjetaTitle = tarjetaTitulo(tarjetaDeGasto(row, tarjetaIconos))
        const bancoIcono = row.tarjeta_id != null ? tarjetaIconos[row.tarjeta_id] : undefined
        return (
          <Box sx={{ position: 'relative', display: 'inline-flex' }}>
            <Chip
              label={value === 'C' ? 'Crédito' : 'Débito'}
              size="small"
              color={value === 'C' ? 'primary' : 'default'}
              variant="outlined"
            />
            {showTarjeta && (
              <Tooltip title={tarjetaTitle}>
                <Box sx={{ ...badgeSx, top: -9, right: -12 }}>
                  <MarcaLogo marca={row.tarjeta_marca} size={18} />
                </Box>
              </Tooltip>
            )}
            {showTarjeta && hasBancoIcono(bancoIcono, row.tarjeta_banco_logo, row.tarjeta_banco) && (
              <Tooltip title={tarjetaTitle}>
                <Box sx={{ ...badgeSx, top: -9, left: -8 }}>
                  <BancoLogo banco={row.tarjeta_banco_logo} icono={bancoIcono} bancoTexto={row.tarjeta_banco} size={18} />
                </Box>
              </Tooltip>
            )}
          </Box>
        )
      },
    },
    {
      field: 'total_moneda',
      headerName: 'Total Moneda',
      width: 160,
      renderCell: ({ value, row }) => {
        if (row._type === 'item' || row._type === 'items_total') return null
        const base = fmtNum(value, row.moneda_simbolo ?? '$')
        if (row.moneda_codigo === 'ARS') return base
        return `${base} ($${new Intl.NumberFormat('es-AR').format(row.tipo_cambio)})`
      },
    },
    {
      field: 'total_ars',
      headerName: 'Total ARS',
      width: 130,
      renderCell: ({ value, row }) => {
        if (row._type === 'items_total') return (
          <span style={{ color: row._matches ? '#22c55e' : '#ef4444', fontWeight: 700 }}>
            {fmtARS(row._itemsTotal)}
          </span>
        )
        if (row._type === 'item') return (
          <span style={{ color: '#a78bfa', fontWeight: 600 }}>{fmtARS(row._monto)}</span>
        )
        // Sin confirmar y con sub-items se muestra el subtotal en vez del total
        // cargado, pero el icono de diferencia se calcula siempre contra `total_ars`.
        const unconfirmedConItems = !row.confirmado && (row.items?.length ?? 0) > 0
        const display = unconfirmedConItems
          ? checkSubitemsTotal(row.items, row.total_ars).itemsTotal
          : value
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
            <span style={{ fontWeight: 600, color: unconfirmedConItems ? '#f59e0b' : undefined }}>
              {fmtARS(display)}
            </span>
            <SubtotalDifiereIcon
              items={row.items}
              totalArs={row.total_ars}
              onClick={() => toggleExpand(row.id)}
            />
          </Box>
        )
      },
    },
    {
      field: 'total_pagado',
      headerName: 'Pagado',
      width: 120,
      renderCell: ({ value, row }) => {
        if (row._type === 'item' || row._type === 'items_total') return null
        return <span style={{ color: '#22c55e' }}>{fmtARS(value)}</span>
      },
    },
    {
      field: 'total_restante',
      headerName: 'Restante',
      width: 120,
      renderCell: ({ value, row }) => {
        if (row._type === 'item' || row._type === 'items_total') return null
        return (
          <span style={{ color: value > 0 ? '#f59e0b' : '#22c55e', fontWeight: 600 }}>
            {fmtARS(value)}
          </span>
        )
      },
    },
    {
      field: 'pasaje_mes_siguiente',
      headerName: 'Pasaje',
      width: 110,
      renderCell: ({ value, row }) => {
        if (row._type === 'item' || row._type === 'items_total') return '-'
        return value !== 0 ? <span style={{ color: '#ec4899' }}>{fmtARS(value)}</span> : '-'
      },
    },
    {
      field: 'cuota_actual',
      headerName: 'Cuotas',
      width: 80,
      renderCell: ({ row }) => {
        if (row._type === 'items_total') return null
        if (row._type === 'item') {
          if (row._cuota_actual == null && row._cuotas_totales == null) return null
          const actual = row._cuota_actual ?? '?'
          const total = row._cuotas_totales ?? '?'
          return <Typography variant="caption" color="text.secondary" sx={{ pl: 1 }}>{actual}/{total}</Typography>
        }
        if (!row.cuota_actual && !row.cuotas_totales) return '-'
        const actual = row.cuota_actual ?? '?'
        const total = row.cuotas_totales ?? '?'
        return <span style={{ fontWeight: 600 }}>{actual}/{total}</span>
      },
    },
    {
      field: 'categoria',
      headerName: 'Categoría / Etiquetas',
      width: 190,
      sortable: false,
      renderCell: ({ row }) => {
        if (row._type === 'items_total') return null
        const isItem = row._type === 'item'
        const categoria: { id: number; nombre: string } | null = isItem ? row._categoria : row.categoria
        const etiquetas: { id: number; nombre: string }[] = isItem ? (row._etiquetas ?? []) : (row.etiquetas ?? [])
        if (!categoria && etiquetas.length === 0) {
          return isItem ? null : <span style={{ color: '#6b7280', paddingLeft: 0 }}>-</span>
        }
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0, width: '100%', pl: isItem ? 1 : 0 }}>
            {categoria && (
              <Typography variant="caption" color="primary.main" fontWeight={600} noWrap sx={{ flexShrink: 0, maxWidth: '55%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {categoria.nombre}
              </Typography>
            )}
            {etiquetas.length > 0 && (
              <CategoriasCell categorias={etiquetas} prefix="🏷️ " typographyProps={{ sx: { color: 'text.disabled' } }} />
            )}
          </Box>
        )
      },
    },
    {
      field: 'actions',
      headerName: '',
      width: 190,
      sortable: false,
      disableColumnMenu: true,
      renderCell: ({ row }) => {
        if (row._type === 'items_total') return null
        if (row._type === 'item') return (
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Tooltip title={row._incluye_en_total ? 'Incluido en total' : 'Excluido del total'}>
              <Switch
                size="small"
                checked={!!row._incluye_en_total}
                onChange={(e) => handleToggleItemField(row._parentId, row._itemId, 'incluye_en_total', e.target.checked)}
                onClick={(e) => e.stopPropagation()}
              />
            </Tooltip>
            <Tooltip title={row._incluye_en_vencimiento ? 'Incluido en vencimientos' : 'Excluido de vencimientos'}>
              <Switch
                size="small"
                checked={!!row._incluye_en_vencimiento}
                onChange={(e) => handleToggleItemField(row._parentId, row._itemId, 'incluye_en_vencimiento', e.target.checked)}
                onClick={(e) => e.stopPropagation()}
              />
            </Tooltip>
          </Box>
        )
        return (
          <Box sx={{ display: 'flex', gap: 0.25 }}>
            <Tooltip title="Sub-items">
              <IconButton size="small" onClick={() => setItemGasto(row as Gasto)}>
                <ViewListIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Pagos">
              <IconButton size="small" onClick={() => setPagoGasto(row as Gasto)}>
                <PaymentsIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Copiar a otro mes">
              <IconButton size="small" onClick={() => setCopiarGasto(row as Gasto)}>
                <ContentCopyIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Evolución mensual">
              <IconButton size="small" onClick={() => setEvolucionGasto(row as Gasto)}>
                <ShowChartIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Editar">
              <IconButton size="small" onClick={() => onEdit(row as Gasto)}>
                <EditIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Eliminar">
              <IconButton size="small" onClick={() => setDeleteId(row.id)}>
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        )
      },
    },
    // Los handlers que usan las celdas sólo tocan setters y acciones del store, que no cambian.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ]), [today, tarjetaIconos, onEdit])
  const columnasConSeleccion = useMemo(() => [...memoizarCeldas([selectColumn]), ...columns], [selectColumn, columns])

  const gridSx = {
    '& .row-subitem': {
      bgcolor: 'rgba(255,255,255,0.03)',
      '&:hover': { bgcolor: 'rgba(99,102,241,0.04)' },
    },
    '& .row-items-total': {
      bgcolor: 'rgba(255,255,255,0.06)',
      borderTop: '1px solid rgba(255,255,255,0.1)',
      '&:hover': { bgcolor: 'rgba(255,255,255,0.08)' },
    },
    '& .row-unconfirmed': {
      bgcolor: 'rgba(245,158,11,0.12)',
      '&:hover': { bgcolor: 'rgba(245,158,11,0.2)' },
    },
    '& .row-unconfirmed-sub': {
      bgcolor: 'rgba(245,158,11,0.07)',
      '&:hover': { bgcolor: 'rgba(245,158,11,0.14)' },
    },
  }

  const gastosFiltrados = gastos.filter(g => {
    if (estadoPago === 'saldado') return g.total_restante <= 0 && g.confirmado
    if (estadoPago === 'pendiente') return g.total_restante > 0 || !g.confirmado
    return true
  }).filter(g => matchBusqueda(g, busqueda)).filter(g => {
    if (!fecha) return true
    return g.fecha_vencimiento === fecha
  }).filter(g => {
    // Categoría (FK único). Sentinel 0 = "Sin categoría".
    if (categoriaIds.length === 0) return true
    const catId = g.categoria?.id ?? null
    return categoriaIds.some(id => (id === 0 ? catId === null : id === catId))
  }).filter(g => {
    // Etiquetas (M2M). Sentinel 0 = "Sin etiquetas".
    if (etiquetaIds.length === 0) return true
    const tags = g.etiquetas ?? []
    return etiquetaIds.some(id => (id === 0 ? tags.length === 0 : tags.some(t => t.id === id)))
  }).filter(g => {
    // Tarjeta de pago. Sentinel 0 = "Sin tarjeta".
    if (tarjetaIds.length === 0) return true
    return tarjetaIds.some(id => (id === 0 ? g.tarjeta_id == null : g.tarjeta_id === id))
  })

  const filteredIds = gastosFiltrados.map(g => g.id)
  const allSelected = filteredIds.length > 0 && filteredIds.every(id => selectedIds.has(id))
  const toggleAll = (checked: boolean) => setSelectedIds(checked ? new Set(filteredIds) : new Set())
  // Sobre `gastos` (no sólo los filtrados): las acciones masivas también aplican a
  // toda la selección, así que la suma tiene que coincidir con el contador.
  const totalesSel = totalesSeleccion(gastos, selectedIds)

  const cantSubitems = aplanarSubitems(gastosFiltrados).length

  // Se exporta `gastosFiltrados`, no `gastos`: el CSV tiene que traer exactamente lo que
  // está en pantalla, con la búsqueda y los filtros ya aplicados.
  const exportar = (que: 'gastos' | 'subitems') => {
    const sufijo = `${filtros.anio}-${String(filtros.mes).padStart(2, '0')}`
    if (que === 'gastos') {
      descargarCsv(nombreArchivo('gastos', sufijo), gastosACsv(gastosFiltrados))
      toast.success(`${gastosFiltrados.length} gastos exportados`)
    } else {
      descargarCsv(nombreArchivo('sub-items', sufijo), subitemsACsv(gastosFiltrados))
      toast.success(`${cantSubitems} sub-ítems exportados`)
    }
  }

  // Agrupar por casa
  const groups = gastosFiltrados.reduce<Record<string, { nombre: string; rows: Gasto[] }>>((acc, g) => {
    const key = String(g.casa_id ?? 'sin-casa')
    if (!acc[key]) acc[key] = { nombre: g.casa_nombre ?? 'Sin casa', rows: [] }
    acc[key].rows.push(g)
    return acc
  }, {})

  const groupEntries = Object.values(groups)

  /** Fila de la grilla de un gasto: el mismo objeto mientras no cambien el gasto, su despliegue ni su selección. */
  const filaDeGasto = (g: Gasto) => {
    const _expandido = expandedIds.has(g.id)
    const _seleccionado = selectedIds.has(g.id)
    const previa = filasRef.current.get(g)
    if (previa && previa._expandido === _expandido && previa._seleccionado === _seleccionado) return previa
    const fila = { ...g, _type: 'gasto', _expandido, _seleccionado }
    filasRef.current.set(g, fila)
    return fila
  }

  // Construir filas planas con sub-items inyectados cuando están expandidos (para DataGrid)
  const buildFlatRows = (gastoRows: Gasto[]) => {
    const result: any[] = []
    for (const g of gastoRows) {
      result.push(filaDeGasto(g))
      if (expandedIds.has(g.id) && g.items?.length) {
        const sortedItems = [...g.items].sort((a, b) => {
          if (a.incluye_en_vencimiento !== b.incluye_en_vencimiento) {
            return a.incluye_en_vencimiento ? -1 : 1
          }
          if (!a.fecha && !b.fecha) return 0
          if (!a.fecha) return 1
          if (!b.fecha) return -1
          return a.fecha.localeCompare(b.fecha)
        })
        const { itemsTotal, matches } = checkSubitemsTotal(g.items, g.total_ars)
        result.push({
          id: `total_${g.id}`,
          _type: 'items_total',
          _parentId: g.id,
          _parentConfirmado: g.confirmado,
          _itemsTotal: itemsTotal,
          _gastoTotal: g.total_ars,
          _matches: matches,
        })
        for (const item of sortedItems) {
          result.push({
            id: `item_${item.id}`,
            _type: 'item',
            _itemId: item.id,
            _parentId: g.id,
            _parentConfirmado: g.confirmado,
            descripcion: item.descripcion,
            _monto: item.monto,
            _fecha: item.fecha,
            _cuota_actual: item.cuota_actual,
            _cuotas_totales: item.cuotas_totales,
            _incluye_en_total: item.incluye_en_total,
            _incluye_en_vencimiento: item.incluye_en_vencimiento,
            _categoria: item.categoria ?? null,
            _etiquetas: item.etiquetas ?? [],
          })
        }
      }
    }
    return result
  }

  // Render de una card en mobile para un gasto
  const renderGastoCard = (g: Gasto) => {
    const isToday = g.fecha_vencimiento === today
    const isPast = g.fecha_vencimiento < today && g.total_restante > 0
    const vencColor = isToday ? '#ef4444' : isPast ? '#f59e0b' : undefined
    const hasItems = (g.items?.length ?? 0) > 0
    const expanded = expandedIds.has(g.id)
    const displayTotalARS = !g.confirmado && hasItems
      ? checkSubitemsTotal(g.items, g.total_ars).itemsTotal
      : g.total_ars

    return (
      <Card
        key={g.id}
        variant="outlined"
        sx={{
          bgcolor: g.confirmado === false ? 'rgba(245,158,11,0.12)' : undefined,
          borderColor: g.confirmado === false ? 'rgba(245,158,11,0.3)' : undefined,
        }}
      >
        <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
          {/* Header: descripción + menu */}
          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
            {selectionMode && (
              <Checkbox
                size="small"
                sx={{ p: 0.5, mt: -0.25 }}
                checked={selectedIds.has(g.id)}
                onChange={() => toggleSelect(g.id)}
              />
            )}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.25 }}>
                {g.confirmado === false && (
                  <WarningAmberIcon sx={{ fontSize: 14, color: '#f59e0b', flexShrink: 0 }} />
                )}
                {(g.tarjeta_id || g.es_tarjeta) && (
                  <Tooltip title={g.tarjeta_id || g.tarjeta_nombre ? tarjetaTitulo(tarjetaDeGasto(g, tarjetaIconos)) : ''}>
                    <Box sx={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center' }}>
                      <TarjetaConMarca t={tarjetaDeGasto(g, tarjetaIconos)} size={20} tooltip={false} />
                    </Box>
                  </Tooltip>
                )}
                <Typography variant="body2" fontWeight={600} sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {g.descripcion}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, fontSize: 12 }}>
                <Chip
                  label={g.tipo_pago === 'C' ? 'Crédito' : 'Débito'}
                  size="small"
                  color={g.tipo_pago === 'C' ? 'primary' : 'default'}
                  variant="outlined"
                  sx={{ height: 20, fontSize: 11 }}
                />
                <Typography variant="caption" sx={{ color: vencColor, fontWeight: vencColor ? 600 : undefined }}>
                  {g.fecha_vencimiento}
                </Typography>
                {(g.cuota_actual != null || g.cuotas_totales != null) && (
                  <Typography variant="caption" color="text.secondary">
                    Cuota {g.cuota_actual ?? '?'}/{g.cuotas_totales ?? '?'}
                  </Typography>
                )}
                {g.categoria && (
                  <Typography variant="caption" color="primary.main" fontWeight={600}>{g.categoria.nombre}</Typography>
                )}
                <CategoriasCell categorias={g.etiquetas} prefix="🏷️ " />
              </Box>
              {/* En mobile la nota se muestra en texto: un tooltip sobre un icono chico
                  no se puede abrir cómodamente con el dedo. */}
              {g.notas?.trim() && (
                <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5, mt: 0.5 }}>
                  <StickyNote2OutlinedIcon sx={{ fontSize: 13, color: 'text.disabled', flexShrink: 0, mt: '2px' }} />
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                  >
                    {g.notas}
                  </Typography>
                </Box>
              )}
            </Box>
            <IconButton
              size="small"
              onClick={(e) => setMenuAnchor({ el: e.currentTarget, gasto: g })}
              sx={{ flexShrink: 0 }}
            >
              <MoreVertIcon fontSize="small" />
            </IconButton>
          </Box>

          {/* Totales */}
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 0.5, mt: 1, pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>Total</Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <Typography variant="body2" fontWeight={600} sx={{ color: !g.confirmado && hasItems ? '#f59e0b' : undefined }}>
                  {fmtARS(displayTotalARS)}
                </Typography>
                <SubtotalDifiereIcon
                  items={g.items}
                  totalArs={g.total_ars}
                  onClick={() => toggleExpand(g.id)}
                  size={14}
                />
              </Box>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>Pagado</Typography>
              <Typography variant="body2" fontWeight={600} sx={{ color: '#22c55e' }}>
                {fmtARS(g.total_pagado)}
              </Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>Restante</Typography>
              <Typography variant="body2" fontWeight={600} sx={{ color: g.total_restante > 0 ? '#f59e0b' : '#22c55e' }}>
                {fmtARS(g.total_restante)}
              </Typography>
            </Box>
          </Box>

          {/* Extras opcionales */}
          {(g.pasaje_mes_siguiente !== 0 || (g.moneda_codigo !== 'ARS')) && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mt: 1 }}>
              {g.moneda_codigo !== 'ARS' && (
                <Typography variant="caption" color="text.secondary">
                  {fmtNum(g.total_moneda, g.moneda_simbolo ?? '$')} (TC ${new Intl.NumberFormat('es-AR').format(g.tipo_cambio)})
                </Typography>
              )}
              {g.pasaje_mes_siguiente !== 0 && (
                <Typography variant="caption" sx={{ color: '#ec4899' }}>
                  Pasaje: {fmtARS(g.pasaje_mes_siguiente)}
                </Typography>
              )}
            </Box>
          )}

          {/* Botón expandir sub-items */}
          {hasItems && (
            <Box sx={{ mt: 1 }}>
              <Box
                onClick={() => toggleExpand(g.id)}
                sx={{
                  display: 'flex', alignItems: 'center', gap: 0.5,
                  cursor: 'pointer', color: 'primary.main',
                  fontSize: 12, fontWeight: 500,
                  userSelect: 'none',
                }}
              >
                {expanded ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
                {expanded ? 'Ocultar' : 'Ver'} {g.items.length} sub-item{g.items.length !== 1 ? 's' : ''}
              </Box>
              {expanded && renderSubItems(g)}
            </Box>
          )}
        </CardContent>
      </Card>
    )
  }

  const renderSubItems = (g: Gasto) => {
    const sortedItems = [...g.items].sort((a, b) => {
      if (a.incluye_en_vencimiento !== b.incluye_en_vencimiento) {
        return a.incluye_en_vencimiento ? -1 : 1
      }
      if (!a.fecha && !b.fecha) return 0
      if (!a.fecha) return 1
      if (!b.fecha) return -1
      return a.fecha.localeCompare(b.fecha)
    })
    const { itemsTotal, matches } = checkSubitemsTotal(g.items, g.total_ars)

    return (
      <Box sx={{ mt: 1, pl: 1, borderLeft: '2px solid', borderColor: 'divider' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.5, mb: 0.5, borderBottom: '1px dashed', borderColor: 'divider' }}>
          <Typography variant="caption" fontWeight={700} color="text.secondary">TOTAL SUB-ITEMS</Typography>
          <Box sx={{ textAlign: 'right' }}>
            <Typography variant="caption" sx={{ color: matches ? '#22c55e' : '#ef4444', fontWeight: 700, display: 'block', lineHeight: 1.2 }}>
              {fmtARS(itemsTotal)}
            </Typography>
            <Typography variant="caption" sx={{ color: matches ? '#22c55e' : '#ef4444', fontSize: 10 }}>
              {matches ? '✓ Coincide' : '✗ No coincide'}
            </Typography>
          </Box>
        </Box>
        {sortedItems.map(item => (
          <Box key={item.id} sx={{ py: 0.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
              <Typography variant="body2" sx={{ color: '#a78bfa', flex: 1, fontSize: 13 }}>
                {item.descripcion}
              </Typography>
              <Typography variant="body2" fontWeight={600} sx={{ fontSize: 13 }}>
                {fmtARS(item.monto)}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
              {item.fecha && <Typography variant="caption" color="text.disabled">{item.fecha}</Typography>}
              {(item.cuota_actual != null || item.cuotas_totales != null) && (
                <Typography variant="caption" color="text.secondary">
                  {item.cuota_actual ?? '?'}/{item.cuotas_totales ?? '?'}
                </Typography>
              )}
              {item.categoria && (
                <Typography variant="caption" color="primary.main">{item.categoria.nombre}</Typography>
              )}
              <CategoriasCell categorias={item.etiquetas} prefix="🏷️ " typographyProps={{ color: 'text.disabled' }} />
              <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <Tooltip title="Incluido en total">
                  <Switch
                    size="small"
                    checked={!!item.incluye_en_total}
                    onChange={(e) => handleToggleItemField(g.id, item.id, 'incluye_en_total', e.target.checked)}
                  />
                </Tooltip>
                <Tooltip title="Incluido en vencimientos">
                  <Switch
                    size="small"
                    checked={!!item.incluye_en_vencimiento}
                    onChange={(e) => handleToggleItemField(g.id, item.id, 'incluye_en_vencimiento', e.target.checked)}
                  />
                </Tooltip>
              </Box>
            </Box>
          </Box>
        ))}
      </Box>
    )
  }

  if (loading) {
    if (isMobile) {
      return (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <Typography variant="body2" color="text.secondary">Cargando...</Typography>
        </Box>
      )
    }
    return <AppDataGrid rows={[]} columns={columns} loading autoHeight sx={gridSx} />
  }

  if (groupEntries.length === 0) {
    return (
      <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 4, textAlign: 'center' }}>
        <Typography color="text.secondary">
          {busqueda.trim() || fecha || categoriaIds.length > 0 || etiquetaIds.length > 0 || tarjetaIds.length > 0 ? 'No se encontraron gastos para esos filtros.' : 'No hay gastos para el período seleccionado.'}
        </Typography>
      </Box>
    )
  }

  return (
    <>
      {selectionMode ? (
        <BulkAccionesBar
          count={selectedIds.size}
          totales={totalesSel}
          totalFiltrados={filteredIds.length}
          allSelected={allSelected}
          onToggleAll={toggleAll}
          onApplyCategoria={applyBulkCategoria}
          onApplyEtiqueta={applyBulkEtiqueta}
          onDelete={() => setBulkDeleteOpen(true)}
          onCancel={() => { setSelectionMode(false); setSelectedIds(new Set()) }}
        />
      ) : (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mb: 1 }}>
          <Button
            size="small"
            startIcon={<FileDownloadIcon />}
            onClick={(e) => setExportAnchor(e.currentTarget)}
            disabled={gastosFiltrados.length === 0}
          >
            Exportar
          </Button>
          <Button
            size="small"
            startIcon={<ChecklistIcon />}
            onClick={() => setSelectionMode(true)}
          >
            Seleccionar varios
          </Button>
        </Box>
      )}

      {/* Exporta lo que está en pantalla (filtros ya aplicados), no todo el mes: el CSV
          tiene que coincidir con lo que el usuario está viendo. */}
      <Menu anchorEl={exportAnchor} open={!!exportAnchor} onClose={() => setExportAnchor(null)}>
        <MenuItem onClick={() => { exportar('gastos'); setExportAnchor(null) }}>
          <ListItemText
            primary="Gastos"
            secondary={`${gastosFiltrados.length} fila${gastosFiltrados.length === 1 ? '' : 's'}`}
          />
        </MenuItem>
        <MenuItem
          onClick={() => { exportar('subitems'); setExportAnchor(null) }}
          disabled={cantSubitems === 0}
        >
          <ListItemText
            primary="Sub-ítems"
            secondary={cantSubitems === 0 ? 'No hay sub-ítems' : `${cantSubitems} fila${cantSubitems === 1 ? '' : 's'}`}
          />
        </MenuItem>
      </Menu>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: { xs: 2, sm: 3 } }}>
        {groupEntries.map(({ nombre, rows }) => {
          const totalARS = rows.reduce((s, r) => s + r.total_ars, 0)
          const totalRestante = rows.reduce((s, r) => s + r.total_restante, 0)
          return (
            <Box key={nombre}>
              {/* Header del grupo */}
              <Box sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                alignItems: { xs: 'stretch', sm: 'center' },
                justifyContent: 'space-between',
                gap: 0.5,
                mb: 1, px: 0.5,
              }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <HomeIcon sx={{ fontSize: 18, color: 'primary.main' }} />
                  <Typography fontWeight={700} fontSize={15}>{nombre}</Typography>
                  <Chip label={`${rows.length} gasto${rows.length !== 1 ? 's' : ''}`} size="small" variant="outlined" />
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                  <Typography variant="body2" color="text.secondary">
                    Total: <strong style={{ color: '#fff' }}>{fmtARS(totalARS)}</strong>
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Restante: <strong style={{ color: totalRestante > 0 ? '#f59e0b' : '#22c55e' }}>{fmtARS(totalRestante)}</strong>
                  </Typography>
                </Box>
              </Box>

              {/* Cards en mobile, DataGrid en desktop */}
              {isMobile ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {rows.map(g => renderGastoCard(g))}
                </Box>
              ) : (
                <AppDataGrid
                  rows={buildFlatRows(sortGastos(rows))}
                  columns={selectionMode ? columnasConSeleccion : columns}
                  autoHeight
                  hideFooter
                  sortingMode="server"
                  sortModel={sortModel}
                  onSortModelChange={(m) => setSortModel(m)}
                  getRowId={row => row.id}
                  getRowClassName={({ row }) => {
                    if (row._type === 'gasto') return row.confirmado === false ? 'row-unconfirmed' : ''
                    if (row._type === 'item') return row._parentConfirmado === false ? 'row-unconfirmed-sub row-subitem' : 'row-subitem'
                    if (row._type === 'items_total') return row._parentConfirmado === false ? 'row-unconfirmed-sub row-items-total' : 'row-items-total'
                    return ''
                  }}
                  isRowSelectable={({ row }) => row._type === 'gasto'}
                  selectedRowId={selectedGastoId}
                  onSelectedRowChange={(id) => setSelectedGastoId(id as number | null)}
                  onDeleteKeyPress={(id) => setDeleteId(id as number)}
                  sx={gridSx}
                />
              )}
            </Box>
          )
        })}
      </Box>

      {/* Menú de acciones en mobile */}
      <Menu
        anchorEl={menuAnchor?.el ?? null}
        open={!!menuAnchor}
        onClose={() => setMenuAnchor(null)}
      >
        <MenuItem onClick={() => { if (menuAnchor) setItemGasto(menuAnchor.gasto); setMenuAnchor(null) }}>
          <ListItemIcon><ViewListIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Sub-items</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { if (menuAnchor) setPagoGasto(menuAnchor.gasto); setMenuAnchor(null) }}>
          <ListItemIcon><PaymentsIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Pagos</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { if (menuAnchor) setCopiarGasto(menuAnchor.gasto); setMenuAnchor(null) }}>
          <ListItemIcon><ContentCopyIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Copiar a otro mes</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { if (menuAnchor) setMoverGasto(menuAnchor.gasto); setMenuAnchor(null) }}>
          <ListItemIcon><DriveFileMoveIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Mover a otro mes</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { if (menuAnchor) setEvolucionGasto(menuAnchor.gasto); setMenuAnchor(null) }}>
          <ListItemIcon><ShowChartIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Evolución mensual</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { if (menuAnchor) onEdit(menuAnchor.gasto); setMenuAnchor(null) }}>
          <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Editar</ListItemText>
        </MenuItem>
        <MenuItem
          onClick={() => { if (menuAnchor) setDeleteId(menuAnchor.gasto.id); setMenuAnchor(null) }}
          sx={{ color: 'error.main' }}
        >
          <ListItemIcon><DeleteIcon fontSize="small" color="error" /></ListItemIcon>
          <ListItemText>Eliminar</ListItemText>
        </MenuItem>
      </Menu>

      <ConfirmDialog
        open={deleteId !== null}
        title="Eliminar gasto"
        message="¿Estás seguro que querés eliminar este gasto? Esta acción no se puede deshacer."
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        title="Eliminar gastos"
        message={`¿Estás seguro que querés eliminar ${selectedIds.size} gasto${selectedIds.size !== 1 ? 's' : ''}? Se borran también sus pagos y sub-items. Esta acción no se puede deshacer.`}
        confirmLabel={`Eliminar ${selectedIds.size}`}
        onConfirm={handleBulkDelete}
        onCancel={() => setBulkDeleteOpen(false)}
      />

      <PagoDialog
        open={pagoGasto !== null}
        gasto={pagoGasto}
        onClose={() => setPagoGasto(null)}
        onChanged={(fullReload) => {
          refreshGasto(pagoGasto!.id, updated => setPagoGasto(updated)).catch(() => {})
          triggerResumenRefresh()
          if (fullReload) triggerRefresh()
        }}
      />

      <GastoItemDialog
        open={itemGasto !== null}
        gasto={itemGasto}
        onClose={() => setItemGasto(null)}
        onChanged={(fullReload) => {
          refreshGasto(itemGasto!.id, updated => setItemGasto(updated)).catch(() => {})
          triggerResumenRefresh()
          if (fullReload) triggerRefresh()
        }}
        onReload={async () => {
          await refreshGasto(itemGasto!.id, updated => setItemGasto(updated))
          triggerResumenRefresh()
        }}
      />

      <CopiarGastoDialog
        open={copiarGasto !== null}
        gasto={copiarGasto}
        onClose={() => setCopiarGasto(null)}
        onCopied={() => { setCopiarGasto(null); onDeleted() }}
      />

      <EvolucionGastoDialog
        open={evolucionGasto !== null}
        gasto={evolucionGasto}
        mes={filtros.mes}
        anio={filtros.anio}
        onClose={() => setEvolucionGasto(null)}
      />

      <MoverGastoDialog
        gasto={moverGasto}
        onClose={() => setMoverGasto(null)}
        // Refresh global: el gasto sale del mes que se está mirando, así que la grilla y
        // las cards del resumen quedan desactualizadas si sólo se recarga la fila.
        onMoved={onDeleted}
      />
    </>
  )
}

// Memoizado: buscar o abrir un diálogo re-renderiza la página, no este bloque.
export default memo(GastosTable)
