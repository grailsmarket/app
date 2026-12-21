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
