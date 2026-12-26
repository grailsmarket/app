import { BaseError, ContractFunctionZeroDataError, getAbiItem, type Address, type Log, type PublicClient } from 'viem'
import { REGISTRY_V2_ABI } from '@/constants/web3/abi/RegistryV2'
import { readLogs } from '@/utils/records/v2Resolver'
import { type RoleAssignment, roleAssignmentsFromLogs, withRoleDiscoveryTimeout } from '@/utils/records/v2Roles'

const roleEvent = getAbiItem({ abi: REGISTRY_V2_ABI, name: 'EACRolesChanged' })
const windowSize = BigInt(1_000)

/** Find direct grants to other accounts on one registration, pinned to the transfer check. */
export const readListingRoleHistory = (
  client: PublicClient,
  contract: Address,
  resource: bigint,
  owner: Address,
  blockNumber: bigint,
  signal?: AbortSignal
) =>
  withRoleDiscoveryTimeout(async (deadline) => {
    if (!resource) throw new Error('Cannot check listing roles without a registered name.')
    const registry = { address: contract, abi: REGISTRY_V2_ABI } as const
    const fetchLogs = (from: bigint, to: bigint) =>
      readLogs(client, contract, from, to, deadline, (fromBlock, toBlock) =>
        client.getLogs<typeof roleEvent>({
          address: contract,
          event: roleEvent,
          args: { resource },
          fromBlock,
          toBlock,
        })
      )

    // An owner's own roles are direct. Each nibble in roleCount counts holders of one role.
    const recent = blockNumber >= windowSize ? blockNumber - windowSize + BigInt(1) : BigInt(0)
    const [expected, ownerRoles, logs] = await Promise.all([
      client.readContract({ ...registry, functionName: 'roleCount', args: [resource], blockNumber }),
      client.readContract({ ...registry, functionName: 'roles', args: [resource, owner], blockNumber }),
      fetchLogs(recent, blockNumber),
    ])
    const complete = (events: Log[]) => {
      const others = roleAssignmentsFromLogs(events, 'name', resource).filter(
        (item) => item.resource === resource && item.account.toLowerCase() !== owner.toLowerCase()
      )
      return others.reduce((sum, item) => sum + item.bitmap, ownerRoles) === expected ? others : undefined
    }
    // Never use roles() to construct a removal. It can include inherited operator access.
    // Even when the totals match, a truncated response could have omitted a holder change.
    const verified = async (found: RoleAssignment[], contiguous: boolean) => {
      deadline.throwIfAborted()
      const valid = await Promise.all(
        found.map(async ({ account, bitmap }) => {
          const [roles, operator] = await Promise.all([
            client.readContract({ ...registry, functionName: 'roles', args: [resource, account], blockNumber }),
            client.readContract({ ...registry, functionName: 'isApprovedForAll', args: [owner, account], blockNumber }),
          ])
          return operator ? contiguous && roles === (bitmap | ownerRoles) : roles === bitmap
        })
      )
      return valid.every(Boolean)
    }

    const current = complete(logs)
    if (current && (await verified(current, true))) return current

    // Grants and revocations that affect transferability regenerate the token. Locate those
    // transitions by binary search instead of paging through every empty 1,000-block range.
    let pruned = false
    const stateAt = async (block: bigint) => {
      deadline.throwIfAborted()
      try {
        const state = await client.readContract({
          ...registry,
          functionName: 'getState',
          args: [resource],
          blockNumber: block,
        })
        return state.status === 2 && state.resource === resource ? state.tokenId : undefined
      } catch (error) {
        // A probe before the registry was deployed returns no contract data.
        if (error instanceof BaseError && error.walk((cause) => cause instanceof ContractFunctionZeroDataError)) return
        // Some providers retain events but prune historical contract state.
        if (/missing trie node|historical state.*(unavailable|not available)|state (is )?pruned/i.test(String(error))) {
          pruned = true
          return
        }
        throw error
      }
    }

    const candidates = [...logs]
    let end = recent
    while (end > BigInt(0)) {
      let high = end - BigInt(1)
      const tokenId = await stateAt(high)
      if (tokenId === undefined) break
      let low = BigInt(0)
      while (high - low >= windowSize) {
        const mid = (low + high) / BigInt(2)
        if ((await stateAt(mid)) === tokenId) high = mid
        else low = mid + BigInt(1)
      }
      candidates.push(...(await fetchLogs(low, high)))
      end = low
      const found = complete(candidates)
      if (!found) continue
      if (await verified(found, false)) return found
      break
    }

    // When the hints are inconclusive, expand a contiguous history newest first. Only the
    // requested resource is included, even on providers without historical state.
    if (pruned) end = BigInt(0)
    let cursor = recent
    for (let span = windowSize; cursor > end; span *= BigInt(2)) {
      const from = cursor - span < end ? end : cursor - span
      logs.push(...(await fetchLogs(from, cursor - BigInt(1))))
      cursor = from
      const found = complete(logs)
      if (found && (await verified(found, true))) return found
    }
    throw new Error('The RPC returned incomplete role history.')
  }, signal)
