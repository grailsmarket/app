import { createSlice, PayloadAction, Draft, type UnknownAction } from '@reduxjs/toolkit'
import isEqual from 'lodash/isEqual'
import type { LayoutItem } from 'react-grid-layout'
import { compactLayout } from './compactLayout'
import { emptyFilterState } from '@/state/reducers/filters/marketplaceFilters'
import {
  type DashboardState,
  type DashboardLayouts,
  type DashboardBreakpoint,
  type DashboardComponentType,
  type DashboardComponentConfig,
  type DomainsInstanceConfig,
  DEFAULT_WIDGET_SIZES,
  DASHBOARD_COLS,
  WIDGET_LABELS,
  MAX_WIDGETS_PER_DASHBOARD,
  isWidgetEnabled,
} from './types'
import { NameFilters } from '@/types/filters/name'

const DEFAULT_TWITTER_HANDLE = 'ENSMarketBot'

const isDomainsLikeConfig = (
  config: Draft<DashboardComponentConfig> | undefined
): config is Draft<DomainsInstanceConfig> =>
  config?.type === 'domains' || config?.type === 'premium' || config?.type === 'ai-search'

const emptyDomainFilters = (type: DomainsInstanceConfig['type']): DomainsInstanceConfig['filters'] => ({
  ...emptyFilterState,
  status: type === 'premium' ? ['Premium'] : emptyFilterState.status,
  sort: type === 'premium' ? 'expiry_date_desc' : emptyFilterState.sort,
  aiSearch: type === 'ai-search',
})

// Ranking is defined within a single category.
const validDomainSort = (filters: NameFilters) =>
  (filters.sort === 'ranking_asc' || filters.sort === 'ranking_desc') && filters.categories?.length !== 1
    ? null
    : filters.sort

// Older and shared dashboards may omit individual controls within a filter group.
const hydrateDomainFilters = ({ type, filters }: DomainsInstanceConfig): DomainsInstanceConfig['filters'] => {
  const defaults = emptyDomainFilters(type)
  return {
    ...defaults,
    ...filters,
    sort: filters?.sort === undefined ? defaults.sort : validDomainSort(filters),
    aiSearch: type === 'ai-search',
    market: { ...emptyFilterState.market, ...filters?.market },
    type: { ...emptyFilterState.type, ...filters?.type },
    textMatch: { ...emptyFilterState.textMatch, ...filters?.textMatch },
    textNonMatch: { ...emptyFilterState.textNonMatch, ...filters?.textNonMatch },
    length: { ...emptyFilterState.length, ...filters?.length },
    priceRange: { ...emptyFilterState.priceRange, ...filters?.priceRange },
    offerRange: { ...emptyFilterState.offerRange, ...filters?.offerRange },
    watchersCount: { ...emptyFilterState.watchersCount, ...filters?.watchersCount },
    viewCount: { ...emptyFilterState.viewCount, ...filters?.viewCount },
    clubsCount: { ...emptyFilterState.clubsCount, ...filters?.clubsCount },
    creationDate: { ...emptyFilterState.creationDate, ...filters?.creationDate },
  }
}

// ── Default configs per component type ──────────────────────────
const createDefaultConfig = (type: DashboardComponentType): DashboardComponentConfig => {
  const name = WIDGET_LABELS[type]

  switch (type) {
    case 'domains':
    case 'premium':
    case 'ai-search':
      return { type, name, viewType: 'grid', filters: emptyDomainFilters(type), filtersOpen: false }
    case 'top-sales':
    case 'top-offers':
    case 'top-registrations':
      return { type, name, period: '7d', source: 'all', category: null }
    case 'sales-floor-chart':
    case 'sales-chart':
    case 'offers-chart':
    case 'registrations-chart':
      return { type, name, period: '7d', category: null }
    case 'holders':
      return { type, name, categories: [] }
    case 'leaderboard':
      return { type, name, sortBy: 'names_owned', sortOrder: 'desc', clubs: [] }
    case 'activity':
      return { type, name, eventTypes: [], category: null }
    case 'name-view':
      return { type, name, query: '', submittedName: null }
    case 'profile-view':
      return { type, name, query: '', submittedUser: null }
    case 'watchlist':
      return { type, name, viewType: 'grid' }
    case 'category-holders':
      return { type, name, category: null }
    case 'category-stats':
      return { type, name, category: null }
    case 'portfolio-summary':
      return { type, name }
    case 'expiring-domains':
      return { type, name }
    case 'recent-sales':
    case 'recent-premium':
    case 'recent-registrations':
      return { type, name }
    case 'twitter-feed':
      return { type, name, handle: DEFAULT_TWITTER_HANDLE }
    case 'comment-feed':
      return { type, name }
  }
}

export function hasCustomSettings(config: DashboardComponentConfig) {
  const defaults = createDefaultConfig(config.type)
  // Older saves omit optional fields. Clearing a comment filter also writes
  // explicit empty values, which are equivalent to the original defaults.
  if (config.type === 'comment-feed') {
    return config.name !== defaults.name || !!config.authorInput || !!config.selectedClubs?.length
  }
  return !isEqual({ ...defaults, ...config }, defaults)
}

// ── Initial state ───────────────────────────────────────────────
type WidgetSnapshot = Pick<DashboardState, 'layouts' | 'components' | 'nextId'>
type EditorState = DashboardState & { history: WidgetSnapshot[] }

const initialState: EditorState = {
  history: [],
  layoutId: null,
  name: 'Default',
  layouts: { lg: [], md: [], sm: [], xs: [] },
  components: {},
  sidebarOpen: false,
  nextId: 1,
  colOverride: null,
  isDefault: false,
}

// ── Layout helpers ──────────────────────────────────────────────

/** Get the Y coordinate at the bottom of all existing items. */
const getBottomY = (layout: LayoutItem[]): number => {
  let bottom = 0
  for (const item of layout) {
    const itemBottom = item.y + item.h
    if (itemBottom > bottom) bottom = itemBottom
  }
  return bottom
}

/**
 * Find the first available (x, y) position where a widget of size w×h fits
 * without overlapping existing items. Scans top-to-bottom, left-to-right.
 * Falls back to (0, bottomY) if no gap is found within the existing bounds.
 */
const findFirstAvailablePosition = (
  layout: LayoutItem[],
  cols: number,
  w: number,
  h: number
): { x: number; y: number } => {
  const bottomY = getBottomY(layout)
  if (layout.length === 0) return { x: 0, y: 0 }

  // Build occupancy grid: occupied[y][x] = true if cell is taken
  const rows = bottomY + h
  const occupied: boolean[][] = Array.from({ length: rows }, () => Array(cols).fill(false))

  for (const item of layout) {
    for (let iy = item.y; iy < item.y + item.h && iy < rows; iy++) {
      for (let ix = item.x; ix < item.x + item.w && ix < cols; ix++) {
        occupied[iy][ix] = true
      }
    }
  }

  // Scan for the first position where the w×h rectangle fits entirely
  for (let y = 0; y <= bottomY; y++) {
    for (let x = 0; x <= cols - w; x++) {
      let fits = true
      for (let dy = 0; dy < h && fits; dy++) {
        for (let dx = 0; dx < w && fits; dx++) {
          if (y + dy >= rows || occupied[y + dy][x + dx]) fits = false
        }
      }
      if (fits) return { x, y }
    }
  }

  return { x: 0, y: bottomY }
}

// ── Slice ───────────────────────────────────────────────────────
export const dashboardSlice = createSlice({
  name: 'dashboard',
  initialState,
  reducers: {
    /** Add a component via click (appends at bottom, no collision issues) */
    addComponent(state, action: PayloadAction<{ type: DashboardComponentType }>) {
      const { type } = action.payload
      if (!isWidgetEnabled(type) || Object.keys(state.components).length >= MAX_WIDGETS_PER_DASHBOARD) return
      const id = `widget-${state.nextId}`
      state.nextId++

      state.components[id] = createDefaultConfig(type)

      const sizes = DEFAULT_WIDGET_SIZES[type]
      const breakpoints: DashboardBreakpoint[] = ['lg', 'md', 'sm', 'xs']

      for (const bp of breakpoints) {
        const cols = DASHBOARD_COLS[bp]
        const w = Math.min(sizes.w, cols)
        const pos = findFirstAvailablePosition(state.layouts[bp], cols, w, sizes.h)

        state.layouts[bp].push({
          i: id,
          ...pos,
          w,
          h: sizes.h,
          minW: sizes.minW,
          minH: sizes.minH,
        })
      }
    },

    /**
     * Add a component via drag-and-drop.
     *
     * RGL's `onDrop` provides the full layout (first callback arg)
     * with all items already repositioned around the drop — collisions
     * are resolved by RGL's compactor. We accept that layout for the
     * active breakpoint as-is, just swapping the placeholder id
     * (`__dropping-elem__`) with the real widget id.
     *
     * For other breakpoints we append at the bottom (same as click-to-add).
     */
    dropComponent(
      state,
      action: PayloadAction<{
        type: DashboardComponentType
        resolvedLayout: LayoutItem[]
        breakpoint: DashboardBreakpoint
      }>
    ) {
      const { type, resolvedLayout, breakpoint } = action.payload
      if (!resolvedLayout.some((item) => item.i === '__dropping-elem__')) return
      if (!isWidgetEnabled(type) || Object.keys(state.components).length >= MAX_WIDGETS_PER_DASHBOARD) return
      const id = `widget-${state.nextId}`
      state.nextId++

      state.components[id] = createDefaultConfig(type)

      const sizes = DEFAULT_WIDGET_SIZES[type]
      const allBreakpoints: DashboardBreakpoint[] = ['lg', 'md', 'sm', 'xs']

      for (const bp of allBreakpoints) {
        if (bp === breakpoint) {
          // Use RGL's resolved layout, replacing the placeholder id
          state.layouts[bp] = resolvedLayout.map((item) => ({
            ...item,
            i: item.i === '__dropping-elem__' ? id : item.i,
            // Ensure minW/minH are preserved for existing items
            minW:
              item.i === '__dropping-elem__' ? sizes.minW : (state.layouts[bp].find((l) => l.i === item.i)?.minW ?? 1),
            minH:
              item.i === '__dropping-elem__' ? sizes.minH : (state.layouts[bp].find((l) => l.i === item.i)?.minH ?? 1),
          }))
        } else {
          const cols = DASHBOARD_COLS[bp]
          const w = Math.min(sizes.w, cols)
          state.layouts[bp].push({
            i: id,
            x: 0,
            y: getBottomY(state.layouts[bp]),
            w,
            h: sizes.h,
            minW: sizes.minW,
            minH: sizes.minH,
          })
        }
      }
    },

    removeComponent(state, action: PayloadAction<string>) {
      const id = action.payload
      if (!state.components[id]) return
      delete state.components[id]

      const breakpoints: DashboardBreakpoint[] = ['lg', 'md', 'sm', 'xs']
      for (const bp of breakpoints) {
        const layout = state.layouts[bp]
        state.layouts[bp] = compactLayout(
          layout,
          layout.filter((item) => item.i !== id),
          DASHBOARD_COLS[bp]
        )
      }
    },

    updateLayouts(state, action: PayloadAction<DashboardLayouts>) {
      if (!isEqual(state.layouts, action.payload)) state.layouts = action.payload
    },

    renameComponent(state, action: PayloadAction<{ id: string; name: string }>) {
      const { id, name } = action.payload
      const existing = state.components[id]
      if (existing) existing.name = name
    },

    updateComponentConfig(state, action: PayloadAction<{ id: string; patch: Partial<DashboardComponentConfig> }>) {
      const { id, patch } = action.payload
      const existing = state.components[id]
      if (!existing || isEqual(existing, { ...existing, ...patch })) return
      state.components[id] = { ...existing, ...patch } as DashboardComponentConfig
    },

    // Specific action for domain filter updates to allow deep merging.
    updateDomainFilters(state, action: PayloadAction<{ id: string; filters: Partial<NameFilters> }>) {
      const { id, filters } = action.payload
      const existing = state.components[id]
      if (!isDomainsLikeConfig(existing)) return
      const next = { ...existing.filters, ...filters }
      next.sort = validDomainSort(next)
      if (!isEqual(existing.filters, next)) existing.filters = next
    },

    setDomainFiltersOpen(state, action: PayloadAction<{ id: string; open: boolean }>) {
      const { id, open } = action.payload
      const existing = state.components[id]
      if (!isDomainsLikeConfig(existing)) return
      existing.filtersOpen = open
    },

    clearDomainFilters(state, action: PayloadAction<string>) {
      const existing = state.components[action.payload]
      if (!isDomainsLikeConfig(existing)) return
      const defaults = emptyDomainFilters(existing.type)
      if (!isEqual(existing.filters, defaults)) existing.filters = defaults
    },

    setSidebarOpen(state, action: PayloadAction<boolean>) {
      state.sidebarOpen = action.payload
    },

    hydrateFromServer(state, action: PayloadAction<Omit<DashboardState, 'sidebarOpen'>>) {
      const { components, nextId } = action.payload
      Object.assign(state, action.payload, { layouts: { ...action.payload.layouts }, sidebarOpen: false, history: [] })
      // Older autosaves omitted nextId and could overwrite an existing widget.
      state.nextId = Math.max(
        nextId ?? 1,
        ...Object.keys(components).map((id) => Number(/^widget-(\d+)$/.exec(id)?.[1] ?? 0) + 1)
      )
      state.components = Object.fromEntries(
        Object.entries(components)
          .filter(([, config]) => isWidgetEnabled(config.type))
          .map(([id, config]) => [
            id,
            isDomainsLikeConfig(config) ? { ...config, filters: hydrateDomainFilters(config) } : config,
          ])
      )
      // Remove retired cells at every width, without compacting untouched dashboards.
      for (const bp of Object.keys(DASHBOARD_COLS) as DashboardBreakpoint[]) {
        const layout = state.layouts[bp]
        const visible = layout.filter(({ i }) => Object.hasOwn(state.components, i))
        if (visible.length !== layout.length) {
          state.layouts[bp] = compactLayout(layout, visible, DASHBOARD_COLS[bp])
        }
      }
    },

    undoWidgetEdit(state) {
      const previous = state.history.pop()
      if (previous) Object.assign(state, previous)
    },

    resetDashboard() {
      return initialState
    },
  },
})

export const {
  addComponent,
  dropComponent,
  removeComponent,
  renameComponent,
  updateLayouts,
  updateComponentConfig,
  updateDomainFilters,
  setDomainFiltersOpen,
  clearDomainFilters,
  setSidebarOpen,
  hydrateFromServer,
  resetDashboard,
  undoWidgetEdit,
} = dashboardSlice.actions

// Reuse immutable references. History belongs only to the current editor and
// is never included in the API payload or session recovery draft.
const HISTORY_LIMIT = 30
export default function dashboardReducer(state: EditorState = initialState, action: UnknownAction): EditorState {
  const next = dashboardSlice.reducer(state, action)
  if (hydrateFromServer.match(action) || resetDashboard.match(action) || undoWidgetEdit.match(action)) return next
  const { layouts, components, nextId, history } = state
  if (layouts === next.layouts && components === next.components) return next
  return { ...next, history: [...history.slice(1 - HISTORY_LIMIT), { layouts, components, nextId }] }
}
