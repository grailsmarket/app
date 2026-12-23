'use client'

import Image from 'next/image'
import { usePanels } from './hooks/usePanels'
import Filters from './components/Filters'
import backArrow from 'public/icons/arrow-back.svg'
import FilterIcon from 'public/icons/filter.svg'
import { useIsClient } from 'ethereum-identity-kit'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { useFilterRouter } from '@/hooks/filters/useFilterRouter'
import { cn } from '@/utils/tailwind'
import { useFilterContext } from '@/context/filters'
import ActivityTypeFilter from './ActivityFilter/TypeFilter'
import { useEffect, useRef } from 'react'
import { selectMarketplace } from '@/state/reducers/marketplace/marketplace'
import { useNavbar } from '@/context/navbar'
import SecondaryButton from '../ui/buttons/secondary'
import MobileFilterActions from './components/MobileFilterActions'
import DownloadButton from '../ui/downloadButton'
import { selectCategoriesPage } from '@/state/reducers/categoriesPage/categoriesPage'
import { useResponsiveSize } from '@/hooks/useResponsiveSize'
import { useFiltersChanged } from '@/hooks/filters/useFiltersChanged'
import _ from 'lodash'

const FilterPanel: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const filterRef = useRef<HTMLDivElement>(null)
  const isClient = useIsClient()
  const { width: responsiveWidth } = useResponsiveSize()
  const { isPanelCategories, setPanelCategories, setPanelAll } = usePanels()

  useEffect(() => {
    if (filterRef.current) {
      filterRef.current.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [isPanelCategories])

  const dispatch = useAppDispatch()
  // const { search } = useAppSelector(selectMarketplaceFilters)
  const { selectors, actions, isFiltersClear } = useFilterRouter()
  const { profileTab, filterType, categoryTab } = useFilterContext()
  const { categoriesPage } = useAppSelector(selectCategoriesPage)
  const { selectedTab: categoriesPageTab } = categoriesPage
  const { selectedTab: marketplaceTab } = useAppSelector(selectMarketplace)
  const filtersOpen = selectors.filters.open
  const { isNavbarVisible } = useNavbar()

  // Enable "Apply" only once the filters changed since the panel was opened.
  const hasFilterChanges = useFiltersChanged(
    filtersOpen,
    _.omit(selectors.filters, ['open', 'scrollTop', 'selectedTab'])
  )

  if (!isClient || !responsiveWidth) return null

  const isMobile = responsiveWidth < 1024
  const isOpen = filtersOpen
  // const isBulkSearch = search.replaceAll(' ', ',').split(',').length > 1
  const isDisabled = filterType === 'profile' && profileTab?.value === 'broker'
  const isActivityFilter =
    (filterType === 'profile' && profileTab?.value === 'activity') ||
    (filterType === 'marketplace' && marketplaceTab?.value === 'activity') ||
    (filterType === 'category' && categoryTab?.value === 'activity') ||
    (filterType === 'categoriesPage' && categoriesPageTab?.value === 'activity')

  // On mobile: slide in/out overlay
  // On desktop: collapse/expand sidebar with width transition
  return (
    <div
      ref={filterRef}
      aria-hidden={!isOpen}
      inert={!isOpen ? true : undefined}
      className={cn(
        'bg-background border-tertiary z-30 flex flex-col overflow-hidden overscroll-contain transition-all duration-300',
        // Mobile styles
        isMobile &&
          !embedded &&
          'fixed left-0 w-[calc(100%-var(--chat-sidebar-width,0))] max-w-full shadow-md @[48rem]/app:max-w-[292px] @[48rem]/app:min-w-[292px]',
        isMobile && !embedded && (isNavbarVisible ? 'top-[56px] h-[calc(100dvh-56px)]' : 'top-0 left-0 h-dvh'),
        isMobile && !embedded && 'md:top-[70px] md:h-[calc(100dvh-70px)]',
        isMobile && (isOpen ? 'translate-x-0' : 'pointer-events-none -translate-x-full'),
        // Desktop styles
        !isMobile && 'sticky',
        !isMobile &&
          !embedded &&
          (isNavbarVisible ? 'top-[130px] h-[calc(100dvh-130px)]' : 'top-[58px] h-[calc(100dvh-58px)]'),
        !isMobile && (isOpen ? 'w-[292px] min-w-[292px]' : 'w-0 min-w-0'),
        embedded && 'sticky top-12 h-[calc(100cqh-48px)] @[48rem]/app:top-14 @[48rem]/app:h-[calc(100cqh-56px)]',
        embedded && isMobile && (isOpen ? '-mr-[100%] w-full min-w-full shadow-md' : 'w-0 min-w-0'),
        isDisabled && 'pointer-events-none cursor-not-allowed opacity-50',
        isOpen && '@[48rem]/app:border-r-2'
      )}
    >
      <div
        className={cn(
          'left-0 z-40 flex flex-col gap-y-px transition-[width] duration-300 @[64rem]/app:relative @[64rem]/app:duration-100',
          isOpen ? 'w-full @[64rem]/app:w-[292px]' : 'w-0 @[64rem]/app:z-0 @[64rem]/app:w-[56px]'
        )}
      >
        {/* Top div */}
        <div className='pt-md relative flex items-center justify-between'>
          <div
            className={cn(
              'px-lg py-md flex w-full min-w-full justify-between transition-transform @[64rem]/app:min-w-[292px]',
              isPanelCategories && '-translate-x-full @[64rem]/app:translate-x-[-292px]'
            )}
          >
            <div className='flex max-w-full items-center gap-1.5 pl-0.5 text-sm font-bold'>
              <Image src={FilterIcon} alt='filter icon' height={16} width={16} />
              <p className='text-light-800 text-xl leading-6 font-bold'>Filters</p>
            </div>
            <div className='z-10 flex items-center gap-2'>
              <SecondaryButton
                onClick={() => {
                  console.log('clearFilters')
                  dispatch(actions.clearFilters())
                }}
                disabled={isFiltersClear}
              >
                Clear
              </SecondaryButton>
              <span className='flex items-center gap-2 @[48rem]/app:hidden'>
                <DownloadButton />
              </span>
            </div>
          </div>
          <button
            onClick={setPanelAll}
            className={cn(
              'p-lg hover:bg-secondary flex min-w-full cursor-pointer items-center gap-2 rounded-sm transition-transform @[48rem]/app:min-w-[284px] @[64rem]/app:min-w-[284px]',
              isPanelCategories && '-translate-x-full @[64rem]/app:translate-x-[-289px]'
            )}
          >
            <Image src={backArrow} alt='back arrow' height={12} width={12} className='rotate-180' />
            <p className='text-lg leading-6 font-bold'>Categories</p>
          </button>
        </div>
      </div>

      {/* Middle div */}
      {isActivityFilter ? (
        <ActivityTypeFilter />
      ) : (
        <Filters isPanelCategories={isPanelCategories} setPanelCategories={setPanelCategories} />
      )}

      {isMobile && (
        <MobileFilterActions
          canApply={hasFilterChanges}
          onClose={() => dispatch(actions.setFiltersOpen(false))}
          onApply={() => dispatch(actions.setFiltersOpen(false))}
        />
      )}
    </div>
  )
}

export default FilterPanel
