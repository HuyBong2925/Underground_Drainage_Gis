'use client'

import React, { useRef, useEffect, useState, useCallback } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import CircularProgress from '@mui/material/CircularProgress'
import AssetCardItem from './AssetCardItem'

const PAGE_SIZE = 20

interface AssetCardListProps {
  assets: any[]
  selectedAssetId?: string | null
  onSelectAsset?: (asset: any) => void
  onEditAsset?: (assetId: string) => void
  onInfoAsset?: (asset: any) => void
  isLoading?: boolean
  filterOptions?: {
    projects: any[]
    roads: any[]
    regions: any[]
    directories: any[]
  }
}

export default function AssetCardList({
  assets,
  selectedAssetId,
  onSelectAsset,
  onEditAsset,
  onInfoAsset,
  isLoading = false,
  filterOptions,
}: AssetCardListProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const sentinelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [assets])

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, assets.length))
  }, [assets.length])

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMore()
      },
      { threshold: 0.1 }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [loadMore])

  const getName = (list: any[] | undefined, id: string | undefined) => {
    if (!list || !id) return undefined
    const item = list.find((item) => item.id === id)
    return item?.name
  }

  const visibleAssets = assets.slice(0, visibleCount)
  const hasMore = visibleCount < assets.length

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', py: 4 }}>
        <CircularProgress size={30} />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Đang tải dữ liệu...
        </Typography>
      </Box>
    )
  }

  if (assets.length === 0) {
    return (
      <Box sx={{ py: 4, textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary" fontStyle="italic">
          Không có tài sản nào phù hợp với bộ lọc.
        </Typography>
      </Box>
    )
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
        overflowY: 'auto',
        flex: 1,
        '&::-webkit-scrollbar': { width: '6px' },
        '&::-webkit-scrollbar-track': { background: '#f1f1f1', borderRadius: '4px' },
        '&::-webkit-scrollbar-thumb': { background: '#c1c1c1', borderRadius: '4px' },
        '&::-webkit-scrollbar-thumb:hover': { background: '#a8a8a8' },
      }}
    >
      <Typography variant="caption" color="text.secondary" sx={{ px: 0.5 }}>
        {visibleCount < assets.length
          ? `${visibleCount} / ${assets.length} tài sản`
          : `${assets.length} tài sản`}
      </Typography>

      {visibleAssets.map((asset) => (
        <AssetCardItem
          key={asset.id}
          asset={asset}
          isSelected={selectedAssetId === asset.id}
          onSelect={onSelectAsset}
          onInfo={onInfoAsset}
          onEdit={onEditAsset}
          projectName={getName(filterOptions?.projects, asset.projectId)}
          roadName={getName(filterOptions?.roads, asset.roadId)}
          regionName={getName(filterOptions?.regions, asset.area_code)}
          directoryName={getName(filterOptions?.directories, asset.idDirectory)}
        />
      ))}

      <div ref={sentinelRef} style={{ height: 1 }} />

      {hasMore && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 1 }}>
          <CircularProgress size={20} thickness={4} />
        </Box>
      )}
    </Box>
  )
}
