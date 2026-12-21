import { test } from 'node:test'
import assert from 'node:assert/strict'
import { configureStore } from '@reduxjs/toolkit'
import type { DashboardLayoutResponse, DashboardPatch, PublicDashboard } from '@/api/dashboard/types'
import reducer from '@/state/reducers'
import dashboard, { addComponent, hydrateFromServer, updateComponentConfig } from '@/state/reducers/dashboard'
import { WIDGET_LABELS, type DashboardComponentType } from '@/state/reducers/dashboard/types'
import { createPublicDashboardStore } from '../context/PublicDashboardProvider'
import { createAutoSave, dashboardContent } from './dashboardAutoSave'

const initial = dashboard(undefined, addComponent({ type: 'twitter-feed' }))
const layout: DashboardLayoutResponse = {
  ...dashboardContent(initial),
  id: 8,
  name: 'Research',
  position: 0,
  colOverride: null,
  isDefault: true,
  isPublic: false,
  publicSlug: null,
  publishedAt: null,
  viewCount: 0,
  forkCount: 0,
  createdAt: '',
  updatedAt: '',
}
const content = (handle: string) =>
  dashboardContent(
    dashboard(
      initial,
      updateComponentConfig({
        id: 'widget-1',
        patch: { handle },
      })
    )
  )

test('autosave coalesces edits and serializes changes arriving during a save', async () => {
  const calls: DashboardPatch[] = []
  const saved: DashboardLayoutResponse[] = []
  let resume!: () => void
  const deferred = new Promise<void>((resolve) => {
    resume = resolve
  })
  const save = createAutoSave(
    'alice',
    layout,
    {
      update: async (id, patch) => {
        assert.equal(id, layout.id)
        calls.push(patch)
        await deferred
        return { ...layout, ...patch }
      },
    },
    (item) => saved.push(item),
    () => {}
  )
  await save.flush()
  assert.equal(calls.length, 0)
  save.enqueue(content('a'))
  save.enqueue(content('b'))
  const first = save.flush()
  save.enqueue(content('c'))
  const second = save.flush()
  assert.deepEqual(calls, [content('b')])
  resume()
  await Promise.all([first, second])
  assert.deepEqual(calls, [content('b'), content('c')])
  assert.deepEqual(saved, [{ ...layout, ...content('c') }])
  assert.deepEqual(Object.keys(calls[0]).sort(), ['components', 'layouts', 'nextId'])
})

test('failed edits survive a reload only for their account and layout, then clear on retry', async () => {
  const items = new Map<string, string>()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => items.get(key),
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
    },
  })
  try {
    let fail = true
    const make = (owner: string, id = layout.id) =>
      createAutoSave(
        owner,
        { ...layout, id },
        {
          update: async (_, patch) => {
            if (fail) throw new Error('Offline')
            return { ...layout, ...patch }
          },
        },
        () => {},
        () => {}
      )
    const save = make('alice')
    save.enqueue(content('grails'))
    await assert.rejects(save.flush(), /Offline/)
    assert.equal(make('bob').recovered, null)
    assert.equal(make('alice', 9).recovered, null)
    const reloaded = make('alice')
    assert.deepEqual(reloaded.recovered, content('grails'))
    fail = false
    reloaded.enqueue(reloaded.recovered!)
    await reloaded.flush()
    assert.equal(make('alice').recovered, null)
  } finally {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original)
    else Reflect.deleteProperty(globalThis, 'sessionStorage')
  }
})

test('all widget defaults round-trip through JSON, including stale legacy counters and four breakpoints', () => {
  const types = Object.keys(WIDGET_LABELS) as DashboardComponentType[]
  assert.equal(types.length, 23)
  for (const type of types) {
    const state = dashboard(undefined, addComponent({ type }))
    const restored = dashboard(
      undefined,
      hydrateFromServer({
        ...JSON.parse(JSON.stringify(dashboardContent(state))),
        layoutId: 7,
        nextId: 1,
        colOverride: 2,
        isDefault: true,
        name: 'Mine',
      })
    )
    assert.deepEqual(restored.components, state.components)
    assert.equal(restored.isDefault, true)
    assert.equal(restored.colOverride, 2)
    const added = dashboard(restored, addComponent({ type }))
    assert.equal(added.nextId, 3)
    for (const items of Object.values(added.layouts))
      assert.deepEqual(
        items.map((i) => i.i),
        ['widget-1', 'widget-2']
      )
  }
})

test('a public preview cannot mutate personal dashboards, even with matching widget IDs', () => {
  const app = configureStore({ reducer })
  app.dispatch(addComponent({ type: 'twitter-feed' }))
  const before = app.getState().dashboard
  const published: PublicDashboard = {
    ...content('published'),
    name: 'Shared',
    colOverride: null,
    publicSlug: 'abcdefghij',
    updatedAt: '',
    publishedAt: '',
    viewCount: 1,
    forkCount: 0,
    widgetCount: 1,
    widgetTypes: ['twitter-feed'],
    owner: { address: '0x1111111111111111111111111111111111111111' },
  }
  const preview = createPublicDashboardStore(app, published)
  preview.dispatch(updateComponentConfig({ id: 'widget-1', patch: { handle: 'preview' } }))
  assert.deepEqual(preview.getState().dashboard.components, content('preview').components)
  assert.deepEqual(published.components, content('published').components)
  assert.equal(app.getState().dashboard, before)
})
