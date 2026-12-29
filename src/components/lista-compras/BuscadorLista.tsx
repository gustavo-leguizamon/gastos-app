'use client'

import { memo, startTransition, useState } from 'react'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import ClearIcon from '@mui/icons-material/Clear'
import SearchIcon from '@mui/icons-material/Search'
import TextField from '@/components/shared/AppTextField'

/**
 * Buscador de la lista. El texto vive acá y no en la página: así cada tecla re-renderiza sólo este
 * campo, y el filtrado de las filas (`onBuscar`) va en una transición que no bloquea lo que se tipea.
 */
function BuscadorLista({ onBuscar, compacta }: { onBuscar: (texto: string) => void; compacta: boolean }) {
  const [texto, setTexto] = useState('')
  const cambiar = (v: string) => {
    setTexto(v)
    startTransition(() => onBuscar(v))
  }
  return (
    <TextField
      type="search"
      size={compacta ? 'medium' : 'small'}
      fullWidth
      placeholder="Buscar artículo o rubro"
      value={texto}
      onChange={(e) => cambiar(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Escape') cambiar('') }}
      inputProps={{ 'aria-label': 'Buscar artículo o rubro', autoComplete: 'off' }}
      InputProps={{
        startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
        endAdornment: texto.trim() !== '' ? (
          <InputAdornment position="end">
            <IconButton size="small" onClick={() => cambiar('')} aria-label="Limpiar búsqueda"><ClearIcon fontSize="small" /></IconButton>
          </InputAdornment>
        ) : undefined,
      }}
      sx={{ mb: 1 }}
    />
  )
}

export default memo(BuscadorLista)
