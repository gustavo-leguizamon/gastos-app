// `ModoPropina` vive en `propina.ts` (junto a la lógica que lo interpreta). El import es
// sólo de tipo: se borra al compilar, así que no genera ciclo con ese módulo.
import type { ModoPropina } from './propina'
// Igual que `ModoPropina`: los tipos de la operación de divisa viven en `divisas-compute.ts`,
// junto a la lógica que los interpreta. Import sólo de tipo, no genera ciclo.
import type { ComisionMoneda, TipoOperacionDivisa } from './divisas-compute'
// El detalle del estimado próximo mes lo arma `computeResumen`; mismo criterio.
import type { EstimadoDetalle } from './resumen-compute'

export type { EstimadoDetalle, EstimadoHistorico, CriterioEstimado } from './resumen-compute'

export interface Moneda {
  id: number
  codigo: string
  nombre: string
  simbolo: string
}

export interface Casa {
  id: number
  nombre: string
}

export type TarjetaMarca = 'visa' | 'mastercard' | 'amex' | 'diners' | 'discover' | 'jcb' | 'otra'

/** Banco emisor, elegido de una lista fija (ver `BANCOS` en `BancoLogo.tsx`). */
export type TarjetaBanco =
  | 'galicia' | 'santander' | 'bbva' | 'nacion' | 'provincia' | 'ciudad' | 'macro'
  | 'icbc' | 'hsbc' | 'supervielle' | 'patagonia' | 'credicoop' | 'comafi'
  | 'hipotecario' | 'brubank' | 'uala' | 'naranja' | 'mercadopago' | 'otro'

export interface Tarjeta {
  id: number
  nombre: string
  banco: string | null
  marca: TarjetaMarca | null
  banco_logo: TarjetaBanco | null
  /** Icono subido por el usuario (data URI). Gana sobre `banco_logo`. */
  banco_icono: string | null
  /**
   * Período desde el que la tarjeta está de baja: deja de aparecer en /gastos **desde ese
   * mes inclusive**, pero sigue existiendo para no perder el histórico. Ambos `null` =
   * activa. Ver `src/lib/tarjetas-baja.ts`.
   */
  baja_mes: number | null
  baja_anio: number | null
  cierres?: TarjetaCierre[]
}

export interface TarjetaCierre {
  id: number
  tarjeta_id: number
  mes: number
  anio: number
  fecha_cierre: string | null
  fecha_vencimiento: string | null
  fecha_proximo_cierre: string | null
  created_at: string
  updated_at: string
}

export interface Categoria {
  id: number
  nombre: string
  // Cantidad de gastos + sub-items que la referencian (sólo en GET /api/categorias).
  uso?: number
}

// Etiqueta: corte transversal (M2M). Misma forma que Categoria.
export interface Etiqueta {
  id: number
  nombre: string
  // Cantidad de gastos + sub-items que la referencian (sólo en GET /api/etiquetas).
  uso?: number
}

export interface Concepto {
  id: number
  nombre: string
  // Cantidad de gastos + sub-items que lo referencian (sólo en /api/conceptos).
  uso?: number
}

export interface GastoItem {
  id: number
  gasto_id: number
  concepto_id: number
  descripcion: string
  monto: number
  fecha: string | null
  cuota_actual: number | null
  cuotas_totales: number | null
  incluye_en_total: boolean
  incluye_en_vencimiento: boolean
  verificado: boolean
  // Categoría única (partición) + etiquetas (corte transversal).
  categoria_id: number | null
  categoria: Categoria | null
  etiqueta_ids: number[]
  etiquetas: Etiqueta[]
  created_at: string
}

export interface Pago {
  id: number
  gasto_id: number
  fecha: string
  monto: number
  created_at: string
}

export interface Gasto {
  id: number
  casa_id: number
  casa_nombre?: string
  concepto_id: number
  descripcion: string
  fecha_vencimiento: string
  tipo_pago: 'C' | 'D'
  moneda_id: number
  moneda_codigo?: string
  moneda_simbolo?: string
  tipo_cambio: number
  total_moneda: number
  total_ars: number
  total_pagado: number
  total_restante: number
  pasaje_mes_siguiente: number
  tarjeta_id: number | null
  tarjeta_nombre?: string | null
  tarjeta_banco?: string | null
  tarjeta_marca?: TarjetaMarca | null
  tarjeta_banco_logo?: TarjetaBanco | null
  // Categoría única (partición) + etiquetas (corte transversal).
  categoria_id: number | null
  /** Promoción de reintegro a la que cuenta este gasto, o `null`. */
  promocion_id: number | null
  /** Fecha de compra con la promo (YYYY-MM-DD): a qué ciclo del tope cuenta. `null` = el de su mes. */
  promocion_fecha: string | null
  categoria: Categoria | null
  etiqueta_ids: number[]
  etiquetas: Etiqueta[]
  cuota_actual: number | null
  cuotas_totales: number | null
  mes: number
  anio: number
  notas: string | null
  confirmado: boolean
  es_tarjeta: boolean
  cierre?: {
    fecha_cierre: string | null
    fecha_vencimiento: string | null
    fecha_proximo_cierre: string | null
  } | null
  created_at: string
  updated_at: string
  pagos: Pago[]
  items: GastoItem[]
}

export interface GastoFormData {
  fecha_vencimiento: string
  descripcion: string
  casa_id: number
  tipo_pago: 'C' | 'D'
  moneda_id: number
  tipo_cambio: number
  total_moneda: number
  total_pagado: number
  pasaje_mes_siguiente: number
  tarjeta_id: number | null
  cuota_actual: number | null
  cuotas_totales: number | null
  mes: number
  anio: number
  notas: string
  confirmado: boolean
  categoria_id: number | null
  /** Promoción de reintegro a la que cuenta este gasto, o `null`. */
  promocion_id?: number | null
  promocion_fecha?: string | null
  etiqueta_ids: number[]
  es_tarjeta: boolean
  pagado_completo?: boolean
  /**
   * Propina cargada junto al gasto, en la moneda del gasto. Campo sólo del form: no se
   * persiste en `Gasto`, el alta lo convierte en un segundo gasto. Ver `src/lib/propina.ts`.
   */
  propina?: number
  /** Si `propina` viene incluida en `total_moneda` o se suma encima. */
  propina_modo?: ModoPropina
  /**
   * Categoría del gasto de propina, editable aparte de la del gasto. Arranca en `Propinas`
   * (`resolveCategoriaPropina`). También sólo del form.
   */
  propina_categoria_id?: number | null
  /**
   * Etiquetas del gasto de propina. `null` = heredar las del gasto de origen; cualquier
   * valor explícito (incluido `[]`) gana. También sólo del form.
   */
  propina_etiqueta_ids?: number[] | null
}

export interface Settings {
  estim_meses_atras: number
  estim_missing_behavior: 'zero' | 'average_found'
  estim_incluir_cuotas_vigentes: boolean
  estim_excluir_ultima_cuota: boolean
  /** Casa preseleccionada al abrir el alta de un gasto (null = sin default). */
  casa_default_id: number | null
}

/**
 * Valores con los que se prefillea el alta al elegir un concepto ya usado: se leen del último
 * gasto de ese concepto (`GET /api/conceptos/[id]/ultimo-uso`). `origen` identifica de qué mes
 * salieron para poder mostrarlo en el form. Null cuando el concepto no tiene histórico.
 */
export interface ConceptoDefaults {
  casa_id: number
  tipo_pago: 'C' | 'D'
  moneda_id: number
  tipo_cambio: number
  tarjeta_id: number | null
  categoria_id: number | null
  etiqueta_ids: number[]
  total_moneda: number
  origen: { mes: number; anio: number }
}

export interface Resumen {
  total_gastos: number
  total_gastos_neto: number
  total_tarjetas: number
  total_pasajes: number
  total_restante: number
  total_restante_neto: number
  total_pagado: number
  pagar_hoy: number
  /** Lo que ya venció y sigue impago dentro del mes consultado. */
  total_vencido: number
  total_proximo_mes: number
  /** Suma de los ingresos cargados para el mes. */
  total_ingresos: number
  /** Lo gastado en débito/efectivo (`tipo_pago === 'D'`), incluye los resúmenes de tarjeta. */
  total_debito: number
  /** `total_ingresos − total_debito`. */
  total_ahorro: number
  /** `total_ahorro` como % de `total_ingresos` (0 si no hay ingresos). */
  ahorro_pct: number
  /** Cómo se formó `total_proximo_mes`, una fila por unidad (gasto o grupo de sub-items). */
  detalle_proximo_mes: EstimadoDetalle[]
}

/**
 * Ingreso de dinero de un mes. Se cargan varios (los cobros entran en días distintos) y el
 * total del mes es la suma. `casa_id` opcional: sin casa el ingreso es general y cuenta para
 * cualquier casa que se filtre.
 */
export interface Ingreso {
  id: number
  fecha: string
  mes: number
  anio: number
  moneda_id: number
  moneda_codigo: string | null
  moneda_simbolo: string | null
  /** Cotización a ARS. Siempre 1 cuando la moneda es ARS (el caso normal). */
  tipo_cambio: number
  /** Monto en la moneda del ingreso. */
  monto_moneda: number
  /** `monto_moneda * tipo_cambio` — derivado, no se persiste. */
  monto_ars: number
  descripcion: string | null
  casa_id: number | null
  casa_nombre: string | null
  created_at: string
  updated_at: string
}

export interface Inversion {
  id: number
  nombre: string
  /** Moneda de los montos de sus movimientos. `null` = sin declarar, se muestra como ARS. */
  moneda_id: number | null
  moneda_codigo: string | null
  moneda_simbolo: string | null
  created_at: string
}

export interface Movimiento {
  id: number
  inversion_id: number
  fecha: string
  monto_actual: number
  movimiento: number
  /** Motivo del movimiento, texto libre. `null` = no se aclaró. */
  descripcion: string | null
  created_at: string
}

/**
 * Una operación de compra/venta de divisa. `cantidad` es **siempre positiva**: la dirección
 * la da `tipo`. La tenencia, el costo en pesos y el resultado no viajan acá porque no
 * existen a nivel fila — se derivan de la corrida (`computeOperaciones`).
 */
export interface OperacionDivisa {
  id: number
  fecha: string
  tipo: TipoOperacionDivisa
  moneda_id: number
  moneda_codigo: string | null
  moneda_simbolo: string | null
  cantidad: number
  /** ARS por unidad pactados. `null` en un `rendimiento`: no se compró, no hubo precio. */
  cotizacion: number | null
  comision: number
  /** De qué lado se cobró la comisión: cambia la divisa que quedó o los pesos que salieron. */
  comision_moneda: ComisionMoneda
  /** Banco, broker, billetera. Texto libre. */
  plataforma: string | null
  descripcion: string | null
  created_at: string
  updated_at: string
}

/** Cotización de referencia de una divisa en una fecha: con qué precio se valúa la tenencia. */
export interface CotizacionDivisa {
  id: number
  moneda_id: number
  fecha: string
  /** ARS por unidad. */
  valor: number
  /** BNA, MEP, blue, cripto. Informativo. */
  fuente: string | null
}

export interface Sueldo {
  id: number
  fecha: string
  /** Período al que se imputa el cobro (explícito, como en `Gasto` e `Ingreso`). */
  mes: number
  anio: number
  sueldo_teorico: number
  sueldo_ars: number
  sueldo_usd: number
  cotizacion_bna: number
  cotizacion_mep: number
  created_at: string
  updated_at: string
}

export interface FiltrosGastos {
  mes: number
  anio: number
  casa_id: number | null
  tipo_pago: 'C' | 'D' | null
}

export interface ReporteCategoria {
  id: number | null
  nombre: string
  total_ars: number
}

export interface ReporteMes {
  mes: number
  anio: number
  label: string
  total_ars: number
}

export interface ReporteConcepto {
  concepto_id: number
  nombre: string
  total_ars: number
}

export interface ReporteTarjeta {
  id: number | null
  nombre: string
  total_ars: number
}

export interface ReporteTipoPago {
  tipo: 'C' | 'D'
  nombre: string
  total_ars: number
}

/** Partición por casa. Misma forma que `ReporteCategoria`. */
export interface ReporteCasa {
  id: number | null
  nombre: string
  total_ars: number
}

export interface Reporte {
  kpis: {
    total: number
    promedio_mensual: number
    cantidad_gastos: number
    meses: number
    /** Total de la ventana anterior del mismo largo. `null` si no se pidió comparación. */
    total_previo: number | null
    /** Variación % contra `total_previo`. `null` sin comparación o si el previo fue 0. */
    variacion_pct: number | null
  }
  por_categoria: ReporteCategoria[]
  por_etiqueta: ReporteCategoria[]
  por_mes: ReporteMes[]
  top_conceptos: ReporteConcepto[]
  por_tarjeta: ReporteTarjeta[]
  por_tipo_pago: ReporteTipoPago[]
  por_casa: ReporteCasa[]
}

export interface FiltrosReporte {
  mes_desde: number
  anio_desde: number
  mes_hasta: number
  anio_hasta: number
  casa_id: number | null
  tipo_pago: 'C' | 'D' | null
  categoria_ids: number[]
  etiqueta_ids: number[]
  tarjeta_ids: number[]
  concepto_ids: number[]
}

/** Tope mensual de una categoría. La ausencia de fila = "sin presupuesto" (no es un 0). */
export interface Presupuesto {
  id: number
  categoria_id: number
  categoria_nombre: string | null
  mes: number
  anio: number
  monto: number
  /** El reparto automático no lo toca: gasto fijo marcado, o ajustado a mano. */
  fijado: boolean
}

export type EstadoPresupuesto = 'ok' | 'cerca' | 'excedido'

/** Una categoría con su tope (si tiene) y lo que se lleva gastado del período. */
export interface EjecucionPresupuesto {
  categoria_id: number
  categoria_nombre: string
  /** `null` cuando la categoría tiene gasto pero no tiene tope cargado. */
  monto: number | null
  gastado: number
  restante: number | null
  consumido_pct: number | null
  estado: EstadoPresupuesto
}

export interface TotalesPresupuesto {
  presupuestado: number
  /** Sólo lo gastado en categorías **con** tope, para que sea comparable con el total. */
  gastado: number
  /** Lo gastado en categorías sin tope, informado aparte. */
  sin_presupuesto: number
  restante: number
  consumido_pct: number | null
  excedidas: number
}

/**
 * Objetivo de ahorro del mes, con los supuestos con los que se generaron los topes: sin ellos
 * no se puede recalcular después ni explicar de dónde salió cada uno.
 */
export interface ObjetivoAhorro {
  id: number
  mes: number
  anio: number
  monto: number
  ingresos_esperados: number
  base: 'devengado' | 'caja'
  meses_historico: number
}

/**
 * Los topes del período con su ejecución **en las dos bases** (ver `presupuestos-base.ts`).
 * Los topes son los mismos; lo que cambia es contra qué se los compara: `ejecucion`/`totales`
 * mide lo consumido (devengado) y `ejecucion_caja`/`totales_caja` la plata que salió de la
 * cuenta (caja, la misma que mide el ahorro del mes).
 */
export interface PresupuestosResponse {
  mes: number
  anio: number
  presupuestos: Presupuesto[]
  ejecucion: EjecucionPresupuesto[]
  totales: TotalesPresupuesto
  ejecucion_caja: EjecucionPresupuesto[]
  totales_caja: TotalesPresupuesto
  /** Débito del mes que no quedó atribuido a ninguna categoría. 0 es lo normal. */
  no_atribuido_caja: number
  /** `null` si los topes se cargaron a mano y no hay meta contra la cual medirlos. */
  objetivo: ObjetivoAhorro | null
  /** Ingresos ya cargados del mes. */
  ingresos_mes: number
  /** Prefill del wizard: `ingresos_mes` si hay, si no el promedio de los meses previos. */
  ingresos_sugeridos: number
}

// ── Promociones (reintegros recurrentes) ─────────────────────────────────────────────
// Ver `src/lib/promociones-compute.ts` y `docs/claude/promociones.md`.

export interface PromocionTarjeta {
  id: number
  nombre: string
  banco: string | null
  marca: TarjetaMarca | null
  banco_logo: TarjetaBanco | null
  banco_icono: string | null
}

export interface PromocionUso {
  id: number
  promocion_id: number
  fecha: string
  mes: number
  anio: number
  monto_gasto: number
  notas: string | null
}

/** Consumo y reintegro de una promo en un período. Se calcula, no se persiste. */
export interface ProgresoPromocion {
  consumo_auto: number
  consumo_manual: number
  consumo: number
  /** Gasto que agota justo el tope (`tope ÷ %`, o en monto fijo compras necesarias × mínima). */
  gasto_minimo: number
  gasto_restante: number
  reintegrado: number
  disponible: number
  pct_tope: number
  estado: 'sin_uso' | 'en_curso' | 'tope_alcanzado'
  /** Monto fijo: compras que llegaron a la mínima en el ciclo (`null` en porcentaje). */
  compras_validas: number | null
  /** Monto fijo: compras de la mínima que faltan para el tope (`null` en porcentaje). */
  compras_restantes: number | null
}

export interface Promocion {
  id: number
  lugar: string
  concepto_ids: number[]
  concepto_nombres: string[]
  /** Categorías y etiquetas vinculadas: igual que los conceptos, sólo sugieren (OR entre todos). */
  categoria_ids: number[]
  categoria_nombres: string[]
  etiqueta_ids: number[]
  etiqueta_nombres: string[]
  /** `porcentaje` o `monto_fijo` (un monto por cada compra que llegue a `compra_minima`). */
  tipo: 'porcentaje' | 'monto_fijo'
  /** 0 en monto fijo. */
  porcentaje: number
  tope_mensual: number
  monto_reintegro: number | null
  /** Lo mínimo que tiene que tener cada compra para sumar (los dos tipos). `null` = cualquiera. */
  compra_minima: number | null
  /** 0 = lunes … 6 = domingo. */
  dias: number[]
  tarjeta_ids: number[]
  tarjetas: PromocionTarjeta[]
  /** Vale pagando en efectivo (débito sin tarjeta). */
  efectivo: boolean
  /** Dónde vale: en el local, online o en ambos. */
  modalidad: 'presencial' | 'virtual' | 'ambas'
  activa: boolean
  notas: string | null
  /** Vigencia (YYYY-MM-DD, inclusive); `null` = sin límite de ese lado. */
  vigente_desde: string | null
  vigente_hasta: string | null
  /** Día del mes en que se reinicia el tope (1 = mes calendario). */
  dia_reinicio: number
}

/** Vencimiento del reintegro de una promo en un ciclo (cargado a mano). */
export interface ReintegroPromo {
  /** YYYY-MM-DD, último día para usarlo; `null` = sin vencimiento. */
  vence_el: string | null
  /** Se usó entero: el lote deja de sumar al saldo. */
  utilizado: boolean
}

/** Lo reintegrado en un ciclo, con lo que se usó y lo que queda (ver `saldoPromocion`). */
export interface LoteSaldoPromo extends ReintegroPromo {
  /** Ciclo (mes en que empieza). */
  mes: number
  anio: number
  desde: string
  monto: number
  usado: number
  restante: number
  estado: 'disponible' | 'usado' | 'vencido'
}

/** Saldo a favor de una promo al día de hoy. Se calcula, no se persiste. */
export interface SaldoPromo {
  disponible: number
  reintegrado: number
  usado: number
  vencido: number
  sin_respaldo: number
  proximo_vencimiento: { vence_el: string; monto: number } | null
  lotes: LoteSaldoPromo[]
}

export interface PromocionSaldoUso {
  id: number
  promocion_id: number
  fecha: string
  monto: number
  notas: string | null
}

export interface PromocionConProgreso extends Promocion {
  /** Ciclo que se está mirando (mes en que empieza + fechas). */
  ciclo: { mes: number; anio: number; desde: string; hasta: string }
  /** Vigente en el ciclo consultado (`activa` es el interruptor manual, aparte). */
  vigente: boolean
  /** Vencimiento del reintegro de este ciclo; `null` = nada cargado. */
  reintegro: ReintegroPromo | null
  usos: PromocionUso[]
  progreso: ProgresoPromocion
  saldo: SaldoPromo
  saldo_usos: PromocionSaldoUso[]
}

export interface PromocionesResponse {
  mes: number
  anio: number
  hoy: string
  promociones: PromocionConProgreso[]
  totales: {
    tope_total: number
    reintegrado: number
    disponible: number
    completas: number
    saldo: number
  }
}

/** Plataforma donde se puede comprar una divisa: cotización de venta + comisión, para comparar. */
export interface PlataformaDivisa {
  id: number
  nombre: string
  moneda_id: number
  /** ARS por unidad a la que la plataforma vende la divisa. */
  cotizacion: number
  comision_tipo: 'PORCENTAJE' | 'FIJA'
  /** Porcentaje (0-100) o monto fijo, según `comision_tipo`. */
  comision: number
  comision_moneda: 'ARS' | 'DIVISA'
  nota: string | null
  activa: boolean
  /** ISO de la última edición: qué tan vieja es la cotización. */
  updated_at: string
}

// ── Lista de compras ──────────────────────────────────────────────────────────
export type {
  ItemResponse as ListaCompraItem,
  CompraResponse as ListaCompraCompra,
  Referencia as ListaCompraReferencia,
  TotalesLista as ListaCompraTotales,
} from './lista-compras-compute'

export interface ArticuloCatalogo {
  id: number
  nombre: string
  unidad_id: number
  unidad: string
  rubro_id: number | null
  rubro: string | null
  ultimo_precio: number | null
  /** Cantidad de la línea más reciente (para precargar el alta). */
  ultima_cantidad: number | null
  /** Ver/cargar las cantidades en kg/l (artículos en g/ml). */
  mostrar_en_multiplo: boolean
}
