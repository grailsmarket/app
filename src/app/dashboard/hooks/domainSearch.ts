import type { DomainsInstanceConfig } from '@/state/reducers/dashboard/types'

// In a shared dashboard the author supplied the query. A visitor's account
// can generate suggestions only on demand, never during an automatic fetch.
export const dashboardSearchRequests = (
  config: DomainsInstanceConfig | undefined,
  shared: boolean,
  authenticated: boolean,
  debouncedSearch: string
) => {
  const relatedSearch = config?.type === 'ai-search'
  const sharedAI = relatedSearch && shared
  const search = debouncedSearch.trim()
  const searchTerm = relatedSearch ? search.replace(/\.eth$/i, '').trim() : search
  const needsSearch = relatedSearch && searchTerm.length < 2
  const editing = sharedAI && config.filters.search !== debouncedSearch
  const lookup = { relatedSearch, searchTerm, isAuthenticated: authenticated && !sharedAI }
  const generation = sharedAI && authenticated && !editing && !needsSearch ? { ...lookup, isAuthenticated: true } : null

  return { lookup, generation, needsSearch, editing }
}
