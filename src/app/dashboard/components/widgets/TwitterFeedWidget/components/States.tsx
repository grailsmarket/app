import React from 'react'
import LoadingCell from '@/components/ui/loadingCell'
import SecondaryButton from '@/components/ui/buttons/secondary'

export const PostSkeletonList: React.FC = () => (
  <>
    {Array.from({ length: 3 }).map((_, index) => (
      <PostSkeleton key={index} />
    ))}
  </>
)

export const PostSkeleton: React.FC = () => (
  <div className='border-tertiary border-b bg-black px-4 py-3'>
    <div className='flex gap-3'>
      <LoadingCell height='40px' width='40px' radius='50%' />
      <div className='min-w-0 flex-1 space-y-2'>
        <LoadingCell height='14px' width='60%' />
        <LoadingCell height='14px' width='90%' />
        <LoadingCell height='14px' width='75%' />
        <LoadingCell height='160px' width='100%' radius='16px' />
      </div>
    </div>
  </div>
)

export const ErrorState: React.FC<{ message: string; retry: () => void }> = ({ message, retry }) => (
  <div className='flex h-full flex-col items-center justify-center bg-black px-6 text-center'>
    <div className='text-foreground text-base font-bold'>Posts are unavailable</div>
    <div role='alert' className='text-neutral mt-1 text-lg'>
      {message}
    </div>
    <SecondaryButton className='mt-3' onClick={retry}>
      Try again
    </SecondaryButton>
  </div>
)

export const EmptyState: React.FC<{ handle: string }> = ({ handle }) => (
  <div className='flex h-full flex-col items-center justify-center bg-black px-6 text-center'>
    <div className='text-foreground text-base font-bold'>No posts yet</div>
    <div className='text-neutral mt-1 text-lg'>@{handle} has no original posts to show.</div>
  </div>
)

export const MediaFallback: React.FC = () => (
  <div className='text-neutral flex h-full w-full items-center justify-center bg-black text-sm'>Media unavailable</div>
)
