'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { ShortArrow } from 'ethereum-identity-kit'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { updateComponentConfig, updateDomainFilters, setDomainFiltersOpen } from '@/state/reducers/dashboard'
import { selectDomainsConfig } from '@/state/reducers/dashboard/selectors'
import { useDashboardDomains } from '../../hooks/useDashboardDomains'
import Card from '@/components/domains/grid/components/card'
import LoadingCard from '@/components/domains/grid/components/loadingCard'
import TableRow from '@/components/domains/table/components/TableRow'
import SignInButton from '@/components/ui/buttons/signInButton'
import PrimaryButton from '@/components/ui/buttons/primary'
import DomainsWidgetFilters from './DomainsWidgetFilters'
import { cn } from '@/utils/tailwind'
import { useClickAway } from '@/hooks/useClickAway'
import type { MarketplaceHeaderColumn } from '@/types/domains'
import type { SortDirection } from '@/types/filters'
import type { SortType } from '@/types/filters/name'
import { ALL_MARKETPLACE_COLUMNS, COLUMN_SORT_MAP } from '@/constants/domains/marketplaceDomains'
import { SORT_TYPE_LABELS, SORT_TYPES } from '@/constants/filters/name'
import filter from 'public/icons/filter.svg'
import grid from 'public/icons/grid.svg'
import list from 'public/icons/list.svg'
import ascending from 'public/icons/ascending.svg'
import descending from 'public/icons/descending.svg'

const getListColumns = (width: number): MarketplaceHeaderColumn[] => {
  if (width < 400) return ['domain', 'actions']
  if (width < 600) return ['domain', 'price', 'actions']
  if (width < 800) return ['domain', 'price', 'expires', 'actions']
  return ['domain', 'price', 'last_sale', 'highest_offer', 'expires', 'actions']
}

const DomainsWidget = ({ instanceId, shared }: { instanceId: string; shared: boolean }) => {
  const dispatch = useAppDispatch()
  const config = useAppSelector((state) => selectDomainsConfig(state, instanceId))
  const {
    domains,
    needsSearch,
    needsSignIn,
    generate,
    generating,
    generationFailed,
    isLoading,
    isError,
    refetch,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = useDashboardDomains(instanceId, shared, config)

  const scrollRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(0)
  const [sortOpen, setSortOpen] = useState(false)
  const dropdownRef = useClickAway<HTMLDivElement>(() => setSortOpen(false))

  // Measure only the results area. Opening the filter rail also changes its width.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setContainerWidth(entry.contentRect.width))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const listColumns = useMemo(() => getListColumns(containerWidth), [containerWidth])

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [config?.filters])

  if (!config) return null

  const { filters, filtersOpen, viewType } = config
  const sort = SORT_TYPES.find((type) => filters.sort?.startsWith(`${type}_`))
  const direction = filters.sort?.endsWith('_asc') ? 'asc' : 'desc'
  const isGrid = viewType === 'grid'

  const handleSortChange = (type: SortType | undefined, order: SortDirection) => {
    dispatch(updateDomainFilters({ id: instanceId, filters: { sort: type ? `${type}_${order}` : null } }))
    setSortOpen(false)
  }

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el || !hasNextPage || isFetchingNextPage || isError) return
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 300) fetchNextPage()
  }

  return (
    <div className='@container/domains flex h-full flex-col'>
      <div className='border-tertiary flex flex-wrap items-center border-b'>
        <button
          aria-label='Filters'
          aria-expanded={filtersOpen}
          onClick={() => dispatch(setDomainFiltersOpen({ id: instanceId, open: !filtersOpen }))}
          className={cn(
            'border-tertiary hover:bg-secondary flex h-10 w-10 cursor-pointer items-center justify-center border-r transition-colors',
            filtersOpen && 'bg-primary/10 border-primary/40 text-primary'
          )}
        >
          <Image src={filter} alt='' width={16} height={16} />
        </button>
        <input
          type='search'
          aria-label='Search names'
          value={filters.search}
          onChange={(e) => dispatch(updateDomainFilters({ id: instanceId, filters: { search: e.target.value } }))}
          placeholder='Search names...'
          className='border-tertiary h-10 min-w-0 flex-1 border-r px-2 py-1 text-lg outline-none'
        />
        <div
          ref={dropdownRef}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setSortOpen(false)
          }}
          className='border-tertiary relative z-30 order-last flex w-full items-center border-t @[32rem]/domains:order-none @[32rem]/domains:w-64 @[32rem]/domains:border-t-0'
        >
          <button
            aria-expanded={sortOpen}
            aria-label={`Sort by ${sort ? SORT_TYPE_LABELS[sort] : 'Default'}`}
            onClick={() => setSortOpen(!sortOpen)}
            className='border-tertiary hover:bg-secondary px-md flex h-10 w-full cursor-pointer items-center justify-between border-r text-lg font-medium transition-colors'
          >
            {sort ? SORT_TYPE_LABELS[sort] : 'Default'}
            <ShortArrow className={cn('h-4 w-4 transition-transform', !sortOpen && 'rotate-180')} />
          </button>
          {sortOpen && (
            <div className='bg-background border-tertiary absolute top-10 left-0 max-h-60 w-55 max-w-full overflow-y-auto overscroll-contain rounded-md border shadow-lg'>
              {[undefined, ...SORT_TYPES.filter((type) => type !== 'ranking' || filters.categories.length === 1)].map(
                (opt) => (
                  <button
                    key={opt ?? 'default'}
                    onClick={() => handleSortChange(opt, direction)}
                    className={cn(
                      'px-lg hover:bg-secondary w-full cursor-pointer py-3 text-left transition-colors',
                      sort === opt && 'text-primary bg-primary/10'
                    )}
                  >
                    {opt ? SORT_TYPE_LABELS[opt] : 'Default'}
                  </button>
                )
              )}
            </div>
          )}
          <button
            disabled={!sort}
            aria-label={direction === 'asc' ? 'Sort descending' : 'Sort ascending'}
            onClick={() => handleSortChange(sort, direction === 'asc' ? 'desc' : 'asc')}
            className='border-tertiary hover:bg-secondary px-md flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center transition-colors disabled:cursor-default disabled:opacity-40 @[32rem]/domains:border-r'
          >
            <Image src={direction === 'asc' ? ascending : descending} alt='' width={24} height={24} />
          </button>
        </div>
        <button
          onClick={() =>
            dispatch(updateComponentConfig({ id: instanceId, patch: { viewType: isGrid ? 'list' : 'grid' } }))
          }
          className='hover:bg-secondary flex h-10 w-10 cursor-pointer items-center justify-center p-1 transition-colors'
          title={isGrid ? 'Switch to list' : 'Switch to grid'}
        >
          <Image src={isGrid ? grid : list} alt='' width={isGrid ? 20 : 26} height={isGrid ? 20 : 26} />
        </button>
      </div>

      <div className='flex min-h-0 flex-1'>
        {filtersOpen && (
          <div className='h-full w-full shrink-0 @[36rem]/domains:w-72'>
            <DomainsWidgetFilters
              instanceId={instanceId}
              filters={filters}
              relatedSearch={config.type === 'ai-search'}
            />
          </div>
        )}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className={cn(
            '@container/app min-w-0 flex-1 overflow-y-auto',
            isGrid && 'p-2',
            filtersOpen && 'hidden @[36rem]/domains:block'
          )}
        >
          {!isGrid && (
            <div className='pl-md pr-sm @[48rem]/app:pr-md bg-background border-tertiary text-neutral sticky top-0 z-10 flex items-center justify-between border-b py-2 text-sm font-medium'>
              {listColumns.map((column) => {
                const { label, getWidth } = ALL_MARKETPLACE_COLUMNS[column]
                const width = getWidth(listColumns.length)
                const option = COLUMN_SORT_MAP[column]
                if (!option)
                  return (
                    <span key={column} className={cn(width, 'text-right')}>
                      {label}
                    </span>
                  )
                const asc = filters.sort === option.asc
                const active = asc || filters.sort === option.desc
                return (
                  <button
                    key={column}
                    className={cn(
                      width,
                      'hover:text-foreground flex cursor-pointer items-center gap-1 text-left',
                      active && 'text-primary'
                    )}
                    onClick={() =>
                      dispatch(
                        updateDomainFilters({ id: instanceId, filters: { sort: asc ? option.desc : option.asc } })
                      )
                    }
                    aria-label={`Sort by ${label} ${asc ? 'descending' : 'ascending'}`}
                  >
                    {label}
                    {active && <ShortArrow className={cn('h-3 w-3 shrink-0', !asc && 'rotate-180')} />}
                  </button>
                )
              })}
            </div>
          )}
          {needsSearch || (!isLoading && !isError && !domains.length) ? (
            <div className='text-neutral p-lg flex h-full items-center justify-center text-center text-lg'>
              {needsSearch ? 'Enter at least two characters to find related names.' : 'No domains found'}
            </div>
          ) : (
            <div
              className={isGrid ? 'grid grid-cols-[repeat(auto-fill,minmax(min(190px,100%),1fr))] gap-2' : 'text-sm'}
            >
              {domains.map((domain, index) =>
                isGrid ? (
                  <Card key={domain.name} domain={domain} index={index} allDomains={domains} />
                ) : (
                  <TableRow
                    key={domain.name}
                    domain={domain}
                    index={index}
                    allDomains={domains}
                    displayedColumns={listColumns}
                  />
                )
              )}
              {(isLoading || isFetchingNextPage) &&
                Array.from({ length: 8 }, (_, i) =>
                  isGrid ? (
                    <LoadingCard key={i} />
                  ) : (
                    <div key={i} className='bg-secondary m-2 h-13 animate-pulse rounded-sm' />
                  )
                )}
            </div>
          )}
          {needsSignIn ? (
            <div className='text-neutral px-lg py-xl flex flex-col items-center gap-2 text-center text-lg'>
              Sign in to generate suggestions for this search.
              <SignInButton />
            </div>
          ) : generate ? (
            <div className='text-neutral px-lg py-xl flex flex-col items-center gap-2 text-center text-lg'>
              {generationFailed ? (
                <p role='alert'>Could not generate suggestions. Try again.</p>
              ) : (
                <p>No cached results. Generate suggestions using your account.</p>
              )}
              <PrimaryButton disabled={generating} onClick={generate}>
                {generating ? 'Generating…' : 'Generate suggestions'}
              </PrimaryButton>
            </div>
          ) : (
            isError && (
              <div
                role='alert'
                className='text-neutral px-lg py-xl flex flex-col items-center gap-2 text-center text-lg'
              >
                Could not load names.
                <button className='text-primary cursor-pointer hover:underline' onClick={() => refetch()}>
                  Retry
                </button>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  )
}

export default DomainsWidget
