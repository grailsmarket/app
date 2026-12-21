'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { getPublicDashboards } from '@/api/dashboard/public'
import type { PublicDashboardSummary } from '@/api/dashboard/types'
import PrimaryButton from '@/components/ui/buttons/primary'
import SecondaryButton from '@/components/ui/buttons/secondary'
import Notice from '@/components/ui/modal/notice'
import NoResults from '@/components/ui/noResults'
import User from '@/components/ui/user'
import { WIDGET_LABELS } from '@/state/reducers/dashboard/types'
import { localizeNumber } from '@/utils/localizeNumber'
import { formatTimeAgo } from '@/utils/time/formatTimeAgo'

const PAGE_SIZE = 12
const gridClassName =
  'p-md grid grid-cols-1 gap-2 @[40rem]/app:grid-cols-2 @[48rem]/app:gap-4 @[48rem]/app:p-lg @[64rem]/app:grid-cols-3 @[96rem]/app:grid-cols-4'

export const GalleryLoading = () => (
  <div className={gridClassName} role='status'>
    <span className='sr-only'>Loading community dashboards</span>
    {Array.from({ length: PAGE_SIZE }, (_, index) => (
      <div key={index} className='bg-secondary h-48 animate-pulse rounded-lg' />
    ))}
  </div>
)

const DashboardCard = ({ dashboard }: { dashboard: PublicDashboardSummary }) => {
  const { name, publicSlug, owner, publishedAt, widgetCount, widgetTypes, viewCount, forkCount } = dashboard
  const widgets = Array.from(new Set(widgetTypes))
    .map((type) => WIDGET_LABELS[type])
    .join(' · ')

  return (
    <li className='border-tertiary hover:border-primary/40 bg-secondary p-lg relative flex min-w-0 flex-col gap-3 rounded-lg border transition-colors'>
      <h2 className='text-xl leading-tight font-bold'>
        <Link
          href={`/dashboard/shared/${encodeURIComponent(publicSlug)}`}
          prefetch={false}
          title={name}
          className='hover:text-primary line-clamp-2 wrap-anywhere after:absolute after:inset-0'
        >
          {name}
        </Link>
      </h2>
      <div className='flex flex-wrap items-center gap-2'>
        <div className='relative max-w-full'>
          <User address={owner.address} className='max-w-full' />
        </div>
        <time dateTime={publishedAt} className='text-neutral text-md'>
          Published {formatTimeAgo(publishedAt)}
        </time>
      </div>
      <p className='text-neutral line-clamp-2 text-lg' title={widgets}>
        {widgets || 'No widgets'}
      </p>
      <div className='border-tertiary pt-md text-md mt-auto flex flex-wrap items-center gap-3 border-t font-medium tabular-nums'>
        <span className='mr-auto'>
          {widgetCount} {widgetCount === 1 ? 'widget' : 'widgets'}
        </span>
        <span>
          {localizeNumber(viewCount)} {viewCount === 1 ? 'view' : 'views'}
        </span>
        <span>
          {localizeNumber(forkCount)} {forkCount === 1 ? 'copy' : 'copies'}
        </span>
      </div>
    </li>
  )
}

const DashboardGallery = () => {
  const router = useRouter()
  const requestedPage = Number(useSearchParams().get('page'))
  const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100_000 ? requestedPage : 1
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public-dashboards', page, PAGE_SIZE],
    queryFn: () => getPublicDashboards(page, PAGE_SIZE),
    retry: 1,
    staleTime: 0,
    gcTime: 0,
  })

  if (isLoading) return <GalleryLoading />

  if (isError || !data) {
    return (
      <div className='p-xl flex flex-col items-center gap-3 text-center'>
        <Notice tone='danger'>Could not load community dashboards.</Notice>
        <PrimaryButton onClick={() => refetch()}>Try again</PrimaryButton>
      </div>
    )
  }

  const { pagination, layouts } = data

  if (!layouts.length) {
    return (
      <div className='flex flex-col items-center gap-2'>
        <NoResults label={page > 1 ? 'No dashboards on this page.' : 'No public dashboards yet.'} height='auto' />
        {page > 1 && (
          <Link href='/dashboards' className='text-primary text-lg font-semibold hover:underline'>
            Back to first page
          </Link>
        )}
      </div>
    )
  }

  const goToPage = (nextPage: number) => {
    router.push(nextPage === 1 ? '/dashboards' : `/dashboards?page=${nextPage}`)
    window.scrollTo({ top: 0 })
  }

  return (
    <>
      <ul className={gridClassName} aria-label='Public dashboards'>
        {layouts.map((layout) => (
          <DashboardCard key={layout.publicSlug} dashboard={layout} />
        ))}
      </ul>
      {pagination.totalPages > 1 && (
        <nav aria-label='Dashboard pages' className='px-md py-lg flex items-center justify-center gap-3'>
          <SecondaryButton disabled={!pagination.hasPrev} onClick={() => goToPage(page - 1)}>
            Previous
          </SecondaryButton>
          <span className='text-neutral text-center text-lg tabular-nums' aria-live='polite'>
            Page {page} of {localizeNumber(pagination.totalPages)}
          </span>
          <SecondaryButton disabled={!pagination.hasNext} onClick={() => goToPage(page + 1)}>
            Next
          </SecondaryButton>
        </nav>
      )}
    </>
  )
}

export default DashboardGallery
