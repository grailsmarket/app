import { getFirstCollision, verticalCompactor, type Layout, type LayoutItem } from 'react-grid-layout/core'

// A clear row immediately above a cell in the saved layout is deliberate
// space. Preserve it unless the cell moves or another widget needs that space.
// After removal, repack the columns below the removed widgets.
export function compactLayout(saved: Layout, next: Layout, cols: number, resizing?: string) {
  const removed = saved.length > next.length ? saved.filter((old) => !next.some((cell) => cell.i === old.i)) : []
  const anchors = new Map<string, LayoutItem>()
  const working = next.map((cell) => {
    const before = saved.find((item) => item.i === cell.i)
    if (
      cell.i === resizing ||
      (before &&
        before.x === cell.x &&
        before.y === cell.y &&
        before.y > 0 &&
        !getFirstCollision(saved, { ...before, y: before.y - 1 }) &&
        !getFirstCollision(removed, { ...before, y: 0, h: before.y }) &&
        !getFirstCollision(next, cell))
    ) {
      anchors.set(cell.i, { ...cell })
      return { ...cell, static: true }
    }
    return { ...cell }
  })
  // Temporary static flags must never disable the next drag or enter storage.
  return verticalCompactor.compact(working, cols).map((cell) => anchors.get(cell.i) ?? cell)
}
