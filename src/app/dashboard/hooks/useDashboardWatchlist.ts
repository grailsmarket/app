import { useInfiniteQuery } from '@tanstack/react-query'
import { getWatchlist } from '@/api/watchlist/getWatchlist'
import { DEFAULT_FETCH_LIMIT } from '@/constants/api'
import { useUserContext } from '@/context/user'
import { emptyFilterState } from '@/state/reducers/filters/watchlistFilters'

// Both widgets need the complete, unfiltered count regardless of which profile
// the user previously viewed or how many pages of names have loaded.
export const useDashboardWatchlist = () => {
  const { userAddress, authStatus } = useUserContext()
  return useInfiniteQuery({
    queryKey: ['dashboard', 'watchlist', userAddress],
    queryFn: ({ pageParam }) =>
      getWatchlist({ limit: DEFAULT_FETCH_LIMIT, pageParam, filters: emptyFilterState, searchTerm: '' }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => (lastPage.hasNextPage ? lastPage.nextPageParam : undefined),
    enabled: authStatus === 'authenticated' && !!userAddress,
  })
}
