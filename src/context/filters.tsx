'use client'

import React, { createContext, useContext, ReactNode, useEffect, useRef, useState } from 'react'
import { FilterContextType } from '@/types/filters/name'
import { ProfileTabType } from '@/state/reducers/portfolio/profile'
import { CategoryTabType } from '@/state/reducers/category/category'
import type { FeedTab } from '@/types/filters/feed'
import { useAppDispatch } from '@/state/hooks'
import { usePathname } from 'next/navigation'
import { setFilterPanelOpen } from '@/state/reducers/filterPanel'
import { openProfileFilters } from '@/state/reducers/filters/profileFilters'
import { Address } from 'ethereum-identity-kit'
import { useFilterUrlSync } from '@/hooks/filters/useFilterUrlSync'
import { clearBulkSelect, setBulkSelectIsSelecting } from '@/state/reducers/modals/bulkSelectModal'

const FILTER_PANEL_DESKTOP_QUERY = '(min-width: 1024px)'

interface FilterContextValue {
  filterType: FilterContextType
  profileTab?: ProfileTabType
  categoryTab?: CategoryTabType
  feedTab?: FeedTab
  profileAddress?: Address
}

const FilterContext = createContext<FilterContextValue | undefined>(undefined)

interface FilterProviderProps {
  children: ReactNode
  embedded?: boolean
  filterType: FilterContextType
  profileTab?: ProfileTabType
  categoryTab?: CategoryTabType
  feedTab?: FeedTab
  profileAddress?: Address
}

export const FilterProvider: React.FC<FilterProviderProps> = (props) => {
  if (props.embedded && props.filterType === 'profile' && props.profileAddress) {
    return (
      <EmbeddedProfileFilters address={props.profileAddress} tab={props.profileTab}>
        {props.children}
      </EmbeddedProfileFilters>
    )
  }
  return <PageFilterProvider {...props} />
}

// Each embedded profile has a private filter store. Never synchronize its tab,
// filters or scroll position with the dashboard URL.
const EmbeddedProfileFilters = ({
  address,
  tab,
  children,
}: {
  address: Address
  tab?: ProfileTabType
  children: ReactNode
}) => {
  const dispatch = useAppDispatch()
  useEffect(() => {
    dispatch(openProfileFilters({ address, restoreScroll: false }))
  }, [address, dispatch])
  return (
    <FilterContext.Provider value={{ filterType: 'profile', profileTab: tab, profileAddress: address }}>
      {children}
    </FilterContext.Provider>
  )
}

const PageFilterProvider: React.FC<FilterProviderProps> = ({
  children,
  filterType,
  profileTab,
  categoryTab,
  feedTab,
  profileAddress,
}) => {
  const dispatch = useAppDispatch()
  const pathname = usePathname()
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean | null>(null)
  const previousPathRef = useRef<string | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const mediaQuery = window.matchMedia(FILTER_PANEL_DESKTOP_QUERY)
    const updateViewportMode = () => setIsDesktopViewport(mediaQuery.matches)

    updateViewportMode()
    mediaQuery.addEventListener('change', updateViewportMode)

    return () => mediaQuery.removeEventListener('change', updateViewportMode)
  }, [])

  // Close filters on mobile when navigating to a different page
  useEffect(() => {
    const isMobile = isDesktopViewport === false

    // Only close on mobile and when navigating to a different page (not on initial mount)
    if (isMobile && previousPathRef.current !== null && previousPathRef.current !== pathname) {
      dispatch(setFilterPanelOpen(false))
    }

    previousPathRef.current = pathname
  }, [pathname, isDesktopViewport, dispatch])

  useEffect(() => {
    dispatch(setBulkSelectIsSelecting(false))
    dispatch(clearBulkSelect())
  }, [pathname, dispatch])

  useEffect(() => {
    if (isDesktopViewport === null) return

    if (isDesktopViewport) {
      dispatch(setFilterPanelOpen(true))
    } else {
      dispatch(setFilterPanelOpen(false))
    }
  }, [isDesktopViewport, dispatch])

  return (
    <FilterContext.Provider value={{ filterType, profileTab, categoryTab, feedTab, profileAddress }}>
      <FilterUrlSyncWrapper filterType={filterType}>{children}</FilterUrlSyncWrapper>
    </FilterContext.Provider>
  )
}

// Inner component that handles URL sync (must be inside FilterContext.Provider)
interface FilterUrlSyncWrapperProps {
  children: ReactNode
  filterType: FilterContextType
}

const FilterUrlSyncWrapper: React.FC<FilterUrlSyncWrapperProps> = ({ children, filterType }) => {
  // This hook handles all URL <-> Redux sync
  const { profileAddress } = useFilterContext()
  const { isInitialized } = useFilterUrlSync({ filterType, profileAddress })

  // Mount the list after its address, tab and saved scroll position are ready.
  if (filterType === 'profile' && !isInitialized) return null
  return <>{children}</>
}

export const useFilterContext = (): FilterContextValue => {
  const context = useContext(FilterContext)
  if (!context) {
    // Default to marketplace if no context is provided (backwards compatibility)
    return { filterType: 'marketplace' }
  }
  return context
}
