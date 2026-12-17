import { Address } from 'viem'
import fetchReceivedOffers from '@/api/offers/received'
import { DEFAULT_FETCH_LIMIT } from '@/constants/api'
import { useDebounce } from '@/hooks/useDebounce'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useUserContext } from '@/context/user'
import { useFilterRouter } from '@/hooks/filters/useFilterRouter'

type UseReceivedOffersOptions = {
  enabled?: boolean
  limit?: number
}

export const useReceivedOffers = (user: Address | undefined, options: UseReceivedOffersOptions = {}) => {
  // Private offers are returned only to their buyer and the name owner: refetch on sign-in/out
  const { userAddress, authStatus } = useUserContext()
  const offersViewer = authStatus === 'authenticated' ? userAddress : null
  const { enabled = true, limit = DEFAULT_FETCH_LIMIT } = options
  const {
    selectors: { filters },
  } = useFilterRouter()
  const debouncedSearch = useDebounce(filters.search, 500)

  const {
    data: receivedOffers,
    isLoading: isReceivedOffersLoading,
    isFetchingNextPage: isReceivedOffersFetchingNextPage,
    fetchNextPage: fetchMoreReceivedOffers,
    hasNextPage: hasMoreReceivedOffers,
  } = useInfiniteQuery({
    queryKey: [
      'profile',
      'received_offers',
      user,
      offersViewer,
      debouncedSearch,
      filters.length,
      filters.priceRange,
      filters.type,
      filters.status,
      filters.sort,
      limit,
      filters.length,
      filters.textMatch,
      filters.market,
    ],
    queryFn: async ({ pageParam = 1 }) => {
      if (!user)
        return {
          offers: [],
          total: 0,
          nextPageParam: pageParam,
          hasNextPage: false,
        }

      const response = await fetchReceivedOffers({
        limit,
        pageParam,
        filters,
        searchTerm: debouncedSearch,
        ownerAddress: user,
        viewer: offersViewer,
      })

      return {
        offers: response.offers,
        total: response.total,
        nextPageParam: response.nextPageParam,
        hasNextPage: response.hasNextPage,
      }
    },
    getNextPageParam: (lastPage) => (lastPage.hasNextPage ? lastPage.nextPageParam : undefined),
    initialPageParam: 1,
    enabled: enabled && !!user,
  })

  const totalReceivedOffers = receivedOffers?.pages[0]?.total || 0

  return {
    receivedOffers,
    isReceivedOffersLoading,
    isReceivedOffersFetchingNextPage,
    fetchMoreReceivedOffers,
    hasMoreReceivedOffers,
    totalReceivedOffers,
  }
}
