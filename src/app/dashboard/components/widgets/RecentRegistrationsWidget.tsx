'use client'

import React, { useMemo } from 'react'
import { LoadingCell } from 'ethereum-identity-kit'
import { useDashboardTopList } from '../../hooks/useDashboardAnalytics'
import { RegistrationRow } from '@/app/analytics/components/AnalyticsRow'
import RecentWidgetHeader from './RecentWidgetHeader'

const ROW_COUNT = 7
const ROW_CLASSES = 'h-15 w-full'

const RecentRegistrationsWidget: React.FC = () => {
  const { data, isLoading, isError } = useDashboardTopList({
    type: 'top-registrations',
    period: '7d',
    source: 'all',
    category: null,
  })

  const registrations = useMemo(() => data?.data?.results?.slice(0, ROW_COUNT) ?? [], [data])

  return (
    <div className='flex h-full flex-col'>
      <RecentWidgetHeader subtitle='Top registrations · 7d' viewAllHref='/analytics' />
      <div className='flex-1 overflow-y-auto'>
        {isLoading ? (
          <SkeletonRows />
        ) : isError ? (
          <div className='text-neutral flex h-full items-center justify-center text-sm'>
            Could not load registrations.
          </div>
        ) : registrations.length === 0 ? (
          <div className='text-neutral flex h-full items-center justify-center text-sm'>
            No registrations in the last 7 days
          </div>
        ) : (
          registrations.map((registration, index) => (
            <RegistrationRow key={registration.id} registration={registration} index={index} className={ROW_CLASSES} />
          ))
        )}
      </div>
    </div>
  )
}

const SkeletonRows: React.FC = () => (
  <>
    {Array.from({ length: ROW_COUNT }).map((_, i) => (
      <div key={i} className='border-tertiary flex h-15 w-full items-center gap-2 border-b px-3'>
        <LoadingCell height='32px' width='32px' radius='4px' />
        <LoadingCell height='14px' width='100px' />
        <div className='flex-1' />
        <LoadingCell height='14px' width='64px' />
      </div>
    ))}
  </>
)

export default RecentRegistrationsWidget
