import assert from 'node:assert/strict'
import { test } from 'node:test'
import { adjustWidget, gridBreakpoint, layoutSnapshot } from './gridLayout'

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
