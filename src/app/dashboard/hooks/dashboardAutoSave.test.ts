import { test } from 'node:test'
import assert from 'node:assert/strict'
import { configureStore } from '@reduxjs/toolkit'
import type { DashboardLayoutResponse, DashboardPatch, PublicDashboard } from '@/api/dashboard/types'
import { serializeDashboard } from '@/api/dashboard/serialize'
import { DashboardRevisionConflict } from '@/api/dashboard/types'
import reducer from '@/state/reducers'
import dashboard, {
  addComponent,
  hydrateFromServer,
  updateComponentConfig,
  clearDomainFilters,
  updateDomainFilters,
  hasCustomSettings,
} from '@/state/reducers/dashboard'
import { WIDGET_CATEGORIES } from '@/state/reducers/dashboard/types'
import { createPublicDashboardStore } from '../context/PublicDashboardProvider'
import { createAutoSave, dashboardContent } from './dashboardAutoSave'

const initial = dashboard(undefined, addComponent({ type: 'category-holders' }))
const layout: DashboardLayoutResponse = {
  ...dashboardContent(initial),
  id: 8,
  revision: 1,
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
const content = (category: string) =>
  dashboardContent(
    dashboard(
      initial,
      updateComponentConfig({
        id: 'widget-1',
        patch: { category },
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
        const { expectedRevision, ...fields } = patch
        return { ...layout, ...fields, revision: expectedRevision + 1 }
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
  assert.deepEqual(calls, [{ ...content('b'), expectedRevision: 1 }])
  resume()
  await Promise.all([first, second])
  assert.deepEqual(calls, [
    { ...content('b'), expectedRevision: 1 },
    { ...content('c'), expectedRevision: 2 },
  ])
  assert.deepEqual(saved, [
    { ...layout, ...content('b'), revision: 2 },
    { ...layout, ...content('c'), revision: 3 },
  ])
})

test('publication, ordering, unpublishing and content share one server revision', async () => {
  let server = layout
  const calls: DashboardPatch[] = []
  const save = createAutoSave(
    'alice',
    layout,
    {
      update: async (_, { expectedRevision, ...fields }) => {
        assert.equal(expectedRevision, server.revision)
        calls.push(fields)
        server = { ...server, ...fields, revision: expectedRevision + 1 }
        return server
      },
    },
    () => {},
    () => {}
  )
  await save.update({ isPublic: true })
  await save.update({ position: 2 })
  save.enqueue(content('public'))
  const inFlight = save.flush()
  save.enqueue(content('private'))
  await save.update({ isPublic: false })
  await inFlight
  await save.flush()
  assert.deepEqual(calls, [
    { isPublic: true },
    { position: 2 },
    content('public'),
    { isPublic: false },
    content('private'),
  ])
  assert.equal(server.revision, 6)
})

test('a stale private tab cannot publish edits or retry over a newer version, even after reload', async () => {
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
    let attempts = 0
    const statuses: string[] = []
    const make = (current: DashboardLayoutResponse) =>
      createAutoSave(
        'alice',
        current,
        {
          update: async (_, patch) => {
            attempts++
            assert.equal(patch.expectedRevision, 1)
            throw new DashboardRevisionConflict()
          },
        },
        () => assert.fail('Unexpected save'),
        (status) => statuses.push(status)
      )
    const stale = make(layout)
    stale.enqueue(content('private'))
    await assert.rejects(stale.flush(), DashboardRevisionConflict)
    assert.equal(statuses.at(-1), 'conflict')
    stale.enqueue(content('ignored'))
    await assert.rejects(stale.flush(), DashboardRevisionConflict)
    await assert.rejects(stale.update({ isPublic: true }), DashboardRevisionConflict)
    const published = { ...layout, isPublic: true, revision: 2, ...content('published') }
    const reloaded = make(published)
    assert.equal(reloaded.recovered, null)
    assert.deepEqual(reloaded.getDraft(), {
      ...content('private'),
      name: layout.name,
      colOverride: null,
      isDefault: false,
    })
    await assert.rejects(reloaded.flush(), DashboardRevisionConflict)
    assert.equal(attempts, 1)
    reloaded.discard()
    assert.equal(make(published).getDraft(), undefined)

    // Unknown versions from the previous client must not rebase either.
    items.set('dashboard:alice:pending:8', JSON.stringify(content('legacy')))
    const legacy = make(published)
    assert.equal(legacy.recovered, null)
    assert.deepEqual(legacy.getDraft()?.components, content('legacy').components)
    legacy.discard()
    // A successful keepalive write can complete after the old page unloads.
    items.set(
      'dashboard:alice:pending:8',
      JSON.stringify({
        revision: 1,
        payload: { ...content('published'), name: layout.name, colOverride: null, isDefault: false },
      })
    )
    assert.equal(make(published).getDraft(), undefined)
    assert.equal(items.size, 0)
    await assert.rejects(make(layout).update({ name: 'Renamed' }), DashboardRevisionConflict)
    assert.equal(make(published).getDraft()?.name, 'Renamed')
  } finally {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original)
    else Reflect.deleteProperty(globalThis, 'sessionStorage')
  }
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
  const types = WIDGET_CATEGORIES.flatMap(({ items }) => items)
  assert.equal(new Set(types).size, 20)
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

test('Premium resets to its own defaults and category ranking requires one category', () => {
  const id = 'widget-1'
  const state = dashboard(undefined, addComponent({ type: 'premium' }))
  const config = state.components[id]
  assert.equal(config.type, 'premium')
  assert.deepEqual(config.filters.status, ['Premium'])
  assert.equal(config.filters.sort, 'expiry_date_desc')
  assert.equal(hasCustomSettings(config), false)
  const ranked = dashboard(state, updateDomainFilters({ id, filters: { categories: ['999'], sort: 'ranking_asc' } }))
  const item = ranked.components[id]
  assert.equal(item.type, 'premium')
  assert.equal(item.filters.sort, 'ranking_asc')
  for (const categories of [[], ['999', '10k_club']]) {
    const changed = dashboard(ranked, updateDomainFilters({ id, filters: { categories } }))
    const next = changed.components[id]
    assert.equal(next.type, 'premium')
    assert.equal(next.filters.sort, null)
    const stale = { ...item, filters: { ...item.filters, categories } }
    const restored = dashboard(undefined, hydrateFromServer({ ...ranked, components: { [id]: stale } }))
    assert.deepEqual(restored.components[id], next)
  }
  assert.deepEqual(dashboard(ranked, clearDomainFilters(id)).components[id], config)
})

test('dashboard and widget names survive repeated JSON saves and copies without becoming markup or HTML entities', () => {
  const name = 'Tom & Jerry <b>“test”</b> 🐈'
  const state = dashboard(undefined, addComponent({ type: 'sales-floor-chart' }))
  const edited = dashboard(
    state,
    updateComponentConfig({ id: 'widget-1', patch: { name, category: '999', period: '30d' } })
  )
  const payload = { ...dashboardContent(edited), name }
  const body = serializeDashboard(payload)
  assert.doesNotMatch(body, /[<>&]/)
  assert.deepEqual(JSON.parse(serializeDashboard(JSON.parse(body))), payload)
  assert.deepEqual(JSON.parse(serializeDashboard(payload, 2)), payload)
})

test('a public preview cannot mutate personal dashboards, even with matching widget IDs', () => {
  const app = configureStore({ reducer })
  app.dispatch(addComponent({ type: 'category-holders' }))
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
    widgetTypes: ['category-holders'],
    owner: { address: '0x1111111111111111111111111111111111111111' },
  }
  const preview = createPublicDashboardStore(app, published)
  preview.dispatch(updateComponentConfig({ id: 'widget-1', patch: { category: 'preview' } }))
  assert.deepEqual(preview.getState().dashboard.components, content('preview').components)
  assert.deepEqual(published.components, content('published').components)
  assert.equal(app.getState().dashboard, before)
})
