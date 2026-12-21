'use client'

import { configureStore, createSelector, type UnknownAction } from '@reduxjs/toolkit'
import { useMemo, type ReactNode } from 'react'
import { Provider } from 'react-redux'
import type { PublicDashboard } from '@/api/dashboard/types'
import type { AppStore, RootState } from '@/state'
import { useAppStore } from '@/state/hooks'
import dashboardReducer, { hydrateFromServer } from '@/state/reducers/dashboard'
import type { DashboardState } from '@/state/reducers/dashboard/types'

// Widget controls can change the visitor’s preview. They never dispatch into
// a personal dashboard, mount its autosave listener or persist to storage.
export function createPublicDashboardStore(app: AppStore, data: PublicDashboard) {
  const { name, layouts, components, nextId, colOverride } = data
  const local = configureStore({
    reducer: dashboardReducer,
    devTools: false,
    preloadedState: dashboardReducer(
      undefined,
      hydrateFromServer({
        name,
        layouts,
        components,
        nextId,
        colOverride,
        layoutId: null,
        isDefault: false,
      })
    ),
  })
  const selectState = createSelector(
    [(state: RootState) => state, (_: RootState, dashboard: DashboardState) => dashboard],
    (state, dashboard) => ({ ...state, dashboard })
  )
  return {
    ...app,
    getState: () => selectState(app.getState(), local.getState()),
    subscribe: (listener: () => void) => {
      const unsubscribeApp = app.subscribe(listener)
      const unsubscribeLocal = local.subscribe(listener)
      return () => {
        unsubscribeApp()
        unsubscribeLocal()
      }
    },
    dispatch: <T extends UnknownAction>(action: T) =>
      action.type?.startsWith('dashboard/') ? local.dispatch(action) : app.dispatch(action),
  }
}

export const PublicDashboardProvider = ({ data, children }: { data: PublicDashboard; children: ReactNode }) => {
  const app = useAppStore()
  const store = useMemo(() => createPublicDashboardStore(app, data), [app, data])
  return <Provider store={store}>{children}</Provider>
}
