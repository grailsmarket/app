import { DomainListingType } from '@/types/domains'
import { ETH_ADDRESS, TOKEN_DECIMALS, USDC_ADDRESS, WETH_ADDRESS } from '@/constants/web3/tokens'

const ETH_LIKE_ADDRESSES = [ETH_ADDRESS, WETH_ADDRESS].map((address) => address?.toLowerCase())

/**
 * A listing's price in ETH. `price` is in the currency's smallest unit (18 decimals for ETH/WETH,
 * 6 for USDC), so raw prices in different currencies can't be compared: $300 USDC is 3e8, below
 * 0.003 ETH at 3e15. USDC converts at `ethPrice` (USD per ETH). null for other currencies.
 */
export const listingPriceInEth = (
  listing: Pick<DomainListingType, 'price' | 'currency_address'>,
  ethPrice: number
): number | null => {
  const currency = listing.currency_address?.toLowerCase() || ''
  const amount = Number(listing.price)
  if (!currency || ETH_LIKE_ADDRESSES.includes(currency)) return amount / 10 ** TOKEN_DECIMALS.ETH
  if (currency === USDC_ADDRESS.toLowerCase()) return amount / 10 ** TOKEN_DECIMALS.USDC / ethPrice
  return null
}

/**
 * Sort comparator for a name's listings, cheapest first, the order the API returns them in:
 * by price in ETH, then Grails listings before others at the same price. Listings in other
 * currencies go last. Ties keep their order, which from the API is newest first.
 */
export const compareListingsByPrice =
  (ethPrice: number) =>
  (a: DomainListingType, b: DomainListingType): number => {
    const priceA = listingPriceInEth(a, ethPrice)
    const priceB = listingPriceInEth(b, ethPrice)
    if (priceA !== priceB) {
      if (priceA === null) return 1
      if (priceB === null) return -1
      return priceA - priceB
    }
    if (a.source === 'grails' && b.source !== 'grails') return -1
    if (b.source === 'grails' && a.source !== 'grails') return 1
    return 0
  }
