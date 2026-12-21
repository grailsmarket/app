'use client'

import React from 'react'
import { GridLayout, useContainerWidth, type Layout } from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'
import './grid.css'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { dropComponent, setSidebarOpen, updateLayouts } from '@/state/reducers/dashboard'
import {
  selectDashboardComponents,
  selectDashboardLayouts,
  selectDashboardColOverride,
  selectDashboardSidebarOpen,
} from '@/state/reducers/dashboard/selectors'
import {
  DASHBOARD_COLS,
  DASHBOARD_ROW_HEIGHT,
  DEFAULT_WIDGET_SIZES,
  MAX_WIDGETS_PER_DASHBOARD,
  type DashboardComponentType,
} from '@/state/reducers/dashboard/types'
import PrimaryButton from '@/components/ui/buttons/primary'
import { adjustWidget, draggedWidget, gridBreakpoint, layoutSnapshot } from './gridLayout'
import DashboardComponentWrapper from './DashboardComponentWrapper'
import DomainsWidget from './widgets/DomainsWidget'
import TopListWidget from './widgets/TopListWidget'
import ChartWidget from './widgets/ChartWidget'
import HoldersWidget from './widgets/HoldersWidget'
import LeaderboardWidget from './widgets/LeaderboardWidget'
import ActivityWidget from './widgets/ActivityWidget'
import NameWidget from './widgets/NameWidget'
import ProfileWidget from './widgets/ProfileWidget'
import WatchlistWidget from './widgets/WatchlistWidget'
import CategoryHoldersWidget from './widgets/CategoryHoldersWidget'
import CategoryStatsWidget from './widgets/CategoryStatsWidget'
import PortfolioSummaryWidget from './widgets/PortfolioSummaryWidget'
import ExpiringDomainsWidget from './widgets/ExpiringDomainsWidget'
import RecentSalesWidget from './widgets/RecentSalesWidget'
import RecentPremiumWidget from './widgets/RecentPremiumWidget'
import RecentRegistrationsWidget from './widgets/RecentRegistrationsWidget'
import TwitterFeedWidget from './widgets/TwitterFeedWidget'
import CommentFeedWidget from '@/app/dashboard/components/widgets/commentFeedWidget'

const renderWidget = (id: string, type: DashboardComponentType, readOnly: boolean) => {
  switch (type) {
    case 'domains':
    case 'ai-search':
      return <DomainsWidget instanceId={id} shared={readOnly} />
    case 'top-sales':
    case 'top-offers':
    case 'top-registrations':
      return <TopListWidget instanceId={id} />
    case 'sales-chart':
    case 'offers-chart':
    case 'registrations-chart':
      return <ChartWidget instanceId={id} />
    case 'holders':
      return <HoldersWidget instanceId={id} />
    case 'leaderboard':
      return <LeaderboardWidget instanceId={id} />
    case 'activity':
      return <ActivityWidget instanceId={id} />
    case 'name-view':
      return <NameWidget instanceId={id} />
    case 'profile-view':
      return <ProfileWidget instanceId={id} />
    case 'watchlist':
      return <WatchlistWidget instanceId={id} />
    case 'category-holders':
      return <CategoryHoldersWidget instanceId={id} />
    case 'category-stats':
      return <CategoryStatsWidget instanceId={id} />
    case 'portfolio-summary':
      return <PortfolioSummaryWidget instanceId={id} />
    case 'expiring-domains':
      return <ExpiringDomainsWidget instanceId={id} />
    case 'recent-sales':
      return <RecentSalesWidget />
    case 'recent-premium':
      return <RecentPremiumWidget />
    case 'recent-registrations':
      return <RecentRegistrationsWidget />
    case 'twitter-feed':
      return <TwitterFeedWidget instanceId={id} />
    case 'comment-feed':
      return <CommentFeedWidget instanceId={id} />
    default:
      return null
  }
}

const DashboardGrid = ({ readOnly = false }: { readOnly?: boolean }) => {
  const dispatch = useAppDispatch()
  const layouts = useAppSelector(selectDashboardLayouts)
  const components = useAppSelector(selectDashboardComponents)
  const colOverride = useAppSelector(selectDashboardColOverride)
  const sidebarOpen = useAppSelector(selectDashboardSidebarOpen)
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true })
  const breakpoint = gridBreakpoint(width, colOverride)
  const cols = DASHBOARD_COLS[breakpoint]
  const ids = Object.keys(components)
  const layout = layouts[breakpoint]

  // RGL also emits layout changes while mounting and measuring. Commit only
  // completed gestures, synchronously, before a user can switch dashboards.
  const commitLayout = (next: Layout) => {
    if (readOnly) return
    dispatch(updateLayouts({ ...layouts, [breakpoint]: layoutSnapshot(next) }))
  }

  return (
    <div ref={containerRef} className='relative'>
      {ids.length === 0 && !sidebarOpen && (
        <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 px-4 text-center'>
          <p className='text-neutral text-xl font-medium'>
            {readOnly ? 'This dashboard is empty' : 'Your dashboard is empty'}
          </p>
          {!readOnly && (
            <PrimaryButton className='pointer-events-auto z-10' onClick={() => dispatch(setSidebarOpen(true))}>
              Add widgets
            </PrimaryButton>
          )}
        </div>
      )}
      {mounted && width > 0 && (
        <GridLayout
          key={breakpoint}
          className='dashboard-grid'
          width={width}
          layout={readOnly ? layoutSnapshot(layout) : layout}
          gridConfig={{
            cols,
            rowHeight: DASHBOARD_ROW_HEIGHT,
            margin: [12, 12],
            containerPadding: [width < 640 ? 8 : 16, 12],
          }}
          onDragStop={commitLayout}
          onResizeStop={commitLayout}
          onDrop={(next, item, event) => {
            const type = draggedWidget((event as DragEvent).dataTransfer)
            if (readOnly || !type || !item) return
            dispatch(dropComponent({ type, resolvedLayout: layoutSnapshot(next), breakpoint }))
            dispatch(setSidebarOpen(false))
          }}
          dropConfig={{
            enabled: !readOnly && ids.length < MAX_WIDGETS_PER_DASHBOARD,
            onDragOver: (event) => {
              const type = draggedWidget(event.dataTransfer)
              if (!type) return false
              const { w, h } = DEFAULT_WIDGET_SIZES[type]
              return { w: Math.min(cols, w), h }
            },
          }}
          dragConfig={{
            enabled: !readOnly,
            handle: '.dashboard-drag-handle',
            cancel: 'button, input',
            allowMobileScroll: true,
          }}
          resizeConfig={{ enabled: !readOnly, handles: readOnly ? [] : ['se'] }}
          style={{ minHeight: 'calc(100dvh - 180px)' }}
        >
          {ids.map((id) => {
            const { type } = components[id]
            if (!DEFAULT_WIDGET_SIZES[type]) return null

            return (
              <div key={id} data-dashboard-widget={id} className='scroll-mt-36'>
                <DashboardComponentWrapper
                  id={id}
                  type={type}
                  readOnly={readOnly}
                  onAdjust={(key, resize) => commitLayout(adjustWidget(layout, cols, id, key, resize))}
                >
                  {renderWidget(id, type, readOnly)}
                </DashboardComponentWrapper>
              </div>
            )
          })}
        </GridLayout>
      )}
    </div>
  )
}

export default DashboardGrid
