import assert from 'node:assert/strict'
import { test } from 'node:test'
import dashboard, {
  addComponent,
  clearDomainFilters,
  hydrateFromServer,
  setDomainFiltersOpen,
  updateComponentConfig,
  updateDomainFilters,
} from '@/state/reducers/dashboard'
import { emptyFilterState } from '@/state/reducers/filters/marketplaceFilters'
import { dashboardSearchRequests } from '../../hooks/domainSearch'
import { dashboardContent } from '../../hooks/dashboardAutoSave'

test('explorer and AI widget settings round-trip independently, including clear and view changes', () => {
  const first = 'widget-1'
  const second = 'widget-2'
  let state = dashboard(undefined, addComponent({ type: 'domains' }))
  state = dashboard(state, addComponent({ type: 'ai-search' }))
  state = dashboard(
    state,
    updateDomainFilters({
      id: first,
      filters: {
        search: 'grail',
        categories: ['999'],
        priceRange: { min: 0.37, max: null },
        sort: 'last_sale_price_asc',
      },
    })
  )
  state = dashboard(state, setDomainFiltersOpen({ id: first, open: true }))
  state = dashboard(state, updateComponentConfig({ id: first, patch: { viewType: 'list' } }))
  state = dashboard(state, updateDomainFilters({ id: second, filters: { search: 'ocean' } }))

  const payload = JSON.parse(JSON.stringify(dashboardContent(state)))
  const restored = dashboard(
    undefined,
    hydrateFromServer({ ...payload, layoutId: 7, name: 'Search', isDefault: true, colOverride: null })
  )
  assert.deepEqual(restored.components, state.components)
  const explorer = restored.components[first]
  assert.equal(explorer.type, 'domains')
  assert.equal(explorer.filters.sort, 'last_sale_price_asc')
  assert.equal(explorer.filters.priceRange.min, 0.37)
  assert.equal(explorer.filtersOpen, true)
  assert.equal(explorer.viewType, 'list')
  const related = restored.components[second]
  assert.equal(related.type, 'ai-search')
  assert.equal(related.filters.search, 'ocean')
  assert.equal(related.filters.sort, null)
  const cleared = dashboard(restored, clearDomainFilters(second))
  const ai = cleared.components[second]
  assert.equal(ai.type, 'ai-search')
  assert.deepEqual(ai.filters, { ...emptyFilterState, aiSearch: true })
  assert.deepEqual(cleared.components[first], state.components[first])
})

test('partial shared filters keep selected values and fill missing controls from marketplace defaults', () => {
  const state = dashboard(undefined, addComponent({ type: 'domains' }))
  const payload = JSON.parse(JSON.stringify(dashboardContent(state)))
  payload.components['widget-1'].filters = {
    market: { Listed: 'yes' },
    type: { Digits: 'only' },
    priceRange: { min: 2 },
  }
  const restored = dashboard(
    undefined,
    hydrateFromServer({ ...payload, layoutId: null, name: 'Shared', isDefault: false, colOverride: null })
  )
  const explorer = restored.components['widget-1']
  assert.equal(explorer.type, 'domains')
  assert.deepEqual(explorer.filters, {
    ...emptyFilterState,
    aiSearch: false,
    market: { ...emptyFilterState.market, Listed: 'yes' },
    type: { ...emptyFilterState.type, Digits: 'only' },
    priceRange: { min: 2, max: null },
  })
})

test('shared AI lookups stay anonymous across sign-in, edits and rerenders', () => {
  const state = dashboard(undefined, addComponent({ type: 'ai-search' }))
  const widget = state.components['widget-1']
  assert.equal(widget.type, 'ai-search')
  const config = { ...widget, filters: { ...widget.filters, search: 'sea & sky' } }

  const guest = dashboardSearchRequests(config, true, false, 'sea & sky')
  assert.equal(guest.lookup.isAuthenticated, false)
  assert.equal(guest.generation, null)

  const preview = dashboardSearchRequests(config, true, true, 'sea & sky')
  assert.deepEqual(preview.lookup, guest.lookup)
  assert.deepEqual(preview.generation, { ...guest.lookup, isAuthenticated: true })
  assert.equal(dashboardSearchRequests(config, true, true, 'previous term').generation, null)
  assert.equal(dashboardSearchRequests(config, true, true, 'sea & sky').lookup.isAuthenticated, false)

  const personal = dashboardSearchRequests(config, false, true, 'sea & sky')
  assert.equal(personal.lookup.isAuthenticated, true)
  assert.equal(personal.generation, null)
  const domains = { ...config, type: 'domains' as const }
  assert.equal(dashboardSearchRequests(domains, true, true, 'sea & sky').lookup.isAuthenticated, true)
})
