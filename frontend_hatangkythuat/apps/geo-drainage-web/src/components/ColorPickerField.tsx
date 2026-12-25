'use client'

import React, { useState, useEffect } from 'react'
import Box from '@mui/material/Box'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import InputAdornment from '@mui/material/InputAdornment'

interface ColorPickerFieldProps {
  label: string
  value: string
  onChange: (color: string) => void
  disabled?: boolean
  size?: 'small' | 'medium'
}

const isValidHex = (v: string) => /^#[0-9A-Fa-f]{6}$/.test(v)

export default function ColorPickerField({ label, value, onChange, disabled, size = 'medium' }: ColorPickerFieldProps) {
  const [text, setText] = useState(value || '')

  useEffect(() => {
    setText(value || '')
  }, [value])

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value
    setText(v)
    if (isValidHex(v)) onChange(v)
  }

  const handleNativeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value
    setText(v)
    onChange(v)
  }

  const displayColor = isValidHex(text) ? text : (isValidHex(value) ? value : '#cccccc')

  return (
    <TextField
      fullWidth
      size={size}
      label={label}
      value={text}
      onChange={handleTextChange}
      disabled={disabled}
      placeholder='#RRGGBB'
      inputProps={{ maxLength: 7, style: { fontFamily: 'monospace' } }}
      InputProps={{
        startAdornment: (
          <InputAdornment position='start'>
            <Box
              component='label'
              sx={{
                width: 24,
                height: 24,
                borderRadius: '4px',
                bgcolor: displayColor,
                border: '2px solid',
                borderColor: 'divider',
                cursor: disabled ? 'default' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              <Box
                component='input'
                type='color'
                value={isValidHex(value) ? value : '#cccccc'}
                onChange={handleNativeChange}
                disabled={disabled}
                sx={{
                  opacity: 0,
                  width: '100%',
                  height: '100%',
                  cursor: disabled ? 'default' : 'pointer',
                  padding: 0,
                  border: 'none',
                }}
              />
            </Box>
          </InputAdornment>
        ),
        endAdornment: isValidHex(text) ? (
          <InputAdornment position='end'>
            <Typography variant='caption' color='text.secondary' sx={{ fontFamily: 'monospace' }}>{text.toUpperCase()}</Typography>
          </InputAdornment>
        ) : undefined,
      }}
    />
  )
}

