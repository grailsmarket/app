import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeAbiParameters, encodeEventTopics, type Address, type PublicClient } from 'viem'
import { REGISTRY_V2_ABI } from '@/constants/web3/abi/RegistryV2'
import { SET_RESOLVER_ROLE, TRANSFER_ADMIN_ROLE } from '@/constants/ens/resolver'
import { readListingRoleHistory } from './listingRoleHistory'

const registry = '0x0000000000000000000000000000000000000001'
const owner = '0x0000000000000000000000000000000000000002'
const alice = '0x0000000000000000000000000000000000000003'
const bob = '0x0000000000000000000000000000000000000004'
const resource = BigInt(123)
const tip = BigInt(25_000_000)
const role = SET_RESOLVER_ROLE
const ownerRoles = TRANSFER_ADMIN_ROLE | role

const change = (block: number, account: Address, bitmap: bigint, scope = resource, logIndex = 0) => ({
  blockNumber: BigInt(block),
  logIndex,
  topics: encodeEventTopics({ abi: REGISTRY_V2_ABI, eventName: 'EACRolesChanged', args: { resource: scope, account } }),
  data: encodeAbiParameters([{ type: 'uint256' }, { type: 'uint256' }], [BigInt(0), bitmap]),
})

function fixture(
  logs: ReturnType<typeof change>[],
  holders: Address[],
  transitions: number[] = [],
  operators: Address[] = []
) {
  const ranges: [bigint, bigint][] = []
  let probes = 0
  const client = {
    async readContract({
      address,
      functionName,
      args,
      blockNumber,
    }: {
      address: Address
      functionName: string
      args: [bigint | Address, Address]
      blockNumber: bigint
    }) {
      assert.equal(address, registry)
      if (functionName === 'getState') {
        probes++
        assert.equal(args[0], resource)
        assert.ok(blockNumber < tip)
        return {
          status: blockNumber >= BigInt(22_000_000) ? 2 : 0,
          tokenId: BigInt(100 + transitions.filter((block) => BigInt(block) <= blockNumber).length),
          resource,
        }
      }
      assert.equal(blockNumber, tip)
      if (functionName === 'isApprovedForAll') {
        assert.equal(args[0], owner)
        return operators.includes(args[1])
      }
      assert.equal(args[0], resource)
      if (functionName === 'roleCount') return ownerRoles + BigInt(holders.length) * role
      assert.equal(functionName, 'roles')
      return args[1] === owner || operators.includes(args[1])
        ? ownerRoles
        : holders.includes(args[1])
          ? role
          : BigInt(0)
    },
    async getLogs({
      address,
      event,
      args,
      fromBlock,
      toBlock,
    }: {
      address: Address
      event: { name: string }
      args: { resource: bigint }
      fromBlock: bigint
      toBlock: bigint
    }) {
      assert.equal(address, registry)
      assert.equal(event.name, 'EACRolesChanged')
      assert.deepEqual(args, { resource })
      assert.ok(fromBlock >= BigInt(0) && toBlock >= fromBlock && toBlock <= tip)
      ranges.push([fromBlock, toBlock])
      return logs.filter((log) => log.blockNumber >= fromBlock && log.blockNumber <= toBlock)
    },
  }
  const read = (signal?: AbortSignal) =>
    readListingRoleHistory(client as unknown as PublicClient, registry, resource, owner, tip, signal)
  return { client, ranges, read, probes: () => probes }
}

test('recent direct grants need one scoped range, ignoring the owner, root, unrelated and revoked roles', async () => {
  const f = fixture(
    [
      change(25_000_000, bob, BigInt(0), resource, 2),
      change(25_000_000, bob, role, resource, 1),
      change(24_999_998, bob, role, BigInt(0)),
      change(24_999_998, bob, role, BigInt(124)),
      change(24_999_997, owner, ownerRoles),
      change(24_999_001, alice, role),
    ],
    [alice]
  )
  assert.deepEqual(
    (await f.read()).map(({ account, bitmap }) => [account, bitmap]),
    [[alice, role]]
  )
  assert.deepEqual(f.ranges, [[BigInt(24_999_001), tip]])
  assert.equal(f.probes(), 0)
})

test('old grants on multiple token versions do not page through millions of registry blocks', async () => {
  const f = fixture(
    [change(22_100_000, alice, role), change(23_300_000, bob, role)],
    [alice, bob],
    [22_100_000, 23_300_000]
  )
  assert.deepEqual((await f.read()).map((item) => item.account).sort(), [alice, bob])
  assert.equal(f.ranges.length, 3)
  assert.ok(f.ranges.every(([from, to]) => to - from < BigInt(1_000)))
  assert.ok(f.probes() <= 34)
})

test('a stale grant with the same role count is checked against the pinned block', async () => {
  const f = fixture(
    [change(22_100_000, alice, role), change(22_500_000, alice, BigInt(0)), change(22_600_000, bob, role)],
    [bob],
    [22_100_000]
  )
  assert.deepEqual(
    (await f.read()).map((item) => item.account),
    [bob]
  )
})

test('an operator with a direct grant only contributes the bits from the events', async () => {
  const f = fixture([change(24_998_999, alice, role)], [alice], [24_998_999], [alice])
  assert.deepEqual(
    (await f.read()).map(({ account, bitmap }) => [account, bitmap]),
    [[alice, role]]
  )
})

test('a provider without archive state can still supply direct role events', async () => {
  const f = fixture([change(24_998_001, bob, role)], [bob])
  const read = f.client.readContract
  f.client.readContract = async (input) => {
    if (input.functionName === 'getState') throw new Error('missing trie node')
    return read(input)
  }
  assert.equal((await f.read())[0].account, bob)
  assert.deepEqual(f.ranges, [
    [BigInt(24_999_001), tip],
    [BigInt(24_998_001), BigInt(24_999_000)],
  ])
})

test('old events cannot be proposed when the assigned account changed and the new logs are missing', async () => {
  const f = fixture([change(24_999_012, alice, role)], [bob])
  await assert.rejects(f.read(), /incomplete role history/)
})

test('missing history never returns a partial list of revocations', async () => {
  const f = fixture([change(25_000_000, alice, role)], [alice, bob])
  await assert.rejects(f.read(), /incomplete role history/)
})

test('range limits split the query, rate limits propagate without retry', async () => {
  const f = fixture([change(25_000_000, alice, role)], [alice])
  const fetch = f.client.getLogs
  let calls = 0
  f.client.getLogs = async (input) => {
    calls++
    if (input.toBlock - input.fromBlock >= BigInt(500)) throw new Error('block range too large')
    return fetch(input)
  }
  assert.equal((await f.read())[0].account, alice)
  assert.equal(calls, 3)
  f.client.getLogs = async () => {
    calls++
    throw new Error('rate limited')
  }
  await assert.rejects(f.read(), /rate limited/)
  assert.equal(calls, 4)
})

test('cancellation interrupts a pending RPC and prevents more work', async () => {
  const f = fixture([], [])
  const controller = new AbortController()
  f.client.getLogs = () => new Promise(() => {})
  const pending = f.read(controller.signal)
  controller.abort(new Error('closed review'))
  await assert.rejects(pending, /closed review/)
  await assert.rejects(f.read(controller.signal), /closed review/)
  assert.equal(f.probes(), 0)
})
