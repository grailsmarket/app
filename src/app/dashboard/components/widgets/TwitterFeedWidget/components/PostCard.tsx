import React from 'react'
import formatTimeAgo from '@/utils/time/formatTimeAgo'
import type { TwitterPost, TwitterPostMedia } from '../types'
import { LikeIcon, ReplyIcon, RepostIcon, ViewIcon } from './Icons'
import { Metric } from './Metric'
import { PostMedia } from './PostMedia'
import { PostText } from './PostText'
import { VerifiedBadge } from './VerifiedBadge'

export const PostCard: React.FC<{ post: TwitterPost; onExpandMedia: (media: TwitterPostMedia) => void }> = ({
  post,
  onExpandMedia,
}) => (
  <article className='border-tertiary hover:bg-secondary/50 border-b px-4 py-3 transition-colors'>
    <div className='flex gap-3'>
      <a href={`https://x.com/${post.author.username}`} target='_blank' rel='noreferrer' className='shrink-0'>
        {post.author.profileImageUrl ? (
          <img
            src={post.author.profileImageUrl}
            alt=''
            className='h-10 w-10 rounded-full object-cover'
            loading='lazy'
          />
        ) : (
          <div className='bg-tertiary h-10 w-10 rounded-full' />
        )}
      </a>

      <div className='min-w-0 flex-1'>
        <div className='flex min-w-0 items-center gap-1 text-lg leading-5'>
          <a
            href={`https://x.com/${post.author.username}`}
            target='_blank'
            rel='noreferrer'
            className='text-foreground truncate font-bold hover:underline'
          >
            {post.author.name}
          </a>
          {post.author.verified && <VerifiedBadge type={post.author.verifiedType} />}
          <span className='text-neutral truncate'>@{post.author.username}</span>
          {post.createdAt && <span className='text-neutral'>·</span>}
          {post.createdAt && (
            <a href={post.url} target='_blank' rel='noreferrer' className='text-neutral shrink-0 hover:underline'>
              {formatTimeAgo(post.createdAt).replace(' ago', '')}
            </a>
          )}
        </div>

        <div className='text-foreground text-lg leading-5 break-words whitespace-pre-wrap'>
          <PostText post={post} />
        </div>

        {post.media.length > 0 && <PostMedia postId={post.id} media={post.media} onExpand={onExpandMedia} />}

        <div className='text-neutral mt-3 grid max-w-md grid-cols-4'>
          <Metric
            href={post.url}
            icon={<ReplyIcon />}
            value={post.metrics.replies}
            hoverClass='group-hover:text-available'
          />
          <Metric
            href={post.url}
            icon={<RepostIcon />}
            value={post.metrics.reposts}
            hoverClass='group-hover:text-premium'
          />
          <Metric
            href={post.url}
            icon={<LikeIcon />}
            value={post.metrics.likes}
            hoverClass='group-hover:text-red-400'
          />
          <Metric
            href={post.url}
            icon={<ViewIcon />}
            value={post.metrics.views}
            hoverClass='group-hover:text-available'
          />
        </div>
      </div>
    </div>
  </article>
)
