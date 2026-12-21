'use client'

import React, { useEffect, useRef } from 'react'
import { Cross } from 'ethereum-identity-kit'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { addComponent, setSidebarOpen } from '@/state/reducers/dashboard'
import { selectDashboardComponents, selectDashboardSidebarOpen } from '@/state/reducers/dashboard/selectors'
import { MAX_WIDGETS_PER_DASHBOARD, WIDGET_LABELS, type DashboardComponentType } from '@/state/reducers/dashboard/types'
import { useNavbar } from '@/context/navbar'
import { cn } from '@/utils/tailwind'
import { widgetMimeType } from './gridLayout'

const WIDGET_CATEGORIES: { label: string; items: DashboardComponentType[] }[] = [
  {
    label: 'Market',
    items: ['domains', 'ai-search', 'activity', 'watchlist'],
  },
  {
    label: 'Lookup',
    items: ['name-view', 'profile-view'],
  },
  {
    label: 'Personal',
    items: ['portfolio-summary', 'expiring-domains'],
  },
  {
    label: 'Recent',
    items: ['recent-sales', 'recent-premium', 'recent-registrations'],
  },
  {
    label: 'Analytics',
    items: [
      'top-sales',
      'top-offers',
      'top-registrations',
      'sales-chart',
      'offers-chart',
      'registrations-chart',
      'category-stats',
    ],
  },
  {
    label: 'Community',
    items: ['leaderboard', 'holders', 'category-holders', 'twitter-feed', 'comment-feed'],
  },
]

const DashboardSidebar = () => {
  const dispatch = useAppDispatch()
  const { isNavbarVisible } = useNavbar()
  const isOpen = useAppSelector(selectDashboardSidebarOpen)
  const count = useAppSelector((state) => Object.keys(selectDashboardComponents(state)).length)
  const atLimit = count >= MAX_WIDGETS_PER_DASHBOARD
  const panel = useRef<HTMLElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const toggle = document.getElementById('dashboard-widgets-toggle')
    closeButton.current?.focus({ preventScroll: true })
    const handleOutside = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return
      if (panel.current?.contains(event.target) || toggle?.contains(event.target)) return
      dispatch(setSidebarOpen(false))
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      dispatch(setSidebarOpen(false))
      toggle?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', handleOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('pointerdown', handleOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [dispatch, isOpen])

  if (!isOpen) return null

  return (
    <div
      className={cn(
        'fixed bottom-0 z-30 w-full bg-black/40 transition-[top] duration-300 lg:w-72 lg:bg-transparent',
        isNavbarVisible ? 'top-[106px] md:top-[130px]' : 'top-[50px] md:top-[58px]'
      )}
    >
      <aside
        id='dashboard-widgets'
        ref={panel}
        aria-labelledby='dashboard-widgets-title'
        className='border-tertiary bg-background flex h-full w-72 max-w-full flex-col overflow-y-auto overscroll-contain border-r pb-10'
      >
        <div className='bg-background sticky top-0 px-4 py-3'>
          <div className='flex items-center justify-between gap-2'>
            <h2 id='dashboard-widgets-title' className='text-lg font-semibold'>
              Add Widgets
            </h2>
            <span className='text-neutral text-md ml-auto tabular-nums' aria-live='polite'>
              {count} / {MAX_WIDGETS_PER_DASHBOARD}
            </span>
            <button
              ref={closeButton}
              type='button'
              aria-label='Close widgets'
              onClick={() => {
                dispatch(setSidebarOpen(false))
                document.getElementById('dashboard-widgets-toggle')?.focus({ preventScroll: true })
              }}
              className='text-neutral hover:bg-secondary cursor-pointer rounded p-2 transition-colors hover:text-white'
            >
              <Cross className='h-3.5 w-3.5' />
            </button>
          </div>
          <p className='text-neutral text-md mt-1'>
            {atLimit ? (
              'Remove a widget to add another.'
            ) : (
              <>
                <span className='lg:hidden'>Tap a widget to add it.</span>
                <span className='hidden lg:inline'>Drag onto the grid or click to add.</span>
              </>
            )}
          </p>
        </div>

        <div className='flex-1 space-y-4 px-4 pb-4'>
          {WIDGET_CATEGORIES.map((category) => (
            <div key={category.label}>
              <h3 className='text-neutral mb-2 text-sm font-semibold tracking-wider uppercase'>{category.label}</h3>
              <div className='flex flex-col gap-1.5'>
                {category.items.map((type) => (
                  <button
                    key={type}
                    type='button'
                    draggable={!atLimit}
                    disabled={atLimit}
                    onDragStart={(event) => {
                      event.dataTransfer.setData(widgetMimeType(type), type)
                      event.dataTransfer.effectAllowed = 'copy'
                    }}
                    onClick={() => {
                      dispatch(addComponent({ type }))
                      if (window.matchMedia('(max-width: 1023px)').matches) {
                        dispatch(setSidebarOpen(false))
                        requestAnimationFrame(() => {
                          document
                            .querySelector('[data-dashboard-widget]:last-child')
                            ?.scrollIntoView({ block: 'start' })
                        })
                      }
                    }}
                    className='border-tertiary enabled:hover:border-primary/40 enabled:hover:bg-primary/5 text-md flex min-h-10 cursor-grab items-center justify-between rounded-md border px-3 py-2 font-medium transition-colors select-none active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50'
                  >
                    <span>{WIDGET_LABELS[type]}</span>
                    <span className='text-neutral text-lg' aria-hidden>
                      +
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </aside>
    </div>
  )
}

export default DashboardSidebar
