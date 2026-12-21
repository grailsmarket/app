'use client'

import React, { useCallback, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { updateComponentConfig } from '@/state/reducers/dashboard'
import { selectActivityConfig } from '@/state/reducers/dashboard/selectors'
import { useDashboardActivity } from '../../hooks/useDashboardActivity'
import { fetchAllActivity } from '@/api/activity/all'
import { useAppContainerWidth } from '@/hooks/useAppContainerWidth'
import { useCategories } from '@/components/filters/hooks/useCategories'
import { DEFAULT_FETCH_LIMIT } from '@/constants/api'
import { cn } from '@/utils/tailwind'
import type { ActivityTypeFilterType } from '@/types/filters/activity'
import type { ActivityColumnType } from '@/types/domains'
import { Check, ShortArrow } from 'ethereum-identity-kit'
import { useClickAway } from '@/hooks/useClickAway'
import ActivityRow from '@/components/activity/components/activityRow'
import { activityEventTypes } from './widgetSettings'

const EVENT_TYPE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'listed', label: 'Listed' },
  { value: 'bought', label: 'Bought' },
  { value: 'sold', label: 'Sold' },
  { value: 'mint', label: 'Mint' },
  { value: 'offer_made', label: 'Offer' },
  { value: 'offer_accepted', label: 'Accepted' },
  { value: 'renewal', label: 'Renewal' },
  { value: 'migrated', label: 'Migration' },
]

const ALL_COLUMNS: ActivityColumnType[] = ['event', 'name', 'price', 'user']

const MOBILE_COLUMNS: ActivityColumnType[] = ['event', 'name']

interface ActivityWidgetProps {
  instanceId: string
}

const ActivityWidget: React.FC<ActivityWidgetProps> = ({ instanceId }) => {
  const dispatch = useAppDispatch()
  const saved = useAppSelector((state) => selectActivityConfig(state, instanceId))
  const config = useMemo(() => saved && { ...saved, eventTypes: activityEventTypes(saved.eventTypes) }, [saved])
  const { events: liveEvents, isConnected } = useDashboardActivity(config)
  const { categories } = useCategories()
  const scrollRef = useRef<HTMLDivElement>(null)
  const containerWidth = useAppContainerWidth()

  const [isEventDropdownOpen, setIsEventDropdownOpen] = useState(false)
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false)

  const eventDropdownRef = useClickAway<HTMLDivElement>(() => {
    setIsEventDropdownOpen(false)
  })

  const categoryDropdownRef = useClickAway<HTMLDivElement>(() => {
    setIsCategoryDropdownOpen(false)
  })

  // ActivityRow moves price and user to a second row under 40rem.
  const displayedColumns = containerWidth && containerWidth >= 640 ? ALL_COLUMNS : MOBILE_COLUMNS

  const {
    data: historicalData,
    isLoading,
    isError,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
  } = useInfiniteQuery({
    queryKey: ['dashboard', 'activity', config?.eventTypes, config?.category],
    queryFn: async ({ pageParam = 1 }) => {
      if (!config) throw new Error('No config')

      return fetchAllActivity({
        limit: DEFAULT_FETCH_LIMIT,
        pageParam,
        eventTypes: config.eventTypes as ActivityTypeFilterType[],
        categories: config.category ?? undefined,
      })
    },
    getNextPageParam: (lastPage) => (lastPage.hasNextPage ? lastPage.nextPageParam : undefined),
    initialPageParam: 1,
    enabled: !!config,
  })

  const historicalEvents = useMemo(
    () => historicalData?.pages?.flatMap((page) => page.activity) ?? [],
    [historicalData]
  )

  const allEvents = useMemo(() => {
    const seen = new Set<number>()
    return [...liveEvents, ...historicalEvents].filter((event) => {
      if (seen.has(event.id)) return false
      seen.add(event.id)
      return true
    })
  }, [liveEvents, historicalEvents])

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el || !hasNextPage || isFetchingNextPage) return
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 300) {
      fetchNextPage()
    }
  }, [hasNextPage, fetchNextPage, isFetchingNextPage])

  const toggleEventType = useCallback(
    (eventType: string) => {
      if (!config) return
      const current = config.eventTypes
      const next = current.includes(eventType) ? current.filter((t) => t !== eventType) : [...current, eventType]
      dispatch(updateComponentConfig({ id: instanceId, patch: { eventTypes: next } }))
    },
    [dispatch, instanceId, config]
  )

  const setCategory = useCallback(
    (category: string | null) => {
      dispatch(updateComponentConfig({ id: instanceId, patch: { category } }))
      setIsCategoryDropdownOpen(false)
    },
    [dispatch, instanceId]
  )

  if (!config) return null

  return (
    <div className='flex h-full flex-col'>
      {/* Filters */}
      <div className='border-tertiary flex flex-wrap items-center border-b'>
        {/* Event type filters */}
        <div ref={eventDropdownRef} className='border-tertiary relative w-1/2'>
          <button
            onClick={() => setIsEventDropdownOpen(!isEventDropdownOpen)}
            className='hover:bg-secondary flex h-10 w-full cursor-pointer items-center justify-between px-3 transition-colors'
          >
            <p className='max-w-[90%] truncate text-lg'>
              {config.eventTypes.length === 0
                ? 'All'
                : config.eventTypes
                    .map((type) => EVENT_TYPE_OPTIONS.find((opt) => opt.value === type)?.label)
                    .join(', ')}
            </p>
            <ShortArrow
              className={cn('h-3 w-3 transition-transform', isEventDropdownOpen ? 'rotate-0' : 'rotate-180')}
            />
          </button>
          {isEventDropdownOpen && (
            <div className='bg-background border-tertiary absolute top-11 left-0 z-10 flex max-h-36 w-full flex-col overflow-y-auto rounded-md border-2 shadow-lg'>
              {EVENT_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => {
                    if (opt.value === 'all') {
                      dispatch(updateComponentConfig({ id: instanceId, patch: { eventTypes: [] } }))
                      setIsEventDropdownOpen(false)
                    } else {
                      toggleEventType(opt.value)
                    }
                  }}
                  className='hover:bg-secondary flex cursor-pointer items-center justify-between px-3 py-2 text-lg font-medium transition-colors'
                >
                  <p>{opt.label}</p>
                  {(config.eventTypes.includes(opt.value) || (opt.value === 'all' && !config.eventTypes.length)) && (
                    <Check className='text-primary h-4 w-4' />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Category selector */}
        <div ref={categoryDropdownRef} className='border-tertiary relative w-1/2 border-l-2'>
          <button
            onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
            className='hover:bg-secondary flex h-10 w-full cursor-pointer items-center justify-between px-3 transition-colors'
          >
            <p className='max-w-42 truncate text-lg'>{config.category ?? 'All Categories'}</p>
            <ShortArrow
              className={cn('h-3 w-3 transition-transform', isCategoryDropdownOpen ? 'rotate-0' : 'rotate-180')}
            />
          </button>
          {isCategoryDropdownOpen && (
            <div className='bg-background border-tertiary absolute top-11 left-0 z-10 flex max-h-36 w-full flex-col overflow-y-auto rounded-md border-2 shadow-lg'>
              <button
                onClick={() => setCategory(null)}
                className='hover:bg-secondary flex cursor-pointer items-center justify-between px-3 py-2 text-lg font-medium transition-colors'
              >
                <p>All Categories</p>
                {config.category === null && <Check className='text-primary h-4 w-4' />}
              </button>
              {categories?.map((cat) => (
                <button
                  key={cat.name}
                  onClick={() => setCategory(cat.name)}
                  className='hover:bg-secondary flex cursor-pointer items-center justify-between px-3 py-2 text-lg font-medium transition-colors'
                >
                  <p>{cat.name}</p>
                  {config.category === cat.name && <Check className='text-primary h-4 w-4' />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Events list */}
      <div ref={scrollRef} onScroll={handleScroll} className='@container flex-1 overflow-y-auto'>
        {isLoading && allEvents.length === 0 ? (
          <div className='flex h-full items-center justify-center'>
            <div className='border-primary h-6 w-6 animate-spin rounded-full border-b-2' />
          </div>
        ) : allEvents.length === 0 ? (
          <div className='text-neutral flex h-full flex-col items-center justify-center gap-2 text-sm'>
            <p>{isError ? 'Could not load activity.' : 'No activity found'}</p>
            {!isConnected && <p className='text-xs text-red-400'>Live feed disconnected</p>}
          </div>
        ) : (
          allEvents.map((activity, index) => (
            <ActivityRow key={activity.id} activity={activity} displayedColumns={displayedColumns} index={index} />
          ))
        )}
      </div>
    </div>
  )
}

export default ActivityWidget
