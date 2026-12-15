import { describe, it, expect } from 'vitest'
import { mergeNotas } from './notas-merge'

describe('mergeNotas', () => {
  it('origen sin notas: no toca el destino', () => {
    expect(mergeNotas('algo', null)).toBeNull()
    expect(mergeNotas('algo', '   ')).toBeNull()
    expect(mergeNotas(null, undefined)).toBeNull()
  })

  it('destino sin notas: toma las del origen (trimeadas)', () => {
    expect(mergeNotas(null, ' pagar por home banking ')).toBe('pagar por home banking')
    expect(mergeNotas('  ', 'x')).toBe('x')
  })

  it('agrega al final sin pisar lo que había', () => {
    expect(mergeNotas('nota del destino', 'nota del origen')).toBe('nota del destino\nnota del origen')
  })

  it('no duplica si el destino ya las contiene (copiar dos veces)', () => {
    expect(mergeNotas('nota del destino\nnota del origen', 'nota del origen')).toBeNull()
    expect(mergeNotas('igual', ' igual ')).toBeNull()
  })
})
