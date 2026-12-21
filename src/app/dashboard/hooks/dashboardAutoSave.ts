import type { DashboardContent, DashboardLayoutResponse } from '@/api/dashboard/types'
import type { DashboardSession } from '@/api/dashboard'
import type { DashboardState } from '@/state/reducers/dashboard/types'

export const AUTO_SAVE_DEBOUNCE_MS = 3000

export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error'

export const dashboardContent = ({
  layouts,
  components,
  nextId,
}: DashboardState | DashboardContent): DashboardContent => ({
  layouts,
  components,
  nextId,
})

// Keep the last active tab local to this wallet.
// Only unsent edits go into sessionStorage, so a reload during the debounce is safe.
export function readPreference<T>(key: string, fallback: T, temporary = false): T {
  try {
    const raw = (temporary ? sessionStorage : localStorage).getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export function writePreference(key: string, value: unknown, temporary = false) {
  try {
    const storage = temporary ? sessionStorage : localStorage
    if (value === null) storage.removeItem(key)
    else storage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage may be disabled. Server saves still work.
  }
}

export function createAutoSave(
  owner: string,
  layout: DashboardLayoutResponse,
  api: Pick<DashboardSession, 'update'>,
  onSaved: (updated: DashboardLayoutResponse) => void,
  onStatus: (status: SaveStatus) => void
) {
  const key = `dashboard:${owner}:pending:${layout.id}`
  const recovered = readPreference<DashboardContent | null>(key, null, true)
  let pending: DashboardContent | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let saving: Promise<void> | undefined

  function enqueue(content: DashboardContent) {
    pending = content
    writePreference(key, content, true)
    onStatus('pending')
    clearTimeout(timer)
    timer = setTimeout(() => void flush().catch(() => {}), AUTO_SAVE_DEBOUNCE_MS)
  }

  async function savePending() {
    // Never let an earlier response win over newer changes made in flight.
    while (pending) {
      const current = pending
      onStatus('saving')
      const updated = await api.update(layout.id, current)
      if (current === pending) {
        pending = null
        if (JSON.stringify(readPreference(key, null, true)) === JSON.stringify(current)) {
          writePreference(key, null, true)
        }
        onSaved(updated)
        onStatus('saved')
      }
    }
  }

  function flush() {
    clearTimeout(timer)
    if (!saving && pending) {
      saving = savePending()
        .catch((error) => {
          onStatus('error')
          throw error
        })
        .finally(() => {
          saving = undefined
        })
    }
    return saving ?? Promise.resolve()
  }

  return { recovered, enqueue, flush }
}
