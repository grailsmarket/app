'use client'

import { cn } from '@/utils/tailwind'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { changeCategoryTab, CategoryTabType, selectCategory } from '@/state/reducers/category/category'
import { CATEGORY_TABS } from '@/constants/domains/category/tabs'
import { useNavbar } from '@/context/navbar'
import { useCategories } from '@/components/filters/hooks/useCategories'
import Label from '@/components/ui/label'
import { formatTotalTabItems } from '@/utils/formatTabItems'
import { useFilterRouter } from '@/hooks/filters/useFilterRouter'
import { useHoldersCount } from '../hooks/useHolders'
import { useCategoryListingsCount } from '../hooks/useCategoryListingsCount'
import DownloadButton from '@/components/ui/downloadButton'
import Image from 'next/image'
import FilterIcon from 'public/icons/filter.svg'
import ViewSelector from '@/components/domains/viewSelector'
import { setBulkSelectIsSelecting } from '@/state/reducers/modals/bulkSelectModal'
import MobileTabDropdown from '@/components/ui/mobileTabDropdown'

interface Props {
  category: string
}

const TabSwitcher: React.FC<Props> = ({ category }) => {
  const [mounted, setMounted] = useState(false)
  const { selectedTab } = useAppSelector(selectCategory)
  const dispatch = useAppDispatch()
  const { isNavbarVisible } = useNavbar()
  const { actions, selectors } = useFilterRouter()
  const { categories: allCategories } = useCategories()
  const categoryDetails = allCategories?.find((item) => item.name === category)
  const { data: holdersCount } = useHoldersCount(category)
  const { data: listingsCount } = useCategoryListingsCount(category)

  const containerRef = useRef<HTMLDivElement>(null)
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0 })

  const setCategoryTab = (tab: CategoryTabType) => {
    if (tab.value === 'analytics' || tab.value === 'holders' || tab.value === 'comments') {
      dispatch(actions.setFiltersOpen(false))
    }

    dispatch(changeCategoryTab(tab))
    dispatch(setBulkSelectIsSelecting(false))
  }

  useEffect(() => {
    if (selectedTab.value === 'premium' && selectors.filters.sort === null) {
      dispatch(actions.setSort('expiry_date_asc'))
    }
  }, [selectedTab])

  useEffect(() => {
    setMounted(true)
  }, [])

  // Update indicator position when selected tab changes
  useEffect(() => {
    const updateIndicator = () => {
      const container = containerRef.current
      if (!container || !mounted) return

      const activeIndex = CATEGORY_TABS.findIndex((tab) => tab.value === selectedTab.value)
      if (activeIndex === -1) {
        setIndicatorStyle({ left: 0, width: 0 })
        return
      }

      const buttons = container.querySelectorAll('button')
      const activeButton = buttons[activeIndex] as HTMLElement
      if (activeButton) {
        setIndicatorStyle({
          left: activeButton.offsetLeft,
          width: activeButton.offsetWidth,
        })
      }
    }

    updateIndicator()
    window.addEventListener('resize', updateIndicator)
    return () => window.removeEventListener('resize', updateIndicator)
  }, [selectedTab, mounted])

  const getTotalItems = useMemo(
    () => (tab: (typeof CATEGORY_TABS)[number]) => {
      switch (tab.value) {
        case 'names':
          return formatTotalTabItems(categoryDetails?.member_count || 0)
        case 'listings':
          return formatTotalTabItems(listingsCount || 0)
        case 'premium':
          return formatTotalTabItems(categoryDetails?.premium_count || 0)
        case 'available':
          return formatTotalTabItems(categoryDetails?.available_count || 0)
        case 'holders':
          return formatTotalTabItems(holdersCount || 0)
      }
    },
    [categoryDetails, holdersCount, listingsCount]
  )

  const disableFilterButton = useMemo(() => {
    return selectedTab.value === 'analytics' || selectedTab.value === 'holders' || selectedTab.value === 'comments'
  }, [selectedTab])

  // During SSR and initial mount, render all tabs without active state
  if (!mounted) {
    return (
      <div
        className={cn(
          'bg-background border-tertiary text-md touch-scroll-x sticky z-20 flex min-h-12 scrollbar-none items-center justify-between gap-2 overflow-x-auto border-b-2 transition-[top] duration-300 @[26.25rem]/app:gap-4 @[26.25rem]/app:text-lg @[40rem]/app:text-xl @[48rem]/app:min-h-14 @[64rem]/app:gap-8',
          isNavbarVisible ? 'top-14 md:top-18' : 'top-0'
        )}
      >
        <div className='justify-between@[48rem]/app:gap-4 flex items-center'>
          <button
            className={cn(
              'border-tertiary bg-background hover:bg-secondary sticky left-0 z-10 flex h-12 min-h-12 w-12 min-w-12 cursor-pointer items-center justify-center border-r-2 transition-all @[48rem]/app:h-14 @[48rem]/app:min-h-14 @[48rem]/app:w-10 @[48rem]/app:min-w-14',
              disableFilterButton && 'pointer-events-none cursor-not-allowed'
            )}
            onClick={() => dispatch(actions.setFiltersOpen(!selectors.filters.open))}
          >
            <Image
              src={FilterIcon}
              alt='Filter'
              width={20}
              height={20}
              className={!disableFilterButton ? 'opacity-40' : 'opacity-10'}
            />
          </button>

          <div className='flex-1 @[48rem]/app:hidden'>
            <MobileTabDropdown
              options={CATEGORY_TABS.map((tab) => ({
                value: tab.value,
                label: tab.label,
                onClick: () => setCategoryTab(tab),
              }))}
              value={selectedTab.value}
            />
          </div>

          <div ref={containerRef} className='relative hidden h-10 min-w-max gap-4 pr-4 @[48rem]/app:flex'>
            <div
              className='bg-primary absolute bottom-1 h-0.5 rounded-full transition-all duration-300 ease-out'
              style={{ left: indicatorStyle.left, width: indicatorStyle.width }}
            />
            <div className='flex gap-4'>
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.value}
                  onClick={() => setCategoryTab(tab)}
                  className={cn(
                    'py-md flex w-fit shrink-0 cursor-pointer flex-row items-center justify-center gap-1 text-lg @[40rem]/app:text-xl',
                    selectedTab.value === tab.value
                      ? 'text-primary font-bold opacity-100'
                      : 'font-medium opacity-50 transition-colors hover:opacity-80'
                  )}
                >
                  <p>{tab.label}</p>
                  {tab.value !== 'activity' && tab.value !== 'analytics' && tab.value !== 'comments' && (
                    <Label
                      label={getTotalItems(tab)}
                      className={cn(
                        '@[40rem]/app:text-md h-3.5 min-w-3.5 px-0.5! text-xs @[26.25rem]/app:h-4 @[26.25rem]/app:min-w-4 @[26.25rem]/app:text-sm @[40rem]/app:h-4.5 @[40rem]/app:min-w-4.5',
                        selectedTab.value === tab.value ? 'bg-primary' : 'bg-neutral'
                      )}
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
          <div className='flex items-center gap-2'>
            {selectedTab.value !== 'holders' && selectedTab.value !== 'activity' && <ViewSelector />}
          </div>
        </div>
        <div className='hidden items-center @[48rem]/app:flex'>
          {selectedTab.value !== 'analytics' && selectedTab.value !== 'holders' && selectedTab.value !== 'comments' && (
            <DownloadButton category={category} />
          )}
          {selectedTab.value !== 'comments' && <ViewSelector />}
        </div>
      </div>
    )
  }

  // After mount, render with proper active state
  return (
    <div
      className={cn(
        'bg-background border-tertiary text-md sticky z-20 flex min-h-12 max-w-full scrollbar-none items-center justify-between gap-2 border-b-2 transition-[top] duration-300 @[26.25rem]/app:gap-4 @[26.25rem]/app:text-lg @[40rem]/app:text-xl @[48rem]/app:min-h-14 @[48rem]/app:scrollbar-none @[48rem]/app:overflow-x-auto @[64rem]/app:gap-8',
        isNavbarVisible ? 'top-14 md:top-18' : 'top-0'
      )}
    >
      <div className='flex w-full items-center justify-between @[48rem]/app:w-auto @[48rem]/app:gap-4'>
        <div className='flex w-full items-center justify-between @[48rem]/app:gap-4'>
          <button
            className={cn(
              'border-tertiary bg-background hover:bg-secondary sticky left-0 z-10 flex h-12 min-h-12 w-12 min-w-12 cursor-pointer items-center justify-center border-r-2 transition-all @[48rem]/app:h-14 @[48rem]/app:min-h-14 @[48rem]/app:w-10 @[48rem]/app:min-w-14',
              disableFilterButton && 'pointer-events-none cursor-not-allowed'
            )}
            onClick={() => dispatch(actions.setFiltersOpen(!selectors.filters.open))}
          >
            <Image
              src={FilterIcon}
              alt='Filter'
              width={20}
              height={20}
              className={!disableFilterButton ? 'opacity-40' : 'opacity-10'}
            />
          </button>

          <div className='flex-1 @[48rem]/app:hidden'>
            <MobileTabDropdown
              options={CATEGORY_TABS.map((tab) => ({
                value: tab.value,
                label: tab.label,
                onClick: () => setCategoryTab(tab),
              }))}
              value={selectedTab.value}
            />
          </div>

          <div ref={containerRef} className='relative hidden h-10 min-w-max gap-4 pr-4 @[48rem]/app:flex'>
            <div
              className='bg-primary absolute bottom-1 h-0.5 rounded-full transition-all duration-300 ease-out'
              style={{ left: indicatorStyle.left, width: indicatorStyle.width }}
            />
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.value}
                onClick={() => setCategoryTab(tab)}
                className={cn(
                  'py-md flex w-fit shrink-0 cursor-pointer flex-row items-center justify-center gap-1 text-lg @[40rem]/app:text-xl',
                  selectedTab.value === tab.value
                    ? 'text-primary font-bold opacity-100'
                    : 'font-medium opacity-50 transition-colors hover:opacity-80'
                )}
              >
                <p>{tab.label}</p>
                {tab.value !== 'activity' && tab.value !== 'analytics' && tab.value !== 'comments' && (
                  <Label
                    label={getTotalItems(tab)}
                    className={cn(
                      '@[40rem]/app:text-md h-3.5 min-w-3.5 px-0.5! text-xs @[26.25rem]/app:h-4 @[26.25rem]/app:min-w-4 @[26.25rem]/app:text-sm @[40rem]/app:h-4.5 @[40rem]/app:min-w-4.5',
                      selectedTab.value === tab.value ? 'bg-primary' : 'bg-neutral'
                    )}
                  />
                )}
              </button>
            ))}
          </div>
        </div>

        <div className='flex items-center gap-2 @[48rem]/app:hidden'>{!disableFilterButton && <ViewSelector />}</div>
      </div>
      <div className='hidden items-center @[48rem]/app:flex'>
        {!disableFilterButton && <DownloadButton category={category} />}
        {selectedTab.value !== 'comments' && <ViewSelector />}
      </div>
    </div>
  )
}

export default TabSwitcher
