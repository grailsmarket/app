'use client'

import React, { useCallback, useRef } from 'react'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { updateComponentConfig } from '@/state/reducers/dashboard'
import { selectCategoryHoldersConfig } from '@/state/reducers/dashboard/selectors'
import { useHolders } from '@/app/categories/[category]/hooks/useHolders'
import WidgetCategories from './WidgetCategories'
import HolderRow from '@/app/categories/[category]/components/holderRow'
import type { Holder } from '@/api/holders'
import LoadingCell from '@/components/ui/loadingCell'

interface CategoryHoldersWidgetProps {
  instanceId: string
}

const LoadingRow = () => (
  <div className='border-tertiary flex h-15 w-full items-center gap-3 border-b px-4'>
    <LoadingCell width='40px' height='40px' radius='50%' />
    <LoadingCell width='120px' height='20px' />
    <div className='flex-1' />
    <LoadingCell width='60px' height='20px' />
    <LoadingCell width='20px' height='20px' />
  </div>
)

const CategoryHoldersWidget: React.FC<CategoryHoldersWidgetProps> = ({ instanceId }) => {
  const dispatch = useAppDispatch()
  const config = useAppSelector((state) => selectCategoryHoldersConfig(state, instanceId))
  const scrollRef = useRef<HTMLDivElement>(null)

  const { holders, isLoading, isFetchingNextPage, fetchNextPage, hasNextPage } = useHolders(config?.category ?? '')

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el || !hasNextPage || isFetchingNextPage) return
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 300) {
      fetchNextPage()
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  if (!config) return null

  return (
    <div className='flex h-full flex-col'>
      <WidgetCategories
        selected={config.category ? [config.category] : []}
        onChange={([category]) => dispatch(updateComponentConfig({ id: instanceId, patch: { category } }))}
      />

      <div ref={scrollRef} onScroll={handleScroll} className='@container flex-1 overflow-y-auto'>
        {!config.category ? (
          <div className='text-neutral flex h-full items-center justify-center px-4 text-center text-sm'>
            Pick a category above to see its top holders.
          </div>
        ) : isLoading && holders.length === 0 ? (
          <div>
            {Array.from({ length: 8 }).map((_, i) => (
              <LoadingRow key={i} />
            ))}
          </div>
        ) : holders.length === 0 ? (
          <div className='text-neutral flex h-full items-center justify-center text-sm'>No holders found.</div>
        ) : (
          <div>
            {holders.map((holder, index) => (
              <HolderRow key={holder.address} holder={holder as Holder} category={config.category!} rank={index + 1} />
            ))}
            {isFetchingNextPage && Array.from({ length: 3 }).map((_, i) => <LoadingRow key={`next-${i}`} />)}
          </div>
        )}
      </div>
    </div>
  )
}

export default CategoryHoldersWidget
