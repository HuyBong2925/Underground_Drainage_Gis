'use client'

/**
 * useFrappeAuth — re-export từ UserContext để tương thích ngược.
 * Prefer using useUser() directly from '@/lib/store/UserContext'.
 */
export type { FrappePermission, FrappeUser } from '@/lib/store/UserContext'
export { useUser as useFrappeAuth } from '@/lib/store/UserContext'
