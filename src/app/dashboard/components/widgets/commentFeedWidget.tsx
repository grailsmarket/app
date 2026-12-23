'use client'

import React, { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { truncateAddress } from 'ethereum-identity-kit'
import { isAddress } from 'viem'
import FeedCommentCard from '@/app/feed/components/feedCommentCard'
import CategoryMultiSelect from '@/app/feed/components/categoryMultiSelect'
import FeedLoading from '@/app/feed/components/feedLoading'
import { useCommentFeed } from '@/hooks/comments/useCommentFeed'
import { useOwnerAddressLookup } from '@/hooks/comments/useOwnerAddressLookup'
import { useAppContainerWidth } from '@/hooks/useAppContainerWidth'
import { useUserContext } from '@/context/user'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { updateComponentConfig } from '@/state/reducers/dashboard'
import { selectDashboardComponent } from '@/state/reducers/dashboard/selectors'
import { getMetadataAssetUrl } from '@/utils/web3/ens'
import { commentAuthorLookup, resolvedCommentAuthor } from './widgetSettings'

const CommentFeedWidget = ({ instanceId }: { instanceId: string }) => {
  const dispatch = useAppDispatch()
  const component = useAppSelector((state) => selectDashboardComponent(state, instanceId))
  const config = component?.type === 'comment-feed' ? component : undefined
  const { authorInput: savedAuthor = '', selectedClubs = [] } = config ?? {}
  const [draft, setDraft] = useState<string | null>(null)
  const authorInput = draft ?? savedAuthor
  const lookup = commentAuthorLookup(authorInput)
  const { userAddress, authStatus } = useUserContext()
  const compact = (useAppContainerWidth() ?? 0) < 640
  const sentinelRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const { ownerAddress, ownerEnsName, oppositeIdentifier, ownerError, debouncedOwnerInput, lookupComplete } =
    useOwnerAddressLookup(lookup ?? '')
  const author = resolvedCommentAuthor(lookup, debouncedOwnerInput, ownerAddress)
  const resolving = lookup !== '' && !author
  const invalid = lookup === null || (resolving && debouncedOwnerInput === lookup && lookupComplete)

  useEffect(() => {
    if (draft === null || lookup === null || resolving) return
    if (lookup !== savedAuthor) dispatch(updateComponentConfig({ id: instanceId, patch: { authorInput: lookup } }))
    setDraft(null)
  }, [dispatch, draft, instanceId, lookup, resolving, savedAuthor])

  const { data, isLoading, isError, isFetchingNextPage, hasNextPage, fetchNextPage } = useCommentFeed({
    author,
    clubs: selectedClubs,
    authStatus,
    userAddress,
    enabled: !resolving,
  })
  // The dashboard scrolls from the newest comments down, unlike the full feed.
  const comments = data?.pages.flatMap((page) => page.comments) ?? []

  useEffect(() => {
    const sentinel = sentinelRef.current
    const scrollEl = scrollRef.current
    if (!sentinel || !scrollEl || !hasNextPage || resolving) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage) fetchNextPage()
      },
      { root: scrollEl, rootMargin: '240px' }
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, resolving])

  if (!config) return null

  return (
    <section className='flex h-full flex-col'>
      <div className='border-tertiary flex flex-col gap-2 border-b p-2 @[40rem]/app:flex-row @[40rem]/app:items-center @[40rem]/app:p-3'>
        <CategoryMultiSelect
          selectedClubs={selectedClubs}
          onSelectedClubsChange={(clubs) =>
            dispatch(updateComponentConfig({ id: instanceId, patch: { selectedClubs: clubs } }))
          }
          compact={compact}
        />
        <input
          maxLength={4096}
          value={authorInput}
          onChange={(event) => setDraft(event.target.value)}
          aria-invalid={invalid}
          aria-label='Filter commenter by ENS or address'
          placeholder='Filter commenter by ENS or address'
          className='border-tertiary placeholder:text-neutral focus:border-foreground/50 h-10 w-full min-w-0 rounded-sm border-2 bg-transparent px-3 text-sm font-medium outline-none @[40rem]/app:text-base'
        />
        {oppositeIdentifier && author && debouncedOwnerInput === lookup && (
          <div className='flex shrink-0 items-center gap-1.5 text-sm'>
            {ownerEnsName && (
              <Image
                src={getMetadataAssetUrl(ownerEnsName, 'avatar')}
                alt=''
                width={20}
                height={20}
                className='rounded-full'
              />
            )}
            <p className='max-w-32 truncate'>
              {isAddress(oppositeIdentifier) ? truncateAddress(oppositeIdentifier) : oppositeIdentifier}
            </p>
          </div>
        )}
      </div>
      <div ref={scrollRef} className='min-h-0 flex-1 overflow-y-auto'>
        <div className='mx-auto flex max-w-5xl flex-col gap-2 p-2 @[40rem]/app:gap-3 @[40rem]/app:p-4'>
          {invalid ? (
            <p role='alert' className='p-3 text-center text-red-400'>
              {lookup === null
                ? 'Enter a complete ENS name or address.'
                : ownerError || 'Could not resolve this commenter.'}
            </p>
          ) : isLoading || resolving ? (
            <FeedLoading />
          ) : isError && !comments.length ? (
            <p role='alert' className='text-neutral p-3 text-center'>
              Could not load comments.
            </p>
          ) : comments.length === 0 ? (
            <p className='text-neutral p-3 text-center'>No comments found for these filters.</p>
          ) : (
            <>
              {comments.map((comment) => (
                <FeedCommentCard key={comment.id} comment={comment} />
              ))}
              <div ref={sentinelRef} />
              {isFetchingNextPage && <FeedLoading count={3} />}
              {hasNextPage && !isFetchingNextPage && (
                <button
                  type='button'
                  onClick={() => fetchNextPage()}
                  className='text-primary py-2 text-sm font-semibold'
                >
                  Load more comments
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  )
}

export default CommentFeedWidget
