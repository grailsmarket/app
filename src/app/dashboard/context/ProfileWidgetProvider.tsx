'use client'

import { useMemo, type ReactNode } from 'react'
import { Provider } from 'react-redux'
import { configureStore, createReducer, createSelector, type UnknownAction } from '@reduxjs/toolkit'
import type { AppStore } from '@/state'
import { useAppStore } from '@/state/hooks'
import { changeTab } from '@/state/reducers/portfolio/profile'
import { PROFILE_TABS } from '@/constants/domains/portfolio/tabs'
import profileFilters, { openProfileFilters, setBrokerScrollTop } from '@/state/reducers/filters/profileFilters'
import { profileDomainsFiltersSlice } from '@/state/reducers/filters/profileDomainsFilters'
import { profileListingsFiltersSlice } from '@/state/reducers/filters/profileListingsFilter'
import { profileActivityFiltersSlice } from '@/state/reducers/filters/profileActivityFilters'
import { profileExpiredFiltersSlice } from '@/state/reducers/filters/profileExpiredFilters'
import { profileGraceFiltersSlice } from '@/state/reducers/filters/profileGraceFilters'
import { watchlistFiltersSlice } from '@/state/reducers/filters/watchlistFilters'
import { myOffersFiltersSlice } from '@/state/reducers/filters/myOffersFilters'
import { receivedOffersFiltersSlice } from '@/state/reducers/filters/receivedOffersFilters'
import { BulkSelectSlice } from '@/state/reducers/modals/bulkSelectModal'
import filterPanel, { setFilterPanelOpen, toggleFilterPanel } from '@/state/reducers/filterPanel'
import view, { setViewType } from '@/state/reducers/view'

// Profile pages normally have one active tab and one active address for filters.
// Embedded profiles need their own navigation, while sharing the signed-in user,
// watchlist, and actions that open the application's modals.
const localSlices = new Set<string>([
  profileDomainsFiltersSlice.name,
  profileListingsFiltersSlice.name,
  profileActivityFiltersSlice.name,
  profileExpiredFiltersSlice.name,
  profileGraceFiltersSlice.name,
  watchlistFiltersSlice.name,
  myOffersFiltersSlice.name,
  receivedOffersFiltersSlice.name,
  BulkSelectSlice.name,
])

export const createProfileWidgetStore = (app: AppStore) => {
  const local = configureStore({
    devTools: false,
    reducer: {
      selectedTab: createReducer<(typeof PROFILE_TABS)[number]>(PROFILE_TABS[0], (builder) =>
        builder.addCase(changeTab, (_, action) => action.payload)
      ),
      profileFilters,
      view,
      filterPanel,
      bulkSelect: BulkSelectSlice.reducer,
    },
  })
  local.dispatch(setViewType(app.getState().view.viewType))

  const selectState = createSelector(
    [
      (state: ReturnType<AppStore['getState']>) => state,
      (_: unknown, controls: ReturnType<typeof local.getState>) => controls,
    ],
    (state, controls) => ({
      ...state,
      profile: { ...state.profile, profile: { ...state.profile.profile, selectedTab: controls.selectedTab } },
      filters: { ...state.filters, profileFilters: controls.profileFilters },
      modals: { ...state.modals, bulkSelectReducer: controls.bulkSelect },
      view: controls.view,
      filterPanel: controls.filterPanel,
    })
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
    dispatch: <T extends UnknownAction>(action: T) => {
      if (
        changeTab.match(action) ||
        openProfileFilters.match(action) ||
        setBrokerScrollTop.match(action) ||
        setViewType.match(action) ||
        setFilterPanelOpen.match(action) ||
        toggleFilterPanel.match(action) ||
        localSlices.has(action.type?.split('/')[0])
      )
        return local.dispatch(action)
      return app.dispatch(action)
    },
  }
}

const ProfileWidgetProvider = ({ children }: { children: ReactNode }) => {
  const app = useAppStore()
  const store = useMemo(() => createProfileWidgetStore(app), [app])
  return <Provider store={store}>{children}</Provider>
}

export default ProfileWidgetProvider
