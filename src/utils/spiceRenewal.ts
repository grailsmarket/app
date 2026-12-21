import type { BuildActionCallsContext } from '@spicenet-io/spiceflow-ui'
import {
  type Address,
  encodeFunctionData,
  erc20Abi,
  isAddress,
  isAddressEqual,
  labelhash,
  namehash,
  pad,
  parseEventLogs,
  type TransactionReceipt,
  zeroAddress,
} from 'viem'
import { BaseRegistrarAbi } from '@/constants/web3/abi/BaseRegistrar'
import { BULK_REGISTRAR_ABI } from '@/constants/web3/abi/BulkRegistrar'
import { NAME_WRAPPER_ABI } from '@/constants/web3/abi/NameWrapper'
import { REGISTRY_V2_ABI } from '@/constants/web3/abi/RegistryV2'
import { RENEWER_V1_ABI } from '@/constants/web3/abi/ensRenewerV1'
import type useExtendDomains from '@/hooks/registrar/useExtendDomains'
import { config } from '@/lib/config'
import type { RenewalEntry } from '@/types/renewal'
import { getFailedRenewalIndices } from './renewal'

type Client = ReturnType<typeof useExtendDomains>['publicClient']
export type RenewalOrder = {
  entry: RenewalEntry
  payer: Address
  total: bigint
  v1Bitmap: readonly bigint[]
}

const usdc = config.usdcAddress
const referrer = () => pad(config.ensReferrerAddress)
const beneficiary = '0x4f2083f5fbede34c2714affb3105539775f7fe64'
const spender = (version: 1 | 2) => (version === 1 ? config.ensV2RenewerV1 : config.ensBulkRegistrar)

const matches = (address: Address, expected: Address) => isAddress(address) && isAddressEqual(address, expected)

export const supportsSpiceRenewal = (entry: RenewalEntry) =>
  config.publicChainId === '1' &&
  entry.version === entry.domain.version &&
  !!entry.domain.owner &&
  isAddress(entry.domain.owner) &&
  isAddress(config.ensReferrerAddress) &&
  !matches(entry.domain.owner, zeroAddress) &&
  entry.currentExpiry > Date.now() / 1000 &&
  matches(usdc, '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48') &&
  matches(config.ensV2Registry, '0xf60aba43e1f7f3dab1186ff03b561401c9df85e2') &&
  (entry.version === 1
    ? matches(config.ensV2RenewerV1, '0x56c447f308f463a01121c41e72b0e7e7557fcb68') &&
      matches(config.ensRegistrar, '0x57f1887a8bf19b14fc0df6fd9b2acc9af147ea85') &&
      matches(config.ensNameWrapper, '0xd4416b13d2b3a9abae7acd5d6c2bbdbe25686401')
    : matches(config.ensBulkRegistrar, '0x438edcb58703dfb2e1d4bb5e54a280e75a95ad90') &&
      matches(config.ensV2Registrar, '0xd6d8369e55c94ae8afa714e6cf7ab5be54d5cc81') &&
      matches(config.ensReferrerAddress, '0x387e4fd48122a6b6fe4717c5351860a43e35c852'))

export function renewalCalls(order: RenewalOrder, executor: Address, amount: bigint, context: BuildActionCallsContext) {
  const { entry, total, v1Bitmap } = order
  const { label, duration, version } = entry
  if (
    !supportsSpiceRenewal(entry) ||
    duration <= BigInt(0) ||
    total <= BigInt(0) ||
    amount !== total ||
    context.chainId !== 1 ||
    !isAddressEqual(context.destinationToken, usdc) ||
    !context.executorAddress ||
    !isAddressEqual(context.executorAddress, executor) ||
    (version === 2 && (v1Bitmap.length !== 1 || v1Bitmap[0] !== BigInt(0)))
  )
    throw new Error('Review the renewal and payment token again.')

  const to = spender(version)
  const data =
    version === 1
      ? encodeFunctionData({
          abi: RENEWER_V1_ABI,
          functionName: 'renewBatch',
          args: [[{ label, duration, referrer: referrer() }], usdc],
        })
      : encodeFunctionData({
          abi: BULK_REGISTRAR_ABI,
          functionName: 'multiRenew',
          args: [[label], [duration], v1Bitmap, usdc, total],
        })
  return [
    {
      to: usdc,
      data: encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [to, total] }),
      value: BigInt(0),
    },
    { to, data, value: BigInt(0) },
  ]
}

// A reserved V1 label has no owner in the new registry. Its legacy expiry can exclude the migration bonus.
async function registration(client: Client, entry: RenewalEntry, blockNumber: bigint) {
  const id = BigInt(labelhash(entry.label))
  const state = await client.readContract({
    abi: REGISTRY_V2_ABI,
    address: config.ensV2Registry,
    functionName: 'getState',
    args: [id],
    blockNumber,
  })
  if (state.status !== entry.version || (entry.version === 1 && !isAddressEqual(state.latestOwner, zeroAddress)))
    throw new Error('The ENS version changed. Refresh the name before extending it.')

  let owner = state.latestOwner
  let expiry = state.expiry
  if (entry.version === 1) {
    const registrar = { abi: BaseRegistrarAbi, address: config.ensRegistrar, args: [id], blockNumber } as const
    ;[owner, expiry] = await Promise.all([
      client.readContract({ ...registrar, functionName: 'ownerOf' }),
      client.readContract({ ...registrar, functionName: 'nameExpires' }),
    ])
    if (isAddressEqual(owner, config.ensNameWrapper)) {
      owner = await client.readContract({
        abi: NAME_WRAPPER_ABI,
        address: config.ensNameWrapper,
        functionName: 'ownerOf',
        args: [BigInt(namehash(entry.label + '.eth'))],
        blockNumber,
      })
    }
  }
  if (!entry.domain.owner || isAddressEqual(owner, zeroAddress) || !isAddressEqual(owner, entry.domain.owner))
    throw new Error('The name owner changed. Refresh the name before extending it.')
  return { expiry, registryExpiry: state.expiry, tokenId: state.tokenId }
}

export async function checkRenewal(
  order: RenewalOrder,
  { publicClient, getRenewalQuote }: ReturnType<typeof useExtendDomains>
) {
  const { entry, total } = order
  const block = await publicClient.getBlock({ blockTag: 'latest' })
  const [state, quote, chainId] = await Promise.all([
    registration(publicClient, entry, block.number),
    getRenewalQuote({ entries: [entry], version: entry.version }, usdc),
    publicClient.getChainId(),
  ])
  const expiry = BigInt(entry.currentExpiry)
  if (
    chainId !== 1 ||
    !supportsSpiceRenewal(entry) ||
    state.expiry <= block.timestamp ||
    (state.expiry !== expiry && state.registryExpiry !== expiry) ||
    total !== quote.total ||
    quote.v1Bitmap.length !== order.v1Bitmap.length ||
    quote.v1Bitmap.some((word, i) => word !== order.v1Bitmap[i])
  )
    throw new Error('Renewal details changed. Go back and review the latest price and expiry.')
  return state
}

export class FailedRenewal extends Error {
  constructor(
    readonly hash: TransactionReceipt['transactionHash'],
    refunded: boolean
  ) {
    super(
      refunded
        ? 'The name was not extended. The registrar returned the renewal USDC to your Spice Flow payment wallet on Ethereum. Network fees still apply.'
        : 'The name was not extended. Check the original transaction and your payment wallet before trying again.'
    )
  }
}

function paymentChecks(order: RenewalOrder, executor: Address, receipt: TransactionReceipt) {
  const { total } = order
  const transfers = parseEventLogs({ abi: erc20Abi, eventName: 'Transfer', logs: receipt.logs })
  const paid = (from: Address, to: Address) =>
    transfers.filter(
      (log) =>
        isAddressEqual(log.address, usdc) &&
        isAddressEqual(log.args.from, from) &&
        isAddressEqual(log.args.to, to) &&
        log.args.value === total
    ).length === 1
  if (receipt.status !== 'success') throw new FailedRenewal(receipt.transactionHash, false)
  if (order.entry.version === 2 && getFailedRenewalIndices(receipt).has(0))
    throw new FailedRenewal(
      receipt.transactionHash,
      paid(executor, config.ensBulkRegistrar) && paid(config.ensBulkRegistrar, executor)
    )
  return paid
}

export async function verifyRenewal(
  client: Client,
  order: RenewalOrder,
  executor: Address,
  receipt: TransactionReceipt
) {
  const { entry, total } = order
  const paid = paymentChecks(order, executor, receipt)
  const v1 = entry.version === 1
  const registrar = v1 ? config.ensV2RenewerV1 : config.ensV2Registrar
  const before = await registration(client, entry, receipt.blockNumber - BigInt(1))
  const events = parseEventLogs({ abi: RENEWER_V1_ABI, eventName: 'NameRenewed', logs: receipt.logs }).filter(
    (log) => isAddressEqual(log.address, registrar) && log.args.label === entry.label
  )
  const renewal = events[0]?.args
  if (
    events.length !== 1 ||
    !renewal ||
    renewal.tokenId !== before.tokenId ||
    renewal.duration !== entry.duration ||
    renewal.newExpiry !== before.registryExpiry + entry.duration ||
    renewal.amount !== total ||
    renewal.referrer.toLowerCase() !== referrer().toLowerCase() ||
    !isAddressEqual(renewal.paymentToken, usdc)
  )
    throw new Error('Could not verify the renewal event.')
  if (
    v1
      ? !paid(executor, beneficiary)
      : !paid(executor, config.ensBulkRegistrar) || !paid(config.ensBulkRegistrar, beneficiary)
  )
    throw new Error('Could not verify the USDC renewal payment.')
  const after = await registration(client, entry, receipt.blockNumber)
  if (
    (before.expiry !== BigInt(entry.currentExpiry) && before.registryExpiry !== BigInt(entry.currentExpiry)) ||
    after.tokenId !== before.tokenId ||
    after.expiry !== before.expiry + entry.duration ||
    after.registryExpiry !== before.registryExpiry + entry.duration
  )
    throw new Error('Could not verify the new expiry. Check the transaction before continuing.')
}
