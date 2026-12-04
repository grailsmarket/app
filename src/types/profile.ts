import { Address } from 'viem'

export type ProfileActivityEventType =
  | 'registration'
  | 'sale'
  | 'offer'
  | 'listed'
  | 'offer_made'
  | 'bought'
  | 'sold'
  | 'offer_accepted'
  | 'offer_cancelled'
  | 'listing_cancelled'
  | 'mint'
  | 'sent'
  | 'received'
  | 'renewal'
  | 'migrated'

export type ActivityType = {
  id: number
  name: string
  ens_name_id: number
  version: number
  event_type: ProfileActivityEventType
  actor_address: Address | null
  counterparty_address: Address | null
  platform: string
  chain_id: number
  price_wei: string
  currency_address: Address | null
  transaction_hash: string | null
  block_number: number | null
  created_at: string
  price: string | null
  token_id: string
  clubs: string[]
  metadata: Record<string, unknown>
}

export type ENSAccount = { id: Address }

export type SearchENSProfile = {
  name: string
  resolvedAddress: ENSAccount | null
  registrant: ENSAccount | null
}

export type SearchENSProfilesResults = {
  domains: SearchENSProfile[]
}

export type AnniversaryNftStatus = 'minted' | 'dismissed'
