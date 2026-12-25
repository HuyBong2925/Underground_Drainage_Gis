'use client'

import { useState, useCallback } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonGroup from '@mui/material/ButtonGroup'
import TextField from '@mui/material/TextField'
import Stack from '@mui/material/Stack'
import type { DatePreset } from '@/lib/types/reports'

interface DateRange {
  from_date: string
  to_date: string
}

interface DateRangeFilterProps {
  value: DateRange
  onChange: (range: DateRange) => void
  presets?: DatePreset[]
  size?: 'small' | 'medium'
  activePreset?: DatePreset | null
  onActivePresetChange?: (preset: DatePreset | null) => void
  hideInputs?: boolean
}

function getPresetRange(preset: DatePreset): DateRange {
  const today = new Date()
  const fmt = (d: Date) => d.toISOString().slice(0, 10)

  switch (preset) {
    case 'week': {
      const d = new Date(today)
      d.setDate(today.getDate() - today.getDay() + 1)
      return { from_date: fmt(d), to_date: fmt(today) }
    }
    case 'month': {
      const d = new Date(today.getFullYear(), today.getMonth(), 1)
      return { from_date: fmt(d), to_date: fmt(today) }
    }
    case 'quarter': {
      const q = Math.floor(today.getMonth() / 3)
      const d = new Date(today.getFullYear(), q * 3, 1)
      return { from_date: fmt(d), to_date: fmt(today) }
    }
    case 'year': {
      const d = new Date(today.getFullYear(), 0, 1)
      return { from_date: fmt(d), to_date: fmt(today) }
    }
    default:
      return { from_date: fmt(today), to_date: fmt(today) }
  }
}

const PRESET_LABELS: Record<DatePreset, string> = {
  week: 'Tuần này',
  month: 'Tháng này',
  quarter: 'Quý này',
  year: 'Năm này',
  custom: 'Tuỳ chọn',
}

const DEFAULT_PRESETS: DatePreset[] = ['week', 'month', 'quarter', 'year', 'custom']

export default function DateRangeFilter({
  value,
  onChange,
  presets = DEFAULT_PRESETS,
  size = 'small',
  activePreset,
  onActivePresetChange,
  hideInputs = false,
}: DateRangeFilterProps) {
  const [localActive, setLocalActive] = useState<DatePreset | null>(null)
  const [localShowCustom, setLocalShowCustom] = useState(false)

  const active = activePreset !== undefined ? activePreset : localActive
  const setActive = onActivePresetChange !== undefined ? onActivePresetChange : setLocalActive

  const showCustom = activePreset !== undefined ? (activePreset === 'custom') : localShowCustom

  const handlePreset = useCallback(
    (preset: DatePreset) => {
      setActive(preset)
      if (preset === 'custom') {
        if (onActivePresetChange === undefined) {
          setLocalShowCustom(true)
        }
      } else {
        if (onActivePresetChange === undefined) {
          setLocalShowCustom(false)
        }
        onChange(getPresetRange(preset))
      }
    },
    [onChange, setActive, onActivePresetChange],
  )

  const handleCustomChange = useCallback(
    (field: 'from_date' | 'to_date', val: string) => {
      onChange({ ...value, [field]: val })
    },
    [value, onChange],
  )

  return (
    <Stack direction="row" flexWrap="wrap" gap={1} alignItems="center">
      <ButtonGroup size={size} variant="outlined">
        {presets.map(p => (
          <Button
            key={p}
            onClick={() => handlePreset(p)}
            variant={active === p ? 'contained' : 'outlined'}
            sx={{ 
              fontSize: 11,
              px: 1.5,
              py: 0.25,
              height: 28,
              textTransform: 'none',
              whiteSpace: 'nowrap'
            }}
          >
            {PRESET_LABELS[p]}
          </Button>
        ))}
      </ButtonGroup>

      {!hideInputs && (showCustom || active === null) && (
        <Stack direction="row" gap={1} alignItems="center">
          <TextField
            size={size}
            type="date"
            label="Từ ngày"
            value={value.from_date}
            onChange={e => handleCustomChange('from_date', e.target.value)}
            InputLabelProps={{ shrink: true }}
            sx={{ width: 155 }}
          />
          <Box sx={{ color: 'text.secondary', fontSize: 14 }}>–</Box>
          <TextField
            size={size}
            type="date"
            label="Đến ngày"
            value={value.to_date}
            onChange={e => handleCustomChange('to_date', e.target.value)}
            InputLabelProps={{ shrink: true }}
            sx={{ width: 155 }}
          />
        </Stack>
      )}
    </Stack>
  )
}
