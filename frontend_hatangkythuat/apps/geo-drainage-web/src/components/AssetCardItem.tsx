'use client'

import React from 'react'
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import LocationOnIcon from '@mui/icons-material/LocationOn'
import IconButton from '@mui/material/IconButton'

interface AssetCardItemProps {
  asset: {
    id: string
    nameObject?: string
    projectId?: string
    roadId?: string
    area_code?: string
    idDirectory?: string
    geometry?: {
      type: string
      coordinates: [number, number]
    }
    has3DModel?: boolean
    properties?: {
      nameObject?: string
    }
  }
  isSelected?: boolean
  onSelect?: (asset: any) => void
  onEdit?: (assetId: string) => void
  onInfo?: (asset: any) => void
  projectName?: string
  roadName?: string
  regionName?: string
  directoryName?: string
}

export default function AssetCardItem({
  asset,
  isSelected = false,
  onSelect,
  onEdit,
  onInfo,
  projectName,
  roadName,
  regionName,
  directoryName,
}: AssetCardItemProps) {
  const displayName = asset.nameObject || asset.properties?.nameObject || `Tài sản ${asset.id.slice(0, 8)}...`
  const shortId = asset.id.length > 12 ? `${asset.id.slice(0, 12)}...` : asset.id
  const isPolygon = Array.isArray(asset.geometry?.coordinates[0]);

  const handleCardClick = () => {
    onSelect?.(asset)
  }

  const handleEditClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    onEdit?.(asset.id)
  }

  const handleInfoClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    onInfo?.(asset)
  }

  return (
    <Card
      onClick={handleCardClick}
      sx={{
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        border: '1px solid',
        borderColor: isSelected ? 'primary.main' : 'divider',
        backgroundColor: isSelected
          ? (theme) => theme.palette.mode === 'dark' ? 'rgba(26, 115, 232, 0.16)' : '#e8f0fe'
          : 'background.paper',
        '&:hover': {
          boxShadow: (theme) => theme.shadows[2],
          borderColor: isSelected ? 'primary.main' : 'text.disabled',
        },
      }}
    >
      <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 0.5 }}>
          <Typography
            variant="subtitle1"
            fontWeight={600}
            sx={{
              color: isSelected ? 'primary.main' : 'text.primary',
              flex: 1,
              mr: 1,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {displayName}
          </Typography>
          <IconButton size='small' color='info' onClick={handleInfoClick}><i className='ri-eye-line' /></IconButton>
          <IconButton size='small' color='primary' onClick={handleEditClick}><i className='ri-pencil-line' /></IconButton>
        </Box>

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
          ID: {shortId}
        </Typography>

        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mb: 0.5 }}>
          {(projectName || asset.projectId) && (
            <Chip
              label={projectName || asset.projectId}
              size="small"
              sx={{ fontSize: '0.7rem', height: 20 }}
              color="primary"
              variant="outlined"
            />
          )}
          {(roadName || asset.roadId) && (
            <Chip
              label={roadName || asset.roadId}
              size="small"
              sx={{ fontSize: '0.7rem', height: 20 }}
              color="secondary"
              variant="outlined"
            />
          )}
          {(regionName || asset.area_code) && (
            <Chip
              label={regionName || asset.area_code}
              size="small"
              sx={{ fontSize: '0.7rem', height: 20 }}
              color="info"
              variant="outlined"
            />
          )}
          {(directoryName || asset.idDirectory) && (
            <Chip
              label={directoryName || asset.idDirectory}
              size="small"
              sx={{ fontSize: '0.7rem', height: 20 }}
              color="success"
              variant="outlined"
            />
          )}
        </Box>

        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {asset.geometry?.coordinates && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <LocationOnIcon sx={{ fontSize: 14, color: 'text.secondary' }} />
              <Typography variant="caption" color="text.secondary">
                {isPolygon ? 'Đa giác' : `${asset.geometry.coordinates[0].toFixed(4)}, ${asset.geometry.coordinates[1].toFixed(4)}`}
              </Typography>
            </Box>
          )}
          {asset.has3DModel && (
            <Chip
              label="3D"
              size="small"
              color="warning"
              sx={{ fontSize: '0.65rem', height: 18, fontWeight: 600 }}
            />
          )}
        </Box>
      </CardContent>
    </Card>
  )
}
