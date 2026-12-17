import { API_URL } from '@/constants/api'
import { APIResponseType } from '@/types/api'
import { DomainOfferType } from '@/types/domains'
import { normalizeName } from '@/lib/ens'
import { authFetch } from '../authFetch'
import { Address } from 'viem'

interface FetchNameOffersProps {
  name: string
  viewer?: Address | null
}

export const fetchNameOffers = async ({ name, viewer }: FetchNameOffersProps) => {
  const fetchFunc = !!viewer ? authFetch : fetch
  const response = await fetchFunc(`${API_URL}/offers/name/${normalizeName(name)}`)
  const data = (await response.json()) as APIResponseType<{
    offers: DomainOfferType[]
  }>
  return data.data.offers
}
