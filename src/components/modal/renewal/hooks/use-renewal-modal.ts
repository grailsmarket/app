'use client'

import { useMemo, useRef, useState } from 'react'
import { useAccount } from 'wagmi'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Address, erc20Abi, formatEther, formatUnits, Hex, type TransactionReceipt } from 'viem'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import {
  selectBulkRenewalModal,
  setBulkRenewalModalCanAddDomains,
  setBulkRenewalModalDomains,
} from '@/state/reducers/modals/bulkRenewalModal'
import { clearBulkSelect, selectBulkSelect, removeBulkSelectDomain } from '@/state/reducers/modals/bulkSelectModal'
import { selectUserProfile } from '@/state/reducers/portfolio/profile'
import useExtendDomains from '@/hooks/registrar/useExtendDomains'
import { useRentPriceOracle } from '@/hooks/registrar/useRentPriceOracle'
import { activeChain } from '@/constants/web3/chain'
import { TOKEN_ADDRESSES, TOKEN_DECIMALS, TOKENS } from '@/constants/web3/tokens'
import { normalizeName } from '@/lib/ens'
import { getSecondsPerUnit } from '@/utils/registration'
import { calculateDurationDiscount } from '@/utils/registrationPricing'
import { createRenewalBatches, getFailedRenewalIndices } from '@/utils/renewal'
import { supportsSpiceRenewal, type RenewalOrder } from '@/utils/spiceRenewal'
import { waitForTransaction } from '@/utils/web3/safeTransaction'
import { refreshEnsQueries } from '@/utils/refreshEnsQueries'
import type { TimeUnit } from '@/types/registration'
import type { RenewalBatch, RenewalEntry, RenewalStage, RenewalTransaction } from '@/types/renewal'
import { getPricingAsset, isEthPayment, quoteEthForUsdc, withEthSlippage } from '@/lib/ethPayment'

/** One batch of the run in flight, as the progress screen lists it. */
export interface RenewalRunBatch {
  version: 1 | 2
  names: string[]
}

export interface RenewalTotals {
  totalPriceAsset: number
  /** Paying with ETH: the USDC that ETH buys */
  totalPriceUsdc?: number
}

const PENDING_TRANSACTION_ERROR =
  'The renewal was submitted, but confirmation is unavailable. Check the transaction to continue without submitting it again.'

// Thrown from the progress callback when the renewal was cancelled, so no further wallet request is made.
class RenewalCancelledError extends Error {}

export const useRenewalModal = (onClose: () => void) => {
  const dispatch = useAppDispatch()
  const { domains: storeDomains } = useAppSelector(selectBulkRenewalModal)
  // Closing clears the selection in the store while the modal is still animating out; keep the last
  // selection so the closing modal keeps its content instead of rendering nothing.
  const [selectedDomains, setSelectedDomains] = useState(storeDomains)
  if (storeDomains.length > 0 && storeDomains !== selectedDomains) setSelectedDomains(storeDomains)
  const { isSelecting } = useAppSelector(selectBulkSelect)
  const { poapClaimed } = useAppSelector(selectUserProfile)
  const { address } = useAccount()
  const { extend, getRenewalQuote, publicClient } = useExtendDomains()
  const getPricing = useRentPriceOracle()
  const queryClient = useQueryClient()

  const [quantity, setQuantity] = useState(1)
  const [timeUnit, setTimeUnit] = useState<TimeUnit>('years')
  const [customDate, setCustomDate] = useState(0)
  const [asset, setAsset] = useState<Address>(TOKEN_ADDRESSES.USDC)
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [order, setOrder] = useState<RenewalOrder | null>(null)
  const [success, setSuccess] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errorDetails, setErrorDetails] = useState<string | null>(null)
  const [stage, setStage] = useState<RenewalStage>('confirming')
  const [transaction, setTransaction] = useState<RenewalTransaction | null>(null)
  const [currentBatch, setCurrentBatch] = useState(1)
  const [processingBatches, setProcessingBatches] = useState(1)
  const [completedTransactions, setCompletedTransactions] = useState<RenewalTransaction[]>([])
  const [completedNames, setCompletedNames] = useState<Set<string>>(new Set())
  const [lockedEntries, setLockedEntries] = useState<RenewalEntry[] | null>(null)
  const [hasPendingTransaction, setHasPendingTransaction] = useState(false)
  // What the progress screen shows for the run in flight: its batches, each batch's hash once sent,
  // the token approvals it needed, and the totals it started with.
  const [runBatches, setRunBatches] = useState<RenewalRunBatch[]>([])
  const [runHashes, setRunHashes] = useState<(Hex | undefined)[]>([])
  const [approvals, setApprovals] = useState<{ version: 1 | 2; hash: Hex }[]>([])
  const [runTotals, setRunTotals] = useState<RenewalTotals | null>(null)
  const [showCancelWarning, setShowCancelWarning] = useState(false)
  const payWithEth = isEthPayment(asset)
  const pricingAsset = getPricingAsset(asset)
  const pendingBatch = useRef<{ batch: RenewalBatch; hash: Hex } | null>(null)
  const submitting = useRef(false)
  // Set by "Cancel Renewal": the batch loop stops before its next wallet request.
  const cancelRequested = useRef(false)

  const prepared = useMemo(() => {
    if (lockedEntries) return { entries: lockedEntries, error: null }

    try {
      const entries = new Map<string, RenewalEntry>()

      for (const domain of selectedDomains) {
        const name = normalizeName(domain.name)

        if (!name.endsWith('.eth') || name.split('.').length !== 2)
          throw new Error('Only second-level .eth names can be renewed here.')
        if (domain.version !== 1 && domain.version !== 2)
          throw new Error(`The ENS version of ${name} is unknown. Refresh the name details before renewing.`)

        const currentExpiry = domain.expiry_date ? Math.floor(new Date(domain.expiry_date).getTime() / 1000) : 0
        const duration = timeUnit === 'custom' ? customDate - currentExpiry : quantity * getSecondsPerUnit(timeUnit)

        if (timeUnit === 'custom' && (!currentExpiry || !customDate))
          throw new Error('Choose a target date after every selected name’s current expiry.')
        if (!Number.isSafeInteger(duration) || duration <= 0)
          throw new Error('Select a positive renewal duration for every name.')

        entries.set(name, {
          domain,
          label: name.slice(0, -4),
          version: domain.version,
          duration: BigInt(duration),
          currentExpiry,
        })
      }

      return { entries: [...entries.values()], error: null }
    } catch (error) {
      return { entries: [], error: (error as Error).message }
    }
  }, [selectedDomains, quantity, timeUnit, customDate, lockedEntries])

  const domains = lockedEntries ? lockedEntries.map((entry) => entry.domain) : selectedDomains
  const remainingEntries = useMemo(
    () => prepared.entries.filter((entry) => !completedNames.has(entry.domain.name)),
    [prepared.entries, completedNames]
  )
  const remainingDomains = remainingEntries.map((entry) => entry.domain)
  const batches = useMemo(() => createRenewalBatches(remainingEntries), [remainingEntries])
  const allEntries = batches.flatMap((entry) => entry.entries)
  const v1Entries = remainingEntries.filter((entry) => entry.version === 1)
  const v2Entries = remainingEntries.filter((entry) => entry.version === 2)
  const hasV1 = domains.some((domain) => domain.version === 1)
  const hasV2 = domains.some((domain) => domain.version === 2)
  const longestExpirationDate = Math.max(
    0,
    ...domains.map((domain) => (domain.expiry_date ? new Date(domain.expiry_date).getTime() / 1000 : 0))
  )

  const quotes = useQuery({
    queryKey: [
      'renewalQuotes',
      activeChain.id,
      asset,
      remainingEntries.map((entry) => [entry.label, entry.version, entry.duration.toString()]),
    ],
    queryFn: async () => {
      const results = await Promise.all(
        batches.map(async (batch) => ({ version: batch.version, ...(await getRenewalQuote(batch, asset)) }))
      )

      const totals = results.reduce(
        (totals, result) => ({
          v1: totals.v1 + (result.version === 1 ? result.total : BigInt(0)),
          v2: totals.v2 + (result.version === 2 ? result.total : BigInt(0)),
        }),
        { v1: BigInt(0), v2: BigInt(0) }
      )
      // Paying with ETH: the totals are USDC, and this is the ETH that buys them (each batch re-quotes on send)
      const eth = payWithEth ? await quoteEthForUsdc(publicClient, totals.v1 + totals.v2) : undefined

      return { ...totals, eth, v1Bitmap: results[0].v1Bitmap }
    },
    enabled: batches.length > 0 && !prepared.error && !order && !isLoading && !success,
    refetchInterval: order || isLoading || success ? false : 10000,
    refetchOnWindowFocus: false,
    retry: false,
  })

  const pricing = useQuery({
    queryKey: ['registrationPricing', activeChain.id, asset],
    queryFn: () => getPricing(pricingAsset),
    enabled: batches.length > 0 && !order && !isLoading && !success,
    refetchInterval: order || isLoading || success ? false : 10000,
    refetchOnWindowFocus: false,
    staleTime: 5000,
  })

  const networkFunds = useQuery({
    queryKey: ['balance', address, activeChain.id, 'renewal'],
    queryFn: async () => {
      if (!address) throw new Error('Connect your wallet to renew names.')
      const [balance, gasPrice] = await Promise.all([publicClient.getBalance({ address }), publicClient.getGasPrice()])
      return { balance, gasPrice }
    },
    enabled: !!address && batches.length > 0 && !order && !isLoading && !success,
    refetchInterval: order || isLoading || success ? false : 10000,
    retry: false,
  })

  const assetBalance = useQuery({
    queryKey: ['balance', address, activeChain.id, asset],
    queryFn: async () => {
      if (!address) throw new Error('Connect your wallet to renew names.')
      return publicClient.readContract({
        address: asset,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [address],
      })
    },
    // Paying with ETH, the ETH balance check below covers the payment too
    enabled: !!address && batches.length > 0 && !order && !isLoading && !success && !payWithEth,
    refetchInterval: order || isLoading || success ? false : 10000,
    retry: false,
  })

  const discount =
    pricing.data && quotes.data && !quotes.isError
      ? calculateDurationDiscount(
          allEntries.map((entry) => entry.label),
          allEntries.map((entry) => entry.duration),
          pricing.data
        )
      : null
  // Quotes and discounts are in the pricing token (USDC when paying with ETH)
  const tokenAmount = (value: bigint) => Number(formatUnits(value, TOKEN_DECIMALS[TOKENS[pricingAsset]]))
  const totalRenewalCost = quotes.data ? quotes.data.v1 + quotes.data.v2 : undefined
  const ethPayment = quotes.data?.eth
  const calculationResults =
    totalRenewalCost !== undefined && !quotes.isError && !prepared.error
      ? {
          totalPriceAsset: ethPayment !== undefined ? Number(formatEther(ethPayment)) : tokenAmount(totalRenewalCost),
          totalPriceUsdc: ethPayment !== undefined ? tokenAmount(totalRenewalCost) : undefined,
          durationDiscount: discount ? { amount: tokenAmount(discount.amount), percentage: discount.percentage } : null,
        }
      : null

  // The ETH router's swap and refunds add ~125k gas per transaction
  const gasEstimate = BigInt(
    batches.length * (payWithEth ? 275000 : 150000) + v1Entries.length * 50000 + v2Entries.length * 150000
  )
  const gasPrice = networkFunds.data?.gasPrice
  const gasCost = gasPrice === undefined ? undefined : gasEstimate * gasPrice
  const estimatedGasCost = gasCost === undefined ? null : Number(formatEther(gasCost))
  // Paying with ETH, the balance covers network fees plus the payment (with its headroom)
  const ethNeeded =
    gasCost === undefined ? undefined : gasCost + (ethPayment !== undefined ? withEthSlippage(ethPayment) : BigInt(0))
  const hasSufficientEth =
    !!quotes.data &&
    (!payWithEth || ethPayment !== undefined) &&
    !networkFunds.isError &&
    networkFunds.data !== undefined &&
    ethNeeded !== undefined &&
    networkFunds.data.balance >= ethNeeded
  const hasSufficientAssets =
    payWithEth ||
    (!assetBalance.isError &&
      assetBalance.data !== undefined &&
      totalRenewalCost !== undefined &&
      assetBalance.data >= totalRenewalCost)
  const hasSufficientBalance = hasSufficientEth && hasSufficientAssets
  const isLoadingFunds = networkFunds.isLoading || assetBalance.isLoading
  const fundingError = networkFunds.error || assetBalance.error
  const quoteError =
    prepared.error ||
    (quotes.error ? `Could not quote renewals: ${quotes.error.message}` : null) ||
    (fundingError ? `Could not check renewal balances and fees: ${fundingError.message}` : null)

  const bitmap = quotes.data?.v1Bitmap
  const startSpiceRenewal =
    address &&
    domains.length === 1 &&
    remainingEntries.length === 1 &&
    asset === TOKEN_ADDRESSES.USDC &&
    !lockedEntries &&
    !hasPendingTransaction &&
    !quotes.isError &&
    bitmap &&
    totalRenewalCost &&
    supportsSpiceRenewal(remainingEntries[0])
      ? () =>
          setOrder({
            entry: remainingEntries[0],
            payer: address,
            total: totalRenewalCost,
            v1Bitmap: bitmap,
          })
      : undefined

  const finishSpiceRenewal = (receipt: TransactionReceipt) => {
    if (!order) return
    refreshEnsQueries(queryClient, receipt)
    dispatch(removeBulkSelectDomain(order.entry.domain))
    setLockedEntries([order.entry])
    setCompletedNames(new Set([order.entry.domain.name]))
    setCompletedTransactions([{ hash: receipt.transactionHash, version: order.entry.version }])
    setOrder(null)
    setSuccess(true)
  }

  const handleSubmit = async (event: React.MouseEvent) => {
    event.preventDefault()

    if (
      submitting.current ||
      !address ||
      (!pendingBatch.current && (!calculationResults || !hasSufficientBalance || !batches.length))
    )
      return

    submitting.current = true
    cancelRequested.current = false

    setIsLoading(true)
    setError(null)
    setErrorDetails(null)
    setLockedEntries(prepared.entries)
    setProcessingBatches(batches.length)
    // The loop below sends the pending batch in place of the first one.
    setRunBatches(
      batches.map((batch, index) => {
        const runBatch = index === 0 && pendingBatch.current ? pendingBatch.current.batch : batch
        return { version: runBatch.version, names: runBatch.entries.map((entry) => entry.domain.name) }
      })
    )
    setRunHashes(pendingBatch.current ? [pendingBatch.current.hash] : [])
    setRunTotals(
      calculationResults
        ? { totalPriceAsset: calculationResults.totalPriceAsset, totalPriceUsdc: calculationResults.totalPriceUsdc }
        : null
    )

    const succeeded = new Set(completedNames)

    try {
      for (let index = 0; index < batches.length; index++) {
        if (cancelRequested.current) break

        const batch = pendingBatch.current?.batch ?? batches[index]

        setCurrentBatch(index + 1)

        let hash = pendingBatch.current?.hash

        if (!hash) {
          setTransaction(null)
          setStage('confirming')
          hash = await extend(batch, asset, (stage, hash) => {
            // Every wallet request is announced without a hash first; after a cancel, none is made.
            if (!hash && cancelRequested.current) throw new RenewalCancelledError()

            setStage(stage)
            const approval = hash ? { hash, version: batch.version } : null
            setTransaction(approval)
            if (stage === 'approving' && approval) setApprovals((hashes) => [...hashes, approval])
          })
          pendingBatch.current = { batch, hash }
          setHasPendingTransaction(true)
        }

        const sentHash = hash
        setRunHashes((hashes) => {
          const next = [...hashes]
          next[index] = sentHash
          return next
        })
        setStage('processing')
        setTransaction({ hash, version: batch.version })

        const receipt = await waitForTransaction(publicClient, hash)
        pendingBatch.current = null

        setHasPendingTransaction(false)

        if (receipt.status !== 'success') throw new Error(`Renewal transaction ${index + 1} reverted.`)

        refreshEnsQueries(queryClient, receipt)

        setCompletedTransactions((transactions) => [
          ...transactions,
          { hash: receipt.transactionHash, version: batch.version },
        ])

        // V2 batches, and every batch paid with ETH, go through the bulk contract, which reports failures
        const failedIndices = batch.version === 2 || payWithEth ? getFailedRenewalIndices(receipt) : new Set<number>()
        const renewed = batch.entries.filter((_, index) => !failedIndices.has(index))
        renewed.forEach(({ domain }) => {
          succeeded.add(domain.name)
          dispatch(removeBulkSelectDomain(domain))
        })

        setCompletedNames(new Set(succeeded))

        if (failedIndices.size) {
          const failedNames = batch.entries
            .filter((_, index) => failedIndices.has(index))
            .map(({ domain }) => domain.name)

          throw new Error(
            `Could not renew ${failedNames.join(', ')}. Successful names will not be renewed again when you retry.`
          )
        }
      }

      // A cancelled run has already closed the modal.
      if (!cancelRequested.current) setSuccess(true)
    } catch (error) {
      // The modal closed on cancel; a wallet rejection that follows ends the run quietly.
      if (cancelRequested.current) return

      const message = error instanceof Error ? error.message : 'Renewal failed.'
      // viem errors carry a one-line shortMessage; the full message goes behind "Error details".
      const shortMessage = (error as { shortMessage?: unknown })?.shortMessage
      const readable = typeof shortMessage === 'string' && shortMessage ? shortMessage : message

      setError(pendingBatch.current ? PENDING_TRANSACTION_ERROR : readable)
      setErrorDetails(pendingBatch.current || readable === message ? null : message)

      if (!pendingBatch.current && succeeded.size === 0) setLockedEntries(null)
    } finally {
      submitting.current = false
      setIsLoading(false)
    }
  }

  const handleClose = () => {
    if (submitting.current) return

    if (success) {
      dispatch(setBulkRenewalModalCanAddDomains(false))
      if (isSelecting) dispatch(clearBulkSelect())
    }

    dispatch(setBulkRenewalModalDomains([]))
    onClose()
  }

  // Nothing went through: back to the form, where duration and currency can still change.
  const handleBackToReview = () => {
    setError(null)
    setErrorDetails(null)
  }

  // "Cancel Renewal": no further batch or wallet request, and the modal closes now. A transaction
  // already sent keeps confirming in the background and still removes its names from the bulk selection.
  const handleCancelRenewal = () => {
    setShowCancelWarning(false)

    // The run ended while the warning was open: close as usual.
    if (!submitting.current) return handleClose()

    cancelRequested.current = true
    dispatch(setBulkRenewalModalDomains([]))
    onClose()
  }

  return {
    domains,
    poapClaimed,
    quantity,
    setQuantity,
    timeUnit,
    setTimeUnit,
    customDate,
    setCustomDate,
    asset,
    setAsset,
    showDatePicker,
    setShowDatePicker,
    success,
    isLoading,
    error,
    errorDetails,
    quoteError,
    stage,
    transaction,
    entries: prepared.entries,
    runBatches,
    runHashes,
    approvals,
    runTotals,
    showCancelWarning,
    setShowCancelWarning,
    handleCancelRenewal,
    handleBackToReview,
    currentNetwork: activeChain.name,
    currentBatch,
    totalBatches: isLoading ? processingBatches : batches.length,
    namesProcessed: completedNames.size,
    completedTransactions,
    completedNames,
    remainingDomains,
    longestExpirationDate,
    calculationResults,
    estimatedGasCost,
    hasSufficientBalance,
    hasSufficientEth,
    hasSufficientAssets,
    payWithEth,
    hasV1,
    hasV2,
    hasDifferentV1Durations: new Set(v1Entries.map((entry) => entry.duration)).size > 1,
    hasPendingTransaction,
    isLoadingQuote: quotes.isLoading,
    isLoadingFunds,
    parametersLocked: !!lockedEntries,
    order,
    startSpiceRenewal,
    finishSpiceRenewal,
    backToReview: () => setOrder(null),
    handleSubmit,
    handleClose,
    transactionUrl: ({ hash }: RenewalTransaction) => `${activeChain.blockExplorers.default.url}/tx/${hash}`,
  }
}
