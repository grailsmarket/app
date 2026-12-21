import type { DashboardState, DashboardComponentType } from '@/state/reducers/dashboard/types'

export type DashboardPayload = Omit<DashboardState, 'layoutId' | 'sidebarOpen'>
export type DashboardContent = Pick<DashboardPayload, 'components' | 'layouts' | 'nextId'>
export type DashboardSettings = Omit<DashboardPayload, keyof DashboardContent>

export type DashboardLayoutResponse = DashboardPayload & {
  id: number
  revision: number
  position: number
  isPublic: boolean
  publicSlug: string | null
  publishedAt: string | null
  viewCount: number
  forkCount: number
  createdAt: string
  updatedAt: string
}

export type DashboardPatch = Partial<DashboardPayload> & { position?: number; isPublic?: boolean }

export class DashboardRevisionConflict extends Error {
  constructor() {
    super('This dashboard changed in another session.')
  }
}

export type PublicDashboardSummary = {
  name: string
  updatedAt: string
  widgetCount: number
  widgetTypes: DashboardComponentType[]
  owner: { address: `0x${string}` }
  publicSlug: string
  publishedAt: string
  viewCount: number
  forkCount: number
}

export type PublicDashboard = PublicDashboardSummary & Omit<DashboardPayload, 'isDefault'>
