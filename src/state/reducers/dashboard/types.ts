import type { LayoutItem } from 'react-grid-layout'
import type { AnalyticsPeriod, AnalyticsSource } from '@/types/analytics'
import type { LeaderboardSortBy, LeaderboardSortOrder } from '@/types/leaderboard'
import { NameFilters } from '@/types/filters/name'

// ── Component types ─────────────────────────────────────────────
export type DashboardComponentType =
  | 'domains'
  | 'premium'
  | 'ai-search'
  | 'top-sales'
  | 'top-offers'
  | 'top-registrations'
  | 'sales-chart'
  | 'sales-floor-chart'
  | 'offers-chart'
  | 'registrations-chart'
  | 'holders'
  | 'leaderboard'
  | 'activity'
  | 'name-view'
  | 'profile-view'
  | 'watchlist'
  | 'category-holders'
  | 'category-stats'
  | 'portfolio-summary'
  | 'expiring-domains'
  | 'recent-sales'
  | 'recent-premium'
  | 'recent-registrations'
  | 'twitter-feed'
  | 'comment-feed'

// Saved layouts may still contain retired types. Only the current catalog
// can be added, loaded into an editor or shown on shared dashboards.
export const WIDGET_CATEGORIES: { label: string; items: DashboardComponentType[] }[] = [
  {
    label: 'Market',
    items: ['domains', 'premium', 'activity', 'watchlist'],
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
    label: 'Analytics',
    items: [
      'top-sales',
      'top-offers',
      'top-registrations',
      'sales-chart',
      'sales-floor-chart',
      'offers-chart',
      'registrations-chart',
      'category-stats',
    ],
  },
  {
    label: 'Community',
    items: ['leaderboard', 'holders', 'category-holders', 'comment-feed'],
  },
]

const enabledWidgets = new Set(WIDGET_CATEGORIES.flatMap(({ items }) => items))
export const isWidgetEnabled = (type: DashboardComponentType) => enabledWidgets.has(type)

// ── Per-instance configs ────────────────────────────────────────
// Domain widgets use the same controls with different default filters.
export type DomainsInstanceConfig = {
  type: 'domains' | 'premium' | 'ai-search'
  name: string
  viewType: 'grid' | 'list'
  filters: NameFilters & { aiSearch?: boolean }
  filtersOpen: boolean
}

export type AnalyticsListInstanceConfig = {
  type: 'top-sales' | 'top-offers' | 'top-registrations'
  name: string
  period: AnalyticsPeriod
  source: AnalyticsSource
  category: string | null
}

export type AnalyticsChartInstanceConfig = {
  type: 'sales-chart' | 'offers-chart' | 'registrations-chart'
  name: string
  period: AnalyticsPeriod
  category: string | null
}

export type SalesFloorInstanceConfig = {
  type: 'sales-floor-chart'
  name: string
  period: '24h' | '7d' | '30d'
  category: string | null
}

export type HoldersInstanceConfig = {
  type: 'holders'
  name: string
  categories: string[] // empty = "all"
}

export type LeaderboardInstanceConfig = {
  type: 'leaderboard'
  name: string
  sortBy: LeaderboardSortBy
  sortOrder: LeaderboardSortOrder
  clubs: string[]
}

export type ActivityInstanceConfig = {
  type: 'activity'
  name: string
  eventTypes: string[]
  category: string | null // null = all categories
}

export type NameViewInstanceConfig = {
  type: 'name-view'
  name: string
  // Current input text in the search bar (preserved across reloads)
  query: string
  // Submitted name being displayed (null = empty widget)
  submittedName: string | null
}

export type ProfileViewInstanceConfig = {
  type: 'profile-view'
  name: string
  // Current input text (ENS name or 0x address)
  query: string
  // Submitted user (ENS name or 0x address, null = empty widget)
  submittedUser: string | null
}

export type WatchlistInstanceConfig = {
  type: 'watchlist'
  name: string
  viewType: 'grid' | 'list'
}

export type CategoryHoldersInstanceConfig = {
  type: 'category-holders'
  name: string
  // Single category (null = prompt user to pick)
  category: string | null
}

export type CategoryStatsInstanceConfig = {
  type: 'category-stats'
  name: string
  category: string | null
}

export type PortfolioSummaryInstanceConfig = {
  type: 'portfolio-summary'
  name: string
}

export type ExpiringDomainsInstanceConfig = {
  type: 'expiring-domains'
  name: string
}

export type RecentInstanceConfig = {
  type: 'recent-sales' | 'recent-premium' | 'recent-registrations'
  name: string
}

export type TwitterFeedInstanceConfig = {
  type: 'twitter-feed'
  name: string
  // Twitter/X handle (no @ prefix). Defaults to ENSMarketBot.
  handle: string
}

export type CommentFeedInstanceConfig = {
  type: 'comment-feed'
  name: string
  authorInput?: string
  selectedClubs?: string[]
}

export type DashboardComponentConfig =
  | DomainsInstanceConfig
  | AnalyticsListInstanceConfig
  | AnalyticsChartInstanceConfig
  | SalesFloorInstanceConfig
  | HoldersInstanceConfig
  | LeaderboardInstanceConfig
  | ActivityInstanceConfig
  | NameViewInstanceConfig
  | ProfileViewInstanceConfig
  | WatchlistInstanceConfig
  | CategoryHoldersInstanceConfig
  | CategoryStatsInstanceConfig
  | PortfolioSummaryInstanceConfig
  | ExpiringDomainsInstanceConfig
  | RecentInstanceConfig
  | TwitterFeedInstanceConfig
  | CommentFeedInstanceConfig

// ── Layout types ────────────────────────────────────────────────
export type DashboardBreakpoint = 'lg' | 'md' | 'sm' | 'xs'

export type DashboardLayouts = Record<DashboardBreakpoint, LayoutItem[]>

// ── State ───────────────────────────────────────────────────────
export type DashboardState = {
  layoutId: number | null
  name: string
  layouts: DashboardLayouts
  components: Record<string, DashboardComponentConfig>
  sidebarOpen: boolean
  nextId: number
  colOverride: number | null // null = auto (responsive breakpoints)
  isDefault: boolean
}

// ── Grid constants ──────────────────────────────────────────────
export const DASHBOARD_BREAKPOINTS: Record<DashboardBreakpoint, number> = {
  lg: 1750,
  md: 1280,
  sm: 768,
  xs: 0,
}

export const DASHBOARD_COLS: Record<DashboardBreakpoint, number> = {
  lg: 4,
  md: 3,
  sm: 2,
  xs: 1,
}

export const DASHBOARD_ROW_HEIGHT = 120
export const MAX_WIDGETS_PER_DASHBOARD = 20
export const MAX_DASHBOARDS = 10

// Default sizes per widget type: { w, h, minW, minH }
export const DEFAULT_WIDGET_SIZES: Record<
  DashboardComponentType,
  { w: number; h: number; minW: number; minH: number }
> = {
  domains: { w: 2, h: 5, minW: 1, minH: 4 },
  premium: { w: 2, h: 5, minW: 1, minH: 4 },
  'ai-search': { w: 2, h: 5, minW: 1, minH: 4 },
  'top-sales': { w: 1, h: 3, minW: 1, minH: 2 },
  'top-offers': { w: 1, h: 3, minW: 1, minH: 2 },
  'top-registrations': { w: 1, h: 3, minW: 1, minH: 2 },
  'sales-floor-chart': { w: 2, h: 4, minW: 1, minH: 3 },
  'sales-chart': { w: 2, h: 3, minW: 1, minH: 2 },
  'offers-chart': { w: 2, h: 3, minW: 1, minH: 2 },
  'registrations-chart': { w: 2, h: 3, minW: 1, minH: 2 },
  holders: { w: 1, h: 4, minW: 1, minH: 2 },
  leaderboard: { w: 1, h: 4, minW: 1, minH: 2 },
  activity: { w: 1, h: 3, minW: 1, minH: 2 },
  'name-view': { w: 2, h: 6, minW: 1, minH: 3 },
  'profile-view': { w: 2, h: 6, minW: 1, minH: 3 },
  watchlist: { w: 2, h: 5, minW: 1, minH: 3 },
  'category-holders': { w: 2, h: 5, minW: 1, minH: 3 },
  'category-stats': { w: 1, h: 3, minW: 1, minH: 2 },
  'portfolio-summary': { w: 1, h: 3, minW: 1, minH: 2 },
  'expiring-domains': { w: 1, h: 4, minW: 1, minH: 2 },
  'recent-sales': { w: 1, h: 4, minW: 1, minH: 3 },
  'recent-premium': { w: 1, h: 4, minW: 1, minH: 3 },
  'recent-registrations': { w: 1, h: 4, minW: 1, minH: 3 },
  'twitter-feed': { w: 1, h: 6, minW: 1, minH: 3 },
  'comment-feed': { w: 2, h: 5, minW: 1, minH: 3 },
}

// Human-readable labels
export const WIDGET_LABELS: Record<DashboardComponentType, string> = {
  domains: 'Domains',
  premium: 'Premium',
  'ai-search': 'AI Search',
  'top-sales': 'Top Sales',
  'top-offers': 'Top Offers',
  'top-registrations': 'Top Registrations',
  'sales-chart': 'Sales Chart',
  'sales-floor-chart': 'Sales & Floor Price',
  'offers-chart': 'Offers Chart',
  'registrations-chart': 'Registrations Chart',
  holders: 'Holders',
  leaderboard: 'Leaderboard',
  activity: 'Activity',
  'name-view': 'Name',
  'profile-view': 'Profile',
  watchlist: 'Watchlist',
  'category-holders': 'Category Holders',
  'category-stats': 'Category Stats',
  'portfolio-summary': 'Portfolio Summary',
  'expiring-domains': 'Expiring Names',
  'recent-sales': 'Recent Sales',
  'recent-premium': 'Recent Premium',
  'recent-registrations': 'Recent Registrations',
  'twitter-feed': 'X Feed',
  'comment-feed': 'Comment Feed',
}
