'use client'

import React, { useCallback, useMemo, useRef } from 'react'
import Image from 'next/image'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { updateComponentConfig } from '@/state/reducers/dashboard'
import { selectWatchlistConfig } from '@/state/reducers/dashboard/selectors'
import { useDashboardWatchlist } from '../../hooks/useDashboardWatchlist'
import { useAppContainerWidth } from '@/hooks/useAppContainerWidth'
import TableLoadingRow from '@/components/domains/table/components/TableLoadingRow'
import { useUserContext } from '@/context/user'
import Card from '@/components/domains/grid/components/card'
import LoadingCard from '@/components/domains/grid/components/loadingCard'
import TableRow from '@/components/domains/table/components/TableRow'
import { MarketplaceHeaderColumn } from '@/types/domains'
import { PORTFOLIO_WATCHLIST_DISPLAYED_COLUMNS } from '@/constants/domains/marketplaceDomains'
import { cn } from '@/utils/tailwind'
import grid from 'public/icons/grid.svg'
import list from 'public/icons/list.svg'

interface WatchlistWidgetProps {
  instanceId: string
}

const getListColumns = (width: number): MarketplaceHeaderColumn[] => {
  if (width < 400) return ['domain', 'actions']
  if (width < 600) return ['domain', 'price', 'actions']
  if (width < 800) return ['domain', 'price', 'expires', 'actions']
  return ['domain', ...PORTFOLIO_WATCHLIST_DISPLAYED_COLUMNS, 'actions']
}

const WatchlistWidget: React.FC<WatchlistWidgetProps> = ({ instanceId }) => {
  const dispatch = useAppDispatch()
  const config = useAppSelector((state) => selectWatchlistConfig(state, instanceId))
  const { userAddress, authStatus } = useUserContext()
  const scrollRef = useRef<HTMLDivElement>(null)
  const containerWidth = useAppContainerWidth() ?? 0
  const isAuthed = authStatus === 'authenticated' && !!userAddress

  const {
    data: watchlistDomains,
    isLoading: isWatchlistDomainsLoading,
    isError,
    isFetchingNextPage: isWatchlistDomainsFetchingNextPage,
    fetchNextPage: fetchMoreWatchlistDomains,
    hasNextPage: hasMoreWatchlistDomains,
  } = useDashboardWatchlist()
  const totalWatchlistDomains = watchlistDomains?.pages[0]?.total

  const listColumns = useMemo(() => getListColumns(containerWidth), [containerWidth])

  const domains = useMemo(() => watchlistDomains?.pages?.flatMap((page) => page.results) ?? [], [watchlistDomains])

  const loadingRows = isWatchlistDomainsLoading || isWatchlistDomainsFetchingNextPage ? 8 : 0

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el || !hasMoreWatchlistDomains || isWatchlistDomainsFetchingNextPage) return
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 300) {
      fetchMoreWatchlistDomains()
    }
  }, [hasMoreWatchlistDomains, fetchMoreWatchlistDomains, isWatchlistDomainsFetchingNextPage])

  const handleViewToggle = useCallback(() => {
    if (!config) return
    dispatch(
      updateComponentConfig({
        id: instanceId,
        patch: { viewType: config.viewType === 'grid' ? 'list' : 'grid' },
      })
    )
  }, [dispatch, instanceId, config])

  if (!config) return null

  return (
    <div className='flex h-full flex-col'>
      <div className='border-tertiary flex items-center justify-between border-b px-3'>
        <p className='text-neutral text-sm'>
          {isAuthed
            ? `${totalWatchlistDomains ?? '…'} ${totalWatchlistDomains === 1 ? 'name' : 'names'}`
            : 'Not signed in'}
        </p>
        <button
          onClick={handleViewToggle}
          className='hover:bg-secondary flex h-10 w-10 cursor-pointer items-center justify-center p-1 transition-colors'
          title={config.viewType === 'grid' ? 'Switch to list' : 'Switch to grid'}
        >
          <Image
            src={config.viewType === 'grid' ? grid : list}
            alt='View'
            width={config.viewType === 'grid' ? 20 : 26}
            height={config.viewType === 'grid' ? 20 : 26}
          />
        </button>
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className={cn('flex-1 overflow-y-auto p-2', config.viewType === 'list' && 'p-0')}
      >
        {!isAuthed ? (
          <div className='text-neutral flex h-full items-center justify-center px-4 text-center text-sm'>
            Sign in to view your watchlist.
          </div>
        ) : isError && !domains.length ? (
          <div className='text-neutral flex h-full items-center justify-center text-sm'>
            Could not load your watchlist.
          </div>
        ) : !loadingRows && domains.length === 0 ? (
          <div className='text-neutral flex h-full items-center justify-center text-sm'>Your watchlist is empty.</div>
        ) : config.viewType === 'grid' ? (
          <div className='grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-2'>
            {domains.map((domain, index) => (
              <Card
                key={domain.name}
                domain={domain}
                watchlistId={domain.watchlist_record_id ?? undefined}
                index={index}
                allDomains={domains}
              />
            ))}
            {Array.from({ length: loadingRows }, (_, i) => (
              <LoadingCard key={i} />
            ))}
          </div>
        ) : (
          <div className='divide-tertiary divide-y text-sm'>
            {domains.map((domain, index) => (
              <TableRow
                key={domain.name}
                domain={domain}
                index={index}
                allDomains={domains}
                displayedColumns={listColumns}
                watchlistId={domain.watchlist_record_id ?? undefined}
              />
            ))}
            {Array.from({ length: loadingRows }, (_, i) => (
              <div key={i} className='px-md flex h-15 items-center justify-between'>
                <TableLoadingRow displayedColumns={listColumns} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default WatchlistWidget
