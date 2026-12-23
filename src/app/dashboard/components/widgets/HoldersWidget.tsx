'use client'

import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { updateComponentConfig } from '@/state/reducers/dashboard'
import { selectHoldersConfig } from '@/state/reducers/dashboard/selectors'
import { fetchAllHolders } from '@/api/holders'
import WidgetCategories from './WidgetCategories'
import HolderRow from '@/app/categories/[category]/components/holderRow'

interface HoldersWidgetProps {
  instanceId: string
}

const HoldersWidget: React.FC<HoldersWidgetProps> = ({ instanceId }) => {
  const dispatch = useAppDispatch()
  const config = useAppSelector((state) => selectHoldersConfig(state, instanceId))
  const { data, isLoading, isError } = useQuery({
    queryKey: ['dashboard', 'holders', config?.categories],
    queryFn: () => fetchAllHolders({ categories: config?.categories, limit: 50 }),
    enabled: !!config,
  })
  const holders = data?.data.holders ?? []

  if (!config) return null

  return (
    <div className='flex h-full flex-col'>
      <WidgetCategories
        multiple
        selected={config.categories}
        onChange={(categories) => dispatch(updateComponentConfig({ id: instanceId, patch: { categories } }))}
      />

      {/* Content */}
      <div className='@container flex-1 overflow-y-auto'>
        {isLoading ? (
          <div className='flex h-full items-center justify-center'>
            <div className='border-primary h-6 w-6 animate-spin rounded-full border-b-2' />
          </div>
        ) : isError ? (
          <div className='text-neutral flex h-full items-center justify-center text-sm'>Could not load holders.</div>
        ) : holders.length === 0 ? (
          <div className='text-neutral flex h-full items-center justify-center text-sm'>No holders</div>
        ) : (
          holders.map((holder, i) => (
            <HolderRow key={holder.address} holder={holder} category={config.categories.join(',')} rank={i + 1} />
          ))
        )}
      </div>
    </div>
  )
}

export default HoldersWidget
