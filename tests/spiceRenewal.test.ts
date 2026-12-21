// Run with bun --env-file=.env.example test tests/spiceRenewal.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  type Address,
  getAddress,
  decodeFunctionData,
  encodeAbiParameters,
  encodeEventTopics,
  erc20Abi,
  pad,
  type TransactionReceipt,
  zeroAddress,
} from 'viem'
import { generateEmptyName } from '@/utils/generateEmptyName'
import { config } from '@/lib/config'
import { RENEWER_V1_ABI } from '@/constants/web3/abi/ensRenewerV1'
import { BULK_REGISTRAR_ABI } from '@/constants/web3/abi/BulkRegistrar'
import {
  checkRenewal,
  FailedRenewal,
  supportsSpiceRenewal,
  renewalCalls,
  verifyRenewal,
  type RenewalOrder,
} from '@/utils/spiceRenewal'

const payer = '0x1111111111111111111111111111111111111111'
const executor = '0x2222222222222222222222222222222222222222'
const owner = '0x3333333333333333333333333333333333333333'
const beneficiary = '0x4f2083f5fbede34c2714affb3105539775f7fe64'
const total = BigInt(21918)
const duration = BigInt(86400)
const currentExpiry = 2000000000
const tokenId = BigInt(42)
const label = 'example'
const referrer = pad(config.ensReferrerAddress)
const usdc = config.usdcAddress
const context = { chainId: 1, executorAddress: executor, userAddress: executor, destinationToken: usdc } as const

function fixture(version: 1 | 2) {
  const v1 = version === 1
  const v1Bitmap = v1 ? [] : [BigInt(0)]
  const domain = { ...generateEmptyName(label + '.eth', tokenId.toString()), owner: owner as Address, version }
  const order: RenewalOrder = { entry: { label, domain, version, duration, currentExpiry }, payer, total, v1Bitmap }
  const expiry = BigInt(currentExpiry) + (v1 ? BigInt(3600) : BigInt(0))
  const state = { status: version, latestOwner: v1 ? zeroAddress : owner, tokenId, expiry }
  const publicClient = {
    getBlock: async () => ({ number: BigInt(1), timestamp: BigInt(currentExpiry - 1) }),
    getChainId: async () => 1,
    readContract: async ({ functionName, blockNumber }: { functionName: string; blockNumber: bigint }) => {
      const delta = blockNumber === BigInt(2) ? duration : BigInt(0)
      if (functionName === 'getState') return { ...state, expiry: state.expiry + delta }
      if (v1 && functionName === 'ownerOf') return owner
      if (v1 && functionName === 'nameExpires') return BigInt(currentExpiry) + delta
      throw new Error(functionName)
    },
  }
  const quote = { total, v1Bitmap }
  const host = { publicClient, getRenewalQuote: async () => quote } as unknown as Parameters<typeof checkRenewal>[1]
  const transfer = (from: Address, to: Address) => ({
    address: usdc,
    topics: encodeEventTopics({ abi: erc20Abi, eventName: 'Transfer', args: { from, to } }),
    data: encodeAbiParameters([{ type: 'uint256' }], [total]),
  })
  const renewal = {
    address: v1 ? config.ensV2RenewerV1 : config.ensV2Registrar,
    topics: encodeEventTopics({ abi: RENEWER_V1_ABI, eventName: 'NameRenewed', args: { tokenId, referrer } }),
    data: encodeAbiParameters(
      [{ type: 'string' }, { type: 'uint64' }, { type: 'uint64' }, { type: 'address' }, { type: 'uint256' }],
      [label, duration, expiry + duration, usdc, total]
    ),
  }
  const receipt = {
    status: 'success',
    blockNumber: BigInt(2),
    logs: [
      renewal,
      ...(v1
        ? [transfer(executor, beneficiary)]
        : [transfer(executor, config.ensBulkRegistrar), transfer(config.ensBulkRegistrar, beneficiary)]),
    ],
  } as unknown as TransactionReceipt
  return { order, host, receipt, quote, state, transfer }
}

for (const version of [1, 2] as const) {
  test('V' + version + ' approves exact USDC and extends only the quoted label', async () => {
    const { order, host, receipt } = fixture(version)
    const [approval, action] = renewalCalls(order, executor, total, context)
    assert.equal(approval.to, usdc)
    assert.equal(action.to, version === 1 ? config.ensV2RenewerV1 : config.ensBulkRegistrar)
    assert.equal(approval.value + action.value, BigInt(0))
    const decoded = decodeFunctionData({ abi: erc20Abi, data: approval.data })
    assert.equal(decoded.functionName, 'approve')
    assert.equal(String(decoded.args?.[0]).toLowerCase(), action.to.toLowerCase())
    assert.equal(decoded.args?.[1], total)
    const renewal = decodeFunctionData({ abi: version === 1 ? RENEWER_V1_ABI : BULK_REGISTRAR_ABI, data: action.data })
    assert.equal(renewal.functionName, version === 1 ? 'renewBatch' : 'multiRenew')
    assert.deepEqual(
      renewal.args,
      version === 1
        ? [[{ label, duration, referrer }], getAddress(usdc)]
        : [[label], [duration], order.v1Bitmap, getAddress(usdc), total]
    )
    await checkRenewal(order, host)
    await verifyRenewal(host.publicClient, order, executor, receipt)
  })

  test('V' + version + ' rejects stale terms, a different executor, token, network or amount', async () => {
    const { order, host, quote, state } = fixture(version)
    for (const changes of [{ executorAddress: owner }, { chainId: 8453 }, { destinationToken: zeroAddress }] as const)
      assert.throws(() => renewalCalls(order, executor, total, { ...context, ...changes }))
    assert.throws(() => renewalCalls(order, executor, total + BigInt(1), context))
    quote.total++
    await assert.rejects(checkRenewal(order, host), /changed/)
    quote.total = total
    state.status = version === 1 ? 2 : 1
    await assert.rejects(checkRenewal(order, host), /version/)
    state.status = version
    order.entry.currentExpiry--
    await assert.rejects(checkRenewal(order, host), /changed/)
  })

  test('V' + version + ' requires owner, payment and renewal proof even on successful receipts', async () => {
    const { order, host, receipt } = fixture(version)
    const verify = () => verifyRenewal(host.publicClient, order, executor, receipt)
    order.entry.domain.owner = payer
    await assert.rejects(verify(), /owner/)
    order.entry.domain.owner = owner
    receipt.logs.pop()
    await assert.rejects(verify(), /USDC/)
    receipt.logs.length = 0
    await assert.rejects(verify(), /event/)
  })
}

test('V2 rejects V1 routing and a caught per-name failure', async () => {
  const { order, host, receipt, transfer } = fixture(2)
  assert.throws(() => renewalCalls({ ...order, v1Bitmap: [BigInt(1)] }, executor, total, context))
  receipt.logs.push({
    address: config.ensBulkRegistrar,
    topics: encodeEventTopics({ abi: BULK_REGISTRAR_ABI, eventName: 'NameRenewalFailed', args: { index: BigInt(0) } }),
    data: encodeAbiParameters([{ type: 'string' }, { type: 'bytes' }], [label, '0x']),
  } as TransactionReceipt['logs'][number])
  const verify = () => verifyRenewal(host.publicClient, order, executor, receipt)
  await assert.rejects(verify(), (error) => error instanceof FailedRenewal && !error.message.includes('returned'))
  receipt.logs.splice(
    0,
    3,
    transfer(executor, config.ensBulkRegistrar) as TransactionReceipt['logs'][number],
    transfer(config.ensBulkRegistrar, executor) as TransactionReceipt['logs'][number]
  )
  await assert.rejects(verify(), (error) => error instanceof FailedRenewal && error.message.includes('returned'))
})

test('V1 verifies the wrapped owner instead of crediting the wrapper', async () => {
  const { order, host, receipt } = fixture(1)
  const read = host.publicClient.readContract
  host.publicClient.readContract = (async (args: Parameters<typeof read>[0]) =>
    args.address === config.ensRegistrar && args.functionName === 'ownerOf'
      ? config.ensNameWrapper
      : read(args)) as typeof read
  await verifyRenewal(host.publicClient, order, executor, receipt)
  order.entry.domain.owner = config.ensNameWrapper
  await assert.rejects(verifyRenewal(host.publicClient, order, executor, receipt), /owner/)
})

test('V2 rejects an unrelated registry state and a duplicate payment', async () => {
  const { order, host, receipt, state } = fixture(2)
  state.latestOwner = payer
  await assert.rejects(checkRenewal(order, host), /owner/)
  state.latestOwner = owner
  receipt.logs.push(receipt.logs[1])
  await assert.rejects(verifyRenewal(host.publicClient, order, executor, receipt), /USDC/)
})

test('Invalid owner data hides only the cross-chain route', () => {
  const { order } = fixture(2)
  order.entry.domain.owner = '0x1234'
  assert.equal(supportsSpiceRenewal(order.entry), false)
})
