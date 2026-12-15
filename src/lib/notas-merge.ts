/**
 * Notas que quedan en el gasto destino cuando se copia un gasto sobre uno que ya existe en ese
 * mes (merge de `copiarGasto`). Se agregan sin pisar lo que el destino ya tenía:
 * - origen sin notas → el destino queda igual (`null` = no hay nada que actualizar);
 * - destino sin notas → las del origen;
 * - el destino ya contiene las del origen (copiar dos veces, o venía de una copia) → igual;
 * - si no → las del destino + salto de línea + las del origen.
 * Devuelve `null` cuando no hay que tocar el destino, para no hacer un update inútil.
 */
export function mergeNotas(destino: string | null | undefined, origen: string | null | undefined): string | null {
  const nuevas = origen?.trim()
  if (!nuevas) return null
  const actuales = destino?.trim()
  if (!actuales) return nuevas
  if (actuales.includes(nuevas)) return null
  return `${actuales}\n${nuevas}`
}
