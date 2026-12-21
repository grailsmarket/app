import { ens_normalize } from '@adraffy/ens-normalize'
import { isAddress } from 'viem'

// Shared layouts are user-supplied. Only pass valid identifiers into the name
// and profile page components, which use them as URL path segments.
export const resolveLookup = (input: string, allowAddress = false) => {
  const value = input.trim()
  if (!value) return null
  if (allowAddress && isAddress(value, { strict: false })) return value.toLowerCase()
  try {
    const name = ens_normalize(value.includes('.') ? value : `${value}.eth`)
    return name.length <= 4096 ? name : null
  } catch {
    return null
  }
}
