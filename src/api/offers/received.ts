import { API_URL } from '@/constants/api'
import { APIResponseType, PaginationType } from '@/types/api'
import { DomainOfferType } from '@/types/domains'
import { NameFilters } from '@/types/filters/name'
import { buildQueryParamString } from '@/utils/api/buildQueryParamString'
import { authFetch } from '../authFetch'

interface FetchReceivedOffersOptions {
  limit: number
  pageParam: number
  filters: NameFilters
  ownerAddress: string
  searchTerm: string
}
const fetchReceivedOffers = async ({
  limit,
  pageParam,
  // filters,
  ownerAddress,
  // searchTerm,
}: FetchReceivedOffersOptions) => {
  const paramString = buildQueryParamString({
    limit,
    page: pageParam,
    // q: searchTerm?.length > 0 ? searchTerm.replace('.eth', '') : '',
    // 'filters[expiringWithinDays]': filters.status.includes('Expiring Soon') ? true : false,
    // 'filters[hasNumbers]': filters.type.includes('Numbers') ? true : false,
    // 'filters[hasEmojis]': filters.type.includes('Emojis') ? true : false,
    // sortBy: filters.sort?.replace('_desc', '').replace('_asc', ''),
  })

  // Authenticated so the buyer and the name owner also get private offers
  const res = await authFetch(`${API_URL}/offers/owner/${ownerAddress}?status=pending&${paramString}`)

  const data = (await res.json()) as APIResponseType<{
    offers: DomainOfferType[]
    pagination: PaginationType
  }>
  return {
    offers: data.data.offers,
    total: data.data.pagination.total,
    nextPageParam: data.data.pagination.page,
    hasNextPage: data.data.pagination.hasNext,
  }
}

export default fetchReceivedOffers
