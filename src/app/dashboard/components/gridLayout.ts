import {
  moveElement,
  noCompactor,
  verticalCompactor,
  type Compactor,
  type Layout,
  type LayoutItem,
} from 'react-grid-layout'
import { getFirstCollision } from 'react-grid-layout/core'
import { compactLayout } from '@/state/reducers/dashboard/compactLayout'
import {
  DASHBOARD_BREAKPOINTS,
  DASHBOARD_COLS,
  isWidgetEnabled,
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

export const draggedWidget = (transfer: Pick<DataTransfer, 'types'> | null) =>
  (Object.keys(DEFAULT_WIDGET_SIZES) as DashboardComponentType[]).find(
    (type) => isWidgetEnabled(type) && transfer?.types.includes(widgetMimeType(type))
  )

// Only send the server's layout fields, never transient grid flags or references.
export const layoutSnapshot = (layout: Layout): LayoutItem[] =>
  layout.map(({ i, x, y, w, h, minW, minH }) => ({ i, x, y, w, h, minW, minH }))

const samePosition = (a: LayoutItem, b?: LayoutItem) => b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h

// RGL packs vertically on every render, including after a north resize. Pin
// the active cell while its neighbours move, or the top snaps back down.
// Reflow from the original layout on each step so reversing a drag is safe.
export const dashboardCompactor = (saved: Layout) => {
  const byId = new Map(saved.map((cell) => [cell.i, cell]))
  let resizing: string | null = null
  const compactor: Compactor = {
    ...verticalCompactor,
    compact(next, cols) {
      const resized = resizing && next.find((cell) => cell.i === resizing)
      if (resized) {
        if (samePosition(resized, byId.get(resized.i))) return noCompactor.compact(saved, cols)
        const working = saved.map((cell) => (cell.i === resized.i ? resized : cell))
        return compactLayout(saved, working, cols, resized.i)
      }

      // Respect intentional space above a resized widget on reload and Undo.
      const unchanged = next.length === saved.length && next.every((cell) => samePosition(cell, byId.get(cell.i)))
      if (unchanged && !next.some((cell) => getFirstCollision(next, cell))) return noCompactor.compact(next, cols)
      return compactLayout(saved, next, cols)
    },
  }
  return {
    ...compactor,
    setResizing(id: string | null) {
      resizing = id
    },
  }
}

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
    if (dy < 0 && y > 0 && !getFirstCollision(working, { ...item, y: y - 1 })) {
      // Close an existing gap first. The next Up can swap with a neighbour.
      y -= 1
    } else if (dy) {
      const neighbor = working
        .filter((other) => (other.y - item.y) * dy > 0 && other.x < item.x + item.w && other.x + other.w > item.x)
        .sort((a, b) => (a.y - b.y) * dy)[0]
      if (!neighbor) return layout
      y = dy < 0 ? neighbor.y : neighbor.y + neighbor.h
    }
    moveElement(working, item, x, y, true, false, 'vertical', cols)
  }
  return compactLayout(layout, working, cols, resize ? id : undefined)
}
