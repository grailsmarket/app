import { isAddress } from 'viem'
import { resolveLookup } from './resolveLookup'

// Older dashboards offered two filters for the same registration event.
export const activityEventTypes = (types: string[]) =>
  Array.from(new Set(types.map((type) => (type === 'registration' ? 'mint' : type))))

// A cleared filter is an intentional change. Incomplete addresses and ENS
// labels must stay in the input, outside the autosaved dashboard.
export const commentAuthorLookup = (input: string) => {
  const value = input.trim()
  if (!value) return ''
  if (isAddress(value, { strict: false })) return value.toLowerCase()
  return value.includes('.') ? resolveLookup(value) : null
}

export const resolvedCommentAuthor = (input: string | null, lookup: string, address?: string) => {
  if (!input) return undefined
  if (isAddress(input)) return input
  return input === lookup && address && isAddress(address, { strict: false }) ? address : undefined
}
