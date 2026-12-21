'use client'

import React from 'react'
import PrimaryButton from '@/components/ui/buttons/primary'
import { LayoutGroup } from 'motion/react'
import { DEFAULT_HANDLE } from './constants'
import { ErrorState, EmptyState, PostSkeleton, PostSkeletonList } from './components/States'
import { MediaLightbox } from './components/MediaLightbox'
import { PostCard } from './components/PostCard'
import { useTwitterFeed } from './hooks/useTwitterFeed'

interface TwitterFeedWidgetProps {
  instanceId: string
}

const TwitterFeedWidget: React.FC<TwitterFeedWidgetProps> = ({ instanceId }) => {
  const {
    config,
    expandedMedia,
    handle,
    handleSubmit,
    inputError,
    inputValue,
    loadMoreRef,
    posts,
    query,
    setExpandedMedia,
    setInputValue,
  } = useTwitterFeed(instanceId)

  if (!config) return null

  return (
    <LayoutGroup id={instanceId}>
      <div className='text-foreground flex h-full flex-col overflow-hidden bg-black'>
        <form onSubmit={handleSubmit} className='border-tertiary flex shrink-0 items-center border-b bg-black py-0.5'>
          <div className='text-foreground flex h-10 shrink-0 items-center pl-3 text-lg font-semibold'>@</div>
          <input
            aria-label='X username'
            type='text'
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={DEFAULT_HANDLE}
            spellCheck={false}
            autoCapitalize='none'
            autoCorrect='off'
            className='placeholder:text-neutral h-10 min-w-0 flex-1 bg-black px-1 text-lg font-medium outline-none'
          />
          <PrimaryButton className='mr-2 h-8 shrink-0'>Load</PrimaryButton>
        </form>

        {inputError && (
          <div className='border-tertiary border-b bg-black px-4 py-2 text-sm text-red-400'>{inputError}</div>
        )}

        <MediaLightbox expanded={expandedMedia} onClose={() => setExpandedMedia(null)} />

        <div key={handle} className='min-h-0 flex-1 overflow-y-auto bg-black'>
          {query.isLoading ? (
            <PostSkeletonList />
          ) : query.isError && !posts.length ? (
            <ErrorState
              retry={() => query.refetch()}
              message={query.error instanceof Error ? query.error.message : 'Unable to load X posts'}
            />
          ) : posts.length === 0 ? (
            <EmptyState handle={handle} />
          ) : (
            <>
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  onExpandMedia={(media) => setExpandedMedia({ postId: post.id, media })}
                />
              ))}

              <div ref={loadMoreRef} className='min-h-8 bg-black'>
                {query.isFetchingNextPage && <PostSkeleton />}
                {query.isFetchNextPageError && (
                  <button className='text-primary w-full cursor-pointer p-3' onClick={() => query.fetchNextPage()}>
                    Retry loading more posts
                  </button>
                )}
                {!query.hasNextPage && (
                  <div className='text-md text-neutral px-4 py-5 text-center'>End of timeline</div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </LayoutGroup>
  )
}

export default TwitterFeedWidget
