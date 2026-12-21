import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { openDashboardSession, type DashboardSession } from '@/api/dashboard'
import type { DashboardLayoutResponse, DashboardSettings } from '@/api/dashboard/types'
import { useAppSelector, useAppStore } from '@/state/hooks'
import { hydrateFromServer, resetDashboard } from '@/state/reducers/dashboard'
import { createAutoSave, dashboardContent, readPreference, writePreference, type SaveStatus } from './dashboardAutoSave'

type Editor = {
  api: DashboardSession
  select: (layout?: DashboardLayoutResponse) => void
  save?: ReturnType<typeof createAutoSave>
}

const getError = (error: unknown) =>
  error instanceof Error ? error.message : 'Could not save your dashboard. Please try again.'

export const useDashboardSync = (owner: string) => {
  const store = useAppStore()
  const queryClient = useQueryClient()
  const selectedLayoutId = useAppSelector((state) => state.dashboard.layoutId)
  const [layouts, setLayouts] = useState<DashboardLayoutResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState<SaveStatus>('saved')
  const editor = useRef<Editor | null>(null)
  const locked = useRef(false)

  useEffect(() => {
    let disposed = false
    const activeKey = `dashboard:${owner}:active`
    let unsubscribe: (() => void) | undefined
    setLoading(true)
    setLoadError('')

    async function init() {
      const api = await openDashboardSession(owner)
      if (disposed) return
      const available = (await api.list()).sort((a, b) => a.position - b.position)
      if (disposed) return

      function select(layout?: DashboardLayoutResponse) {
        unsubscribe?.()
        setStatus('saved')
        writePreference(activeKey, layout?.id ?? null)
        if (!layout) {
          store.dispatch(resetDashboard())
          editor.current = { api, select }
          return
        }

        const save = createAutoSave(
          owner,
          layout,
          api,
          (updated) => {
            if (!disposed)
              setLayouts((all) =>
                all.map((item) =>
                  item.id === updated.id
                    ? { ...item, ...dashboardContent(updated), updatedAt: updated.updatedAt }
                    : item
                )
              )
            if (updated.isPublic) void queryClient.invalidateQueries({ queryKey: ['public-dashboards'] })
          },
          (next) => {
            if (!disposed) setStatus(next)
          }
        )
        const { id, name, colOverride, isDefault } = layout
        store.dispatch(
          hydrateFromServer({
            layoutId: id,
            name,
            colOverride,
            isDefault,
            ...(save.recovered ?? dashboardContent(layout)),
          })
        )
        editor.current = { api, select, save }

        // Capture every committed edit synchronously, including a blur immediately
        // followed by a tab click. Opening the sidebar is never a layout edit.
        let previous = store.getState().dashboard
        if (save.recovered) save.enqueue(dashboardContent(previous))
        unsubscribe = store.subscribe(() => {
          const state = store.getState().dashboard
          if (state.layoutId !== id || (state.layouts === previous.layouts && state.components === previous.components))
            return
          previous = state
          save.enqueue(dashboardContent(state))
        })
      }

      const last = readPreference<number | null>(activeKey, null)
      setLayouts(available)
      select(available.find((item) => item.id === last) ?? available.find((item) => item.isDefault) ?? available[0])
      setLoading(false)
    }

    init().catch((err) => {
      if (!disposed) {
        setLoadError(getError(err))
        setLoading(false)
      }
    })

    const flush = () => void editor.current?.save?.flush().catch(() => {})
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      disposed = true
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      unsubscribe?.()
      flush()
      editor.current = null
      store.dispatch(resetDashboard())
    }
  }, [owner, store, attempt, queryClient])

  // Serialize tab operations with autosaves. Failed saves leave the active editor
  // intact so the user can retry without losing the last few seconds of work.
  const run = async (action: (current: Editor) => Promise<void> | void, flushFirst = true) => {
    const current = editor.current
    if (!current || locked.current) return false
    locked.current = true
    setBusy(true)
    setError('')
    try {
      if (flushFirst) await current.save?.flush()
      if (editor.current !== current) return false
      await action(current)
      return true
    } catch (err) {
      setError(getError(err))
      return false
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  const createNewLayout = (name: string) =>
    run(async (current) => {
      const created = await current.api.create({
        name,
        layouts: { lg: [], md: [], sm: [], xs: [] },
        components: {},
        nextId: 1,
        colOverride: null,
        isDefault: false,
      })
      if (editor.current !== current) return
      setLayouts((all) => [...all, created])
      current.select(created)
    })

  const saveLayout = (settings: DashboardSettings) =>
    run(async (current) => {
      if (selectedLayoutId == null) return
      const updated = await current.api.update(selectedLayoutId, settings)
      if (updated.isPublic) void queryClient.invalidateQueries({ queryKey: ['public-dashboards'] })
      if (editor.current !== current) return
      setLayouts((all) =>
        all.map((item) => (item.id === updated.id ? updated : updated.isDefault ? { ...item, isDefault: false } : item))
      )
      current.select(updated)
    })

  const setPublished = (isPublic: boolean) =>
    run(async (current) => {
      if (selectedLayoutId == null) return
      const updated = await current.api.update(selectedLayoutId, { isPublic })
      void queryClient.invalidateQueries({ queryKey: ['public-dashboards'] })
      if (editor.current !== current) return
      setLayouts((all) => all.map((item) => (item.id === updated.id ? updated : item)))
    }, isPublic) // Always allow unpublishing, even with an invalid pending edit.

  const reorder = (id: number, position: number) =>
    run(async (current) => {
      const updated = await current.api.update(id, { position })
      if (editor.current !== current) return
      setLayouts((all) => {
        const next = all.filter((item) => item.id !== id)
        next.splice(updated.position, 0, updated)
        return next.map((item, index) => ({ ...item, position: index }))
      })
    })

  const removeLayout = () =>
    run(async (current) => {
      if (selectedLayoutId == null) return
      await current.api.remove(selectedLayoutId)
      void queryClient.invalidateQueries({ queryKey: ['public-dashboards'] })
      if (editor.current !== current) return
      const remaining = layouts
        .filter((item) => item.id !== selectedLayoutId)
        .map((item, position) => ({ ...item, position }))
      setLayouts(remaining)
      current.select(remaining.find((item) => item.isDefault) ?? remaining[0])
    })

  return {
    layouts,
    selectedLayoutId,
    loading,
    loadError,
    busy,
    error,
    status,
    loadLayout: (layout: DashboardLayoutResponse) => run((current) => current.select(layout)),
    createNewLayout,
    saveLayout,
    removeLayout,
    setPublished,
    reorder,
    retryLoad: () => setAttempt((n) => n + 1),
    retrySave: () => run(() => {}),
    clearError: () => setError(''),
  }
}

export type DashboardSync = ReturnType<typeof useDashboardSync>
