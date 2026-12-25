'use client'

import React from 'react'
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import EditIcon from '@mui/icons-material/Edit'
import LocationOnIcon from '@mui/icons-material/LocationOn'
import IconButton from '@mui/material/IconButton'

interface TreeCardItemProps {
  tree: {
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
  onSelect?: (tree: any) => void
  onEdit?: (treeId: string) => void
  onInfo?: (tree: any) => void
  projectName?: string
  roadName?: string
  regionName?: string
  directoryName?: string
}

export default function TreeCardItem({
  tree,
  isSelected = false,
  onSelect,
  onEdit,
  onInfo,
  projectName,
  roadName,
  regionName,
  directoryName,
}: TreeCardItemProps) {
  const displayName = tree.nameObject || tree.properties?.nameObject || `Tree ${tree.id.slice(0, 8)}...`
  const shortId = tree.id.length > 12 ? `${tree.id.slice(0, 12)}...` : tree.id
  const isPolygon = Array.isArray(tree.geometry?.coordinates[0]);

  const handleCardClick = () => {
    onSelect?.(tree)
  }

  const handleEditClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    onEdit?.(tree.id)
  }

  const handleInfoClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    onInfo?.(tree)
  }

  return (
    <Card
      onClick={handleCardClick}
      sx={{
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        border: isSelected ? '2px solid #1a73e8' : '1px solid #e0e0e0',
        backgroundColor: isSelected ? '#e8f0fe' : 'white',
        '&:hover': {
          boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
          borderColor: isSelected ? '#1a73e8' : '#bdbdbd',
        },
      }}
    >
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
        {/* Header: Name + Edit Button */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
          <Typography
            variant="subtitle1"
            fontWeight={600}
            sx={{
              color: isSelected ? '#1a73e8' : 'text.primary',
              flex: 1,
              mr: 1,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {displayName}
          </Typography>
          {/* <Button
            size="small"
            variant={isSelected ? 'contained' : 'outlined'}
            color="primary"
            onClick={handleEditClick}
            startIcon={<EditIcon sx={{ fontSize: 16 }} />}
            sx={{
              minWidth: 'auto',
              px: 1.5,
              py: 0.5,
              fontSize: '0.75rem',
              textTransform: 'none',
            }}
          >
          </Button> */}
          <IconButton size='small' color='info' onClick={handleInfoClick}><i className='ri-eye-line' /></IconButton>
          <IconButton size='small' color='primary' onClick={handleEditClick}><i className='ri-pencil-line' /></IconButton>
        </Box>

        {/* ID */}
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
          ID: {shortId}
        </Typography>

        {/* Context Tags */}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mb: 1 }}>
          {(projectName || tree.projectId) && (
            <Chip
              label={projectName || tree.projectId}
              size="small"
              sx={{ fontSize: '0.7rem', height: 20 }}
              color="primary"
              variant="outlined"
            />
          )}
          {(roadName || tree.roadId) && (
            <Chip
              label={roadName || tree.roadId}
              size="small"
              sx={{ fontSize: '0.7rem', height: 20 }}
              color="secondary"
              variant="outlined"
            />
          )}
          {(regionName || tree.area_code) && (
            <Chip
              label={regionName || tree.area_code}
              size="small"
              sx={{ fontSize: '0.7rem', height: 20 }}
              color="info"
              variant="outlined"
            />
          )}
          {(directoryName || tree.idDirectory) && (
            <Chip
              label={directoryName || tree.idDirectory}
              size="small"
              sx={{ fontSize: '0.7rem', height: 20 }}
              color="success"
              variant="outlined"
            />
          )}
        </Box>

        {/* Location & 3D Status */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {tree.geometry?.coordinates && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <LocationOnIcon sx={{ fontSize: 14, color: 'text.secondary' }} />
              <Typography variant="caption" color="text.secondary">
                {isPolygon ? 'Đa giác' : `${tree.geometry.coordinates[0].toFixed(4)}, ${tree.geometry.coordinates[1].toFixed(4)}`}
              </Typography>
            </Box>
          )}
          {tree.has3DModel && (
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
