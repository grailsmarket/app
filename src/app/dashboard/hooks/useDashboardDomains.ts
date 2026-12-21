import { useMemo } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { fetchDomains, RelatedSearchAuthError } from '@/api/domains/fetchDomains'
import { DEFAULT_FETCH_LIMIT } from '@/constants/api'
import { useUserContext } from '@/context/user'
import { useDebounce } from '@/hooks/useDebounce'
import type { DomainsInstanceConfig } from '@/state/reducers/dashboard/types'
import { dashboardSearchRequests } from './domainSearch'

export const useDashboardDomains = (instanceId: string, shared: boolean, config?: DomainsInstanceConfig) => {
  const { userAddress, authStatus } = useUserContext()
  const viewer = authStatus === 'authenticated' ? userAddress : null
  const filters = config?.filters
  const debouncedSearch = useDebounce(filters?.search ?? '', 500)
  const { lookup, generation, needsSearch, editing } = dashboardSearchRequests(
    config,
    shared,
    !!viewer,
    debouncedSearch
  )
  const client = useQueryClient()

  // Include the viewer and the preview mode so a private widget cannot
  // supply the fetch function or data for a shared widget with the same ID.
  const queryKey = [
    'dashboard',
    'domains',
    shared,
    viewer,
    instanceId,
    config?.type,
    { ...filters, search: lookup.searchTerm },
  ]
  const { data, isLoading, error, refetch, isFetchingNextPage, hasNextPage, fetchNextPage } = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => {
      if (!filters) throw new Error('Missing dashboard filters')
      return fetchDomains({
        ...lookup,
        filters,
        pageParam,
        limit: DEFAULT_FETCH_LIMIT,
        throwOnError: true,
        signal,
      })
    },
    getNextPageParam: (lastPage) => (lastPage.hasNextPage ? lastPage.nextPageParam : undefined),
    initialPageParam: 1,
    enabled: !!filters && !needsSearch && !editing,
    retry: false,
  })

  // Keep the authenticated request separate from the query. Refetching,
  // pagination and subsequent edits must always return to an anonymous lookup.
  const mutation = useMutation({
    mutationKey: queryKey,
    mutationFn: fetchDomains,
    networkMode: 'always',
    retry: false,
  })
  const cacheMiss = !editing && error instanceof RelatedSearchAuthError
  const generate =
    cacheMiss && generation && filters
      ? () => {
          if (mutation.isPending) return
          mutation.mutate(
            { ...generation, filters, pageParam: 1, limit: DEFAULT_FETCH_LIMIT, throwOnError: true },
            { onSuccess: (page) => client.setQueryData(queryKey, { pages: [page], pageParams: [1] }) }
          )
        }
      : undefined

  const domains = useMemo(() => data?.pages.flatMap((page) => page.domains) ?? [], [data])
  return {
    domains,
    needsSearch,
    needsSignIn: cacheMiss && !viewer,
    generate,
    generating: mutation.isPending,
    generationFailed: mutation.isError,
    isLoading: isLoading || editing,
    isError: !!error && !editing,
    refetch,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  }
}
