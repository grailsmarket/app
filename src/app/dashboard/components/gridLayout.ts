import { moveElement, verticalCompactor, type Layout, type LayoutItem } from 'react-grid-layout'
import {
  DASHBOARD_BREAKPOINTS,
  DASHBOARD_COLS,
  DEFAULT_WIDGET_SIZES,
  type DashboardBreakpoint,
  type DashboardComponentType,
} from '@/state/reducers/dashboard/types'

const breakpoints = Object.keys(DASHBOARD_COLS) as DashboardBreakpoint[]

/** Use the saved grid for the actual number of columns, including a user's column cap. */
export const gridBreakpoint = (width: number, colOverride: number | null): DashboardBreakpoint =>
  breakpoints.find(
    (bp) => width >= DASHBOARD_BREAKPOINTS[bp] && (colOverride === null || DASHBOARD_COLS[bp] <= colOverride)
  ) ?? 'xs'

// Browsers expose drag types but protect the payload until drop. Include the
// widget kind in the MIME type so the preview has the right size while dragging.
export const widgetMimeType = (type: DashboardComponentType) => `application/x-grails-widget-${type}`

export const draggedWidget = (transfer: DataTransfer | null) =>
  (Object.keys(DEFAULT_WIDGET_SIZES) as DashboardComponentType[]).find((type) =>
    transfer?.types.includes(widgetMimeType(type))
  )

// Only send the server's layout fields, never transient grid flags or references.
export const layoutSnapshot = (layout: Layout): LayoutItem[] =>
  layout.map(({ i, x, y, w, h, minW, minH }) => ({ i, x, y, w, h, minW, minH }))

/** Mirror pointer moves/resizes on the keyboard. Vertical moves skip a whole
 * neighbour because the grid would compact a one-row nudge back into place. */
export const adjustWidget = (layout: Layout, cols: number, id: string, key: string, resize: boolean): Layout => {
  const working = layoutSnapshot(layout)
  const item = working.find((entry) => entry.i === id)
  if (!item) return layout

  const dx = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0
  const dy = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0
  if (resize) {
    item.w = Math.max(item.minW ?? 1, Math.min(cols - item.x, item.w + dx))
    item.h = Math.max(item.minH ?? 1, item.h + dy)
  } else {
    const x = Math.max(0, Math.min(cols - item.w, item.x + dx))
    let y = item.y
    if (dy) {
      const neighbor = working
        .filter((other) => (other.y - item.y) * dy > 0 && other.x < item.x + item.w && other.x + other.w > item.x)
        .sort((a, b) => (a.y - b.y) * dy)[0]
      if (!neighbor) return layout
      y = dy < 0 ? neighbor.y : neighbor.y + neighbor.h
    }
    moveElement(working, item, x, y, true, false, 'vertical', cols)
  }
  return verticalCompactor.compact(working, cols)
}
