import { hashKey } from '@tanstack/react-query'
import {
  DashboardRevisionConflict,
  type DashboardContent,
  type DashboardLayoutResponse,
  type DashboardPatch,
  type DashboardPayload,
} from '@/api/dashboard/types'
import type { DashboardSession } from '@/api/dashboard'
import type { DashboardState } from '@/state/reducers/dashboard/types'

export const AUTO_SAVE_DEBOUNCE_MS = 3000

export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error' | 'conflict'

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
  type Draft = { revision: number; payload: DashboardPayload }
  const stored = readPreference<Draft | DashboardContent | null>(key, null, true)
  let baseline = layout
  let pending: DashboardContent | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let saving: Promise<void> | undefined
  let updating: Promise<DashboardLayoutResponse> | undefined

  // Recovery never carries publishing flags, the default flag or tab position.
  function privateCopy(content: DashboardContent, settings: DashboardPatch = {}): DashboardPayload {
    return {
      ...dashboardContent(content),
      name: settings.name ?? baseline.name,
      colOverride: 'colOverride' in settings ? (settings.colOverride ?? null) : baseline.colOverride,
      isDefault: false,
    }
  }

  // A pagehide PUT can reach the server after the browser stops listening.
  // Ignore a matching snapshot even when Postgres has reordered JSON keys.
  // Pre-versioning drafts have unknown provenance and require manual recovery.
  let draft = stored && ('payload' in stored ? stored : { revision: 0, payload: privateCopy(stored) })
  if (draft && hashKey([draft.payload]) === hashKey([privateCopy(layout)])) {
    writePreference(key, null, true)
    draft = null
  }
  let conflicted = !!draft && draft.revision !== baseline.revision
  if (conflicted) onStatus('conflict')

  function remember(next: Draft | null) {
    // A previous editor can finish a keepalive request after a remount.
    // Leave drafts written by the new editor alone.
    if (JSON.stringify(readPreference(key, null, true)) === JSON.stringify(draft)) {
      writePreference(key, next, true)
    }
    draft = next
  }

  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(() => void flush().catch(() => {}), AUTO_SAVE_DEBOUNCE_MS)
  }

  function enqueue(content: DashboardContent) {
    if (conflicted) return
    pending = content
    draft = { revision: baseline.revision, payload: privateCopy(content) }
    writePreference(key, draft, true)
    onStatus('pending')
    schedule()
  }

  async function commit(patch: DashboardPatch) {
    if (conflicted) throw new DashboardRevisionConflict()
    try {
      const updated = await api.update(layout.id, { ...patch, expectedRevision: baseline.revision })
      baseline = updated
      if (pending === patch) pending = null
      if (draft) remember(pending ? { ...draft, revision: updated.revision } : null)
      onSaved(updated)
      return updated
    } catch (error) {
      if (error instanceof DashboardRevisionConflict) {
        clearTimeout(timer)
        conflicted = true
        if (patch.name !== undefined) {
          remember({ revision: baseline.revision, payload: privateCopy(pending ?? baseline, patch) })
        }
        onStatus('conflict')
      }
      throw error
    }
  }

  async function savePending() {
    while (pending && !updating) {
      onStatus('saving')
      await commit(pending)
      if (!pending) onStatus('saved')
    }
  }

  function flush(): Promise<void> {
    clearTimeout(timer)
    if (conflicted) return Promise.reject(new DashboardRevisionConflict())
    if (updating) return updating.then(flush)
    if (!saving && pending) {
      saving = savePending()
        .catch((error) => {
          if (!conflicted) onStatus('error')
          throw error
        })
        .finally(() => {
          saving = undefined
        })
    }
    return saving ?? Promise.resolve()
  }

  // Metadata edits share the exact same version as content saves. Unpublishing
  // may bypass invalid pending edits, but must wait for an in-flight write.
  function update(patch: DashboardPatch) {
    clearTimeout(timer)
    updating = (saving ?? Promise.resolve())
      .catch((error) => {
        if (patch.isPublic !== false) throw error
      })
      .then(() => commit(patch))
      .finally(() => {
        updating = undefined
        if (pending && !conflicted) schedule()
      })
    return updating
  }

  return {
    recovered: draft && !conflicted ? dashboardContent(draft.payload) : null,
    getDraft: () => draft?.payload,
    discard: () => {
      clearTimeout(timer)
      pending = null
      writePreference(key, null, true)
      draft = null
    },
    enqueue,
    flush,
    update,
  }
}
