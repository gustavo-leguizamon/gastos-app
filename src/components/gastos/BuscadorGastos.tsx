'use client'

import { memo, startTransition, useState } from 'react'
import InputAdornment from '@mui/material/InputAdornment'
import SearchIcon from '@mui/icons-material/Search'
import TextField from '@/components/shared/AppTextField'

/**
 * Búsqueda libre de la grilla. El texto vive acá: cada tecla re-renderiza sólo este campo y el filtrado
 * de la grilla (`onBuscar`) va en una transición, que no bloquea lo que se tipea.
 */
function BuscadorGastos({ inicial, onBuscar }: { inicial: string; onBuscar: (texto: string) => void }) {
  const [texto, setTexto] = useState(inicial)
  return (
    <TextField
      size="small"
      placeholder="Buscar..."
      value={texto}
      onChange={(e) => {
        const v = e.target.value
        setTexto(v)
        startTransition(() => onBuscar(v))
      }}
      sx={{ flexGrow: 1, minWidth: { xs: '100%', sm: 180 } }}
      InputProps={{
        startAdornment: (
          <InputAdornment position="start">
            <SearchIcon sx={{ fontSize: 16 }} />
          </InputAdornment>
        ),
      }}
    />
  )
}

export default memo(BuscadorGastos)
