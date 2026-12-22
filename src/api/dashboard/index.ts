import { API_URL } from '@/constants/api'
import type { APIResponseType } from '@/types/api'
import { serializeDashboard } from './serialize'
import { authFetch } from '../authFetch'
import { checkAuthentication } from '../siwe/checkAuthentication'
import {
  DashboardRevisionConflict,
  type DashboardLayoutResponse,
  type DashboardPayload,
  type DashboardPatch,
} from './types'

const endpoint = `${API_URL}/dashboard-layouts`
const sessionCookie = () =>
  document.cookie
    .split(';')
    .find((cookie) => cookie.trim().startsWith('token='))
    ?.trim()

// Wallet changes and SIWE sign-out can race a delayed save. Bind requests to
// the authenticated session that loaded these layouts, including on teardown.
export async function openDashboardSession(owner: string) {
  const token = sessionCookie()
  const profile = await checkAuthentication()
  if (!token || !profile.success || profile.data.address.toLowerCase() !== owner.toLowerCase()) {
    throw new Error('Sign in with the connected wallet to open its dashboards.')
  }

  async function request<T>(method: string, id?: number | string, payload?: DashboardPatch): Promise<T> {
    if (sessionCookie() !== token) throw new Error('Your session changed. Sign in again to continue.')
    const body = payload && serializeDashboard(payload)
    const response = await authFetch(id === undefined ? endpoint : `${endpoint}/${id}`, {
      method,
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body,
      keepalive: method === 'PUT' && !!body && new Blob([body]).size < 64000,
    })
    const result = (await response.json()) as APIResponseType<T>
    if (response.status === 409 && result.error?.code === 'REVISION_CONFLICT') throw new DashboardRevisionConflict()
    if (!response.ok || !result.success || !result.data) {
      throw new Error(result.error?.message || 'Dashboard request failed. Please try again.')
    }
    return result.data
  }

  return {
    list: async () => (await request<{ layouts: DashboardLayoutResponse[] }>('GET')).layouts,
    create: (payload: DashboardPayload) => request<DashboardLayoutResponse>('POST', undefined, payload),
    update: (id: number, patch: DashboardPatch & { expectedRevision: number }) => {
      if (!Number.isSafeInteger(patch.expectedRevision) || patch.expectedRevision < 1)
        throw new Error('Dashboard version unavailable. Reload before saving.')
      return request<DashboardLayoutResponse>('PUT', id, patch)
    },
    fork: (slug: string) => request<DashboardLayoutResponse>('POST', `public/${encodeURIComponent(slug)}/fork`),
    remove: (id: number) => request<{ message: string }>('DELETE', id),
  }
}

export type DashboardSession = Awaited<ReturnType<typeof openDashboardSession>>
