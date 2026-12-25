'use client'

import { useEffect, useMemo } from 'react'
import ButtonGroup from '@mui/material/ButtonGroup'
import Button from '@mui/material/Button'
import type { InfrastructureType } from '@/lib/types/drainage-reports'
import { useUser } from '@/lib/store/UserContext'

export type InfraTypeValue = InfrastructureType | undefined

interface InfraTypeToggleProps {
  value: InfraTypeValue
  onChange: (value: InfraTypeValue) => void
  size?: 'small' | 'medium'
}

const OPTIONS: Array<{ value: InfraTypeValue; label: string; icon: string; perm?: string }> = [
  { value: undefined, label: 'Tất cả', icon: 'ri-stack-line' },
  { value: 'DRAINAGE', label: 'Thoát nước', icon: 'ri-water-flash-fill', perm: 'drainage:view' },
  { value: 'WATER_SUPPLY', label: 'Cấp nước', icon: 'ri-drop-fill', perm: 'water_supply:view' },
  { value: 'ELECTRIC_CABLE', label: 'Cáp điện', icon: 'ri-flashlight-fill', perm: 'electric_cable:view' },
  { value: 'TELECOM_CABLE', label: 'Viễn thông', icon: 'ri-wifi-line', perm: 'telecom_cable:view' },
]

export default function InfraTypeToggle({ value, onChange, size = 'small' }: InfraTypeToggleProps): React.JSX.Element {
  const { hasPerm } = useUser()

  // Chỉ hiện các loại hạ tầng người dùng có quyền xem. Có từ 2 loại trở lên
  // thì thêm nút "Tất cả" (chỉ gộp trong phạm vi các loại được xem, không
  // hiện các loại họ không có quyền); chỉ 1 loại thì bỏ luôn nút "Tất cả".
  const visibleOptions = useMemo(() => {
    const allowedTypes = OPTIONS.filter(opt => opt.perm && hasPerm(opt.perm))
    if (allowedTypes.length <= 1) return allowedTypes
    const allOption = OPTIONS.find(opt => opt.value === undefined)!
    return [allOption, ...allowedTypes]
  }, [hasPerm])

  useEffect(() => {
    if (visibleOptions.length === 1 && value !== visibleOptions[0].value) {
      onChange(visibleOptions[0].value)
    }
  }, [visibleOptions, value, onChange])

  return (
    <ButtonGroup size={size} variant="outlined">
      {visibleOptions.map(opt => (
        <Button
          key={opt.label}
          onClick={() => onChange(opt.value)}
          variant={value === opt.value ? 'contained' : 'outlined'}
          startIcon={<i className={opt.icon} style={{ fontSize: '0.8rem' }} />}
          sx={{
            fontSize: 11,
            textTransform: 'none',
            fontWeight: 600,
            px: 1.25,
            py: 0.25,
            height: 28,
            whiteSpace: 'nowrap'
          }}
        >
          {opt.label}
        </Button>
      ))}
    </ButtonGroup>
  )
}
