'use client'

import React, { useRef, useEffect, useState, useCallback } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import CircularProgress from '@mui/material/CircularProgress'
import TreeCardItem from './TreeCardItem'

const PAGE_SIZE = 20

interface TreeCardListProps {
  trees: any[]
  selectedTreeId?: string | null
  onSelectTree?: (tree: any) => void
  onEditTree?: (treeId: string) => void
  onInfoTree?: (tree: any) => void
  isLoading?: boolean
  filterOptions?: {
    projects: any[]
    roads: any[]
    regions: any[]
    directories: any[]
  }
}

export default function TreeCardList({
  trees,
  selectedTreeId,
  onSelectTree,
  onEditTree,
  onInfoTree,
  isLoading = false,
  filterOptions,
}: TreeCardListProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const sentinelRef = useRef<HTMLDivElement>(null)

  // Reset khi danh sách cây thay đổi (filter mới)
  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [trees])

  // IntersectionObserver: khi sentinel xuất hiện → load thêm PAGE_SIZE
  const loadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, trees.length))
  }, [trees.length])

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
  // Helper to get name by ID
  const getName = (list: any[] | undefined, id: string | undefined) => {
    if (!list || !id) return undefined
    const item = list.find((item) => item.id === id)
    return item?.name
  }

  const visibleTrees = trees.slice(0, visibleCount)
  const hasMore = visibleCount < trees.length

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

  if (trees.length === 0) {
    return (
      <Box sx={{ py: 4, textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary" fontStyle="italic">
          Không có đèn nào phù hợp với bộ lọc.
        </Typography>
      </Box>
    )
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 1.5,
        overflowY: 'auto',
        flex: 1,
        // Custom scrollbar
        '&::-webkit-scrollbar': { width: '6px' },
        '&::-webkit-scrollbar-track': { background: '#f1f1f1', borderRadius: '4px' },
        '&::-webkit-scrollbar-thumb': { background: '#c1c1c1', borderRadius: '4px' },
        '&::-webkit-scrollbar-thumb:hover': { background: '#a8a8a8' },
      }}
    >
      {/* Total count */}
      <Typography variant="caption" color="text.secondary" sx={{ px: 0.5 }}>
        {visibleCount < trees.length
          ? `${visibleCount} / ${trees.length} đèn`
          : `${trees.length} đèn`}
      </Typography>

      {/* Card list — chỉ render các item đã visible */}
      {visibleTrees.map((tree) => (
        <TreeCardItem
          key={tree.id}
          tree={tree}
          isSelected={selectedTreeId === tree.id}
          onSelect={onSelectTree}
          onInfo={onInfoTree}
          onEdit={onEditTree}
          projectName={getName(filterOptions?.projects, tree.projectId)}
          roadName={getName(filterOptions?.roads, tree.roadId)}
          regionName={getName(filterOptions?.regions, tree.area_code)}
          directoryName={getName(filterOptions?.directories, tree.idDirectory)}
        />
      ))}

      {/* Sentinel: khi scroll tới đây sẽ tự load thêm */}
      <div ref={sentinelRef} style={{ height: 1 }} />

      {/* Loading indicator khi còn data */}
      {hasMore && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 1 }}>
          <CircularProgress size={20} thickness={4} />
        </Box>
      )}
    </Box>
  )
}
