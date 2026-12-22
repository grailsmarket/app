import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compactLayout } from '@/state/reducers/dashboard/compactLayout'
import { adjustWidget, dashboardCompactor, gridBreakpoint, layoutSnapshot } from './gridLayout'

test('a narrowed dashboard uses its own saved grid, including at exact breakpoints', () => {
  assert.deepEqual(
    [1750, 1749, 1280, 1279, 768, 767].map((width) => gridBreakpoint(width, null)),
    ['lg', 'md', 'md', 'sm', 'sm', 'xs']
  )
  assert.equal(gridBreakpoint(1920, 2), 'sm')
  assert.equal(gridBreakpoint(400, 3), 'xs')
})

test('drag snapshots retain geometry and minimums without leaking grid state', () => {
  const item = { i: 'a', x: 1, y: 0, w: 2, h: 3, minW: 1, minH: 2 }
  const dragged = { ...item, moved: true, isDraggable: true, static: false }
  const snapshot = layoutSnapshot([dragged])
  dragged.x = 0
  assert.deepEqual(snapshot, [item])
})

test('keyboard moves swap unequal widget heights in one column without mutating the saved layout', () => {
  const layout = [
    { i: 'a', x: 0, y: 0, w: 1, h: 3 },
    { i: 'b', x: 0, y: 3, w: 1, h: 5 },
  ]
  const moved = adjustWidget(layout, 1, 'a', 'ArrowDown', false)
  assert.deepEqual(
    moved.map((item) => item.y),
    [5, 0]
  )
  assert.deepEqual(
    adjustWidget(moved, 1, 'a', 'ArrowUp', false).map((item) => item.y),
    [0, 3]
  )
  assert.deepEqual(
    layout.map((item) => item.y),
    [0, 3]
  )
})

test('keyboard resize respects minimums and column bounds, pushing neighbours out of the way', () => {
  const layout = [
    { i: 'a', x: 0, y: 0, w: 1, h: 3, minH: 3 },
    { i: 'b', x: 1, y: 0, w: 1, h: 5 },
  ]
  assert.equal(adjustWidget(layout, 2, 'a', 'ArrowUp', true)[0].h, 3)
  const resized = adjustWidget(layout, 2, 'a', 'ArrowRight', true)
  assert.equal(resized[0].w, 2)
  assert.equal(resized[1].y, 3)
  assert.equal(adjustWidget(resized, 2, 'a', 'ArrowRight', true)[0].w, 2)
})

test('resizing from above anchors the bottom and moves blocking neighbours without overlap', () => {
  const saved = [
    { i: 'a', x: 0, y: 0, w: 1, h: 4 },
    { i: 'b', x: 0, y: 4, w: 1, h: 4 },
    { i: 'c', x: 1, y: 0, w: 1, h: 4 },
  ]
  const grid = dashboardCompactor(saved)
  grid.setResizing('b')
  const grown = grid.compact([saved[0], { ...saved[1], y: 3, h: 5, w: 2 }, saved[2]], 2)
  assert.deepEqual(
    grown.map(({ y, h }) => [y, h]),
    [
      [8, 4],
      [3, 5],
      [8, 4],
    ]
  )
  assert.ok(!grown[1].static)
  const reversed = grid.compact([grown[0], saved[1], grown[2]], 2)
  assert.deepEqual(layoutSnapshot(reversed), layoutSnapshot(saved))
  grid.setResizing(null)
  assert.deepEqual(layoutSnapshot(dashboardCompactor(grown).compact(grown, 2)), layoutSnapshot(grown))
})

test('top shrink leaves space on reload, and the next bottom resize keeps the new top', () => {
  const saved = [{ i: 'a', x: 0, y: 0, w: 1, h: 4 }]
  const grid = dashboardCompactor(saved)
  grid.setResizing('a')
  const shrunk = grid.compact([{ ...saved[0], y: 1, h: 3 }], 1)
  assert.equal(shrunk[0].y, 1)
  const reloaded = dashboardCompactor(shrunk)
  assert.equal(reloaded.compact(shrunk, 1)[0].y, 1)
  reloaded.setResizing('a')
  const grown = reloaded.compact([{ ...shrunk[0], h: 4 }], 1)
  assert.equal(grown[0].y, 1)
  assert.equal(grown[0].h, 4)
})

test('upper-edge growth and shrink persist through subsequent pointer and keyboard edits', () => {
  const saved = [
    { i: 'above', x: 1, y: 0, w: 1, h: 4 },
    { i: 'target', x: 1, y: 4, w: 1, h: 4 },
    { i: 'other', x: 2, y: 0, w: 1, h: 4 },
    { i: 'below', x: 1, y: 8, w: 1, h: 4 },
  ]
  for (const y of [2, 5]) {
    const grid = dashboardCompactor(saved)
    grid.setResizing('target')
    const edited = grid.compact(
      saved.map((cell) => (cell.i === 'target' ? { ...cell, y, h: 8 - y } : cell)),
      3
    )
    const second = dashboardCompactor(edited)
    second.setResizing('other')
    const pointer = second.compact(
      edited.map((cell) => (cell.i === 'other' ? { ...cell, h: 5 } : cell)),
      3
    )
    const keyboard = adjustWidget(edited, 3, 'other', 'ArrowDown', true)
    const moved = adjustWidget(edited, 4, 'other', 'ArrowRight', false)
    for (const next of [pointer, keyboard]) {
      assert.deepEqual(
        next.map((cell) => cell.y),
        edited.map((cell) => cell.y)
      )
      assert.equal(next[2].h, 5)
    }
    const self = adjustWidget(edited, 3, 'target', 'ArrowUp', true)
    assert.equal(self[1].y, y)
    assert.equal(self[1].h, 7 - y)
    assert.equal(moved[1].y, y)
  }
})

test('removal packs newly empty rows but preserves earlier gaps and allows collisions to displace anchors', () => {
  const saved = [
    { i: 'a', x: 0, y: 0, w: 1, h: 3 },
    { i: 'b', x: 0, y: 3, w: 1, h: 3 },
    { i: 'c', x: 1, y: 1, w: 1, h: 3 },
  ]
  const remaining = compactLayout(saved, saved.slice(1), 2)
  assert.deepEqual(
    remaining.map((cell) => cell.y),
    [0, 1]
  )
  assert.ok(remaining.every((cell) => !cell.static))
  const expanded = adjustWidget(remaining, 2, 'b', 'ArrowRight', true)
  assert.deepEqual(
    expanded.map((cell) => cell.y),
    [0, 3]
  )
  assert.ok(expanded.every((cell) => !cell.static))
})

test('removing a widget closes gaps below it without changing unrelated columns', () => {
  const saved = [
    { i: 'above', x: 0, y: 0, w: 2, h: 4 },
    { i: 'target', x: 1, y: 5, w: 1, h: 3 },
    { i: 'below', x: 1, y: 8, w: 1, h: 4 },
    { i: 'other', x: 2, y: 2, w: 1, h: 4 },
  ]
  const remaining = compactLayout(saved, saved.slice(1), 3)
  assert.deepEqual(
    remaining.map((c) => c.y),
    [0, 3, 2]
  )
})

test('Up fills open space before swapping widgets, including at the top of a column', () => {
  const target = { i: 'target', x: 0, y: 2, w: 1, h: 4 }
  const moved = adjustWidget([target], 1, 'target', 'ArrowUp', false)
  assert.equal(moved[0].y, 0)
  assert.deepEqual(adjustWidget(moved, 1, 'target', 'ArrowUp', false), moved)
  const above = { i: 'above', x: 0, y: 0, w: 1, h: 4 }
  const closed = adjustWidget([above, { ...target, y: 5 }], 1, 'target', 'ArrowUp', false)
  assert.deepEqual(
    closed.map((c) => c.y),
    [0, 4]
  )
})
