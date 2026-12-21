import { API_URL } from '@/constants/api'
import type { APIResponseType, PaginationType } from '@/types/api'
import type { PublicDashboard, PublicDashboardSummary } from './types'
import { authFetch } from '../authFetch'

async function readPublic<T>(path: string, signedIn = false) {
  const request = signedIn ? authFetch : fetch
  const response = await request(`${API_URL}/dashboard-layouts/public${path}`, {
    cache: 'no-store',
    credentials: 'omit',
  })
  if (response.status === 404) throw new Error('This dashboard is private or no longer available.')
  if (!response.ok) throw new Error('Could not load community dashboards.')
  const result = (await response.json()) as APIResponseType<T>
  if (!result.success) throw new Error(result.error?.message ?? 'Could not load community dashboards.')
  return result.data
}

export const getPublicDashboards = (page: number, limit: number) =>
  readPublic<{ layouts: PublicDashboardSummary[]; pagination: PaginationType }>(`?page=${page}&limit=${limit}`)

export const getPublicDashboard = (slug: string, signedIn: boolean) =>
  readPublic<PublicDashboard>(`/${encodeURIComponent(slug)}`, signedIn)
