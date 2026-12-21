import { useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { fetchDomains, RelatedSearchAuthError } from '@/api/domains/fetchDomains'
import { DEFAULT_FETCH_LIMIT } from '@/constants/api'
import { useUserContext } from '@/context/user'
import { useDebounce } from '@/hooks/useDebounce'
import type { DomainsInstanceConfig } from '@/state/reducers/dashboard/types'

export const useDashboardDomains = (instanceId: string, config?: DomainsInstanceConfig) => {
  const { userAddress, authStatus } = useUserContext()
  const viewer = authStatus === 'authenticated' ? userAddress : null
  const filters = config?.filters
  const relatedSearch = config?.type === 'ai-search'
  const search = useDebounce(filters?.search ?? '', 500).trim()
  const searchTerm = relatedSearch ? search.replace(/\.eth$/i, '').trim() : search
  const needsSearch = relatedSearch && searchTerm.length < 2

  const { data, isLoading, error, refetch, isFetchingNextPage, hasNextPage, fetchNextPage } = useInfiniteQuery({
    // The raw input changes on every keystroke. Only query the debounced value.
    queryKey: ['dashboard', 'domains', viewer, instanceId, config?.type, { ...filters, search: searchTerm }],
    queryFn: ({ pageParam, signal }) => {
      if (!filters) throw new Error('Missing dashboard filters')
      return fetchDomains({
        searchTerm,
        filters,
        pageParam,
        limit: DEFAULT_FETCH_LIMIT,
        relatedSearch,
        isAuthenticated: !!viewer,
        throwOnError: true,
        signal,
      })
    },
    getNextPageParam: (lastPage) => (lastPage.hasNextPage ? lastPage.nextPageParam : undefined),
    initialPageParam: 1,
    enabled: !!filters && !needsSearch,
    retry: false,
  })

  const domains = useMemo(() => data?.pages.flatMap((page) => page.domains) ?? [], [data])
  const needsSignIn = error instanceof RelatedSearchAuthError && !viewer
  return {
    domains,
    needsSearch,
    needsSignIn,
    isLoading,
    isError: !!error,
    refetch,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  }
}
