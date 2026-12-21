'use client'

import { useCallback, useState } from 'react'
import { getEmbeddedConnectedWallet, useLoginWithSiwe, usePrivy, useWallets } from '@privy-io/react-auth'
import {
  type Asset,
  assetPositionId,
  type BuildActionCallsContext,
  getChainName,
  SpiceFlowProvider,
  useSpiceSupply,
} from '@spicenet-io/spiceflow-ui'
import { formatUnits, isAddress, isAddressEqual, isHash, type TransactionReceipt } from 'viem'
import { useAccount, useSignMessage } from 'wagmi'
import TxLink from '@/components/ui/modal/txLink'
import PrimaryButton from '@/components/ui/buttons/primary'
import SecondaryButton from '@/components/ui/buttons/secondary'
import ModalShell, { modalActionClassName, modalPrimaryActionClassName } from '@/components/ui/modal/modalShell'
import { config } from '@/lib/config'
import useExtendDomains from '@/hooks/registrar/useExtendDomains'
import { checkRenewal, FailedRenewal, renewalCalls, type RenewalOrder, verifyRenewal } from '@/utils/spiceRenewal'
import { formatExpiryDate } from './renewal-format'

const destinationToken = { chainId: 1, address: config.usdcAddress, symbol: 'USDC', decimals: 6 }
const mainnet = process.env.NEXT_PUBLIC_MAINNET_RPC_URL
const rpcOverrides = mainnet ? { 1: mainnet } : undefined

type Props = {
  order: RenewalOrder
  onClose: () => void
  onBack: () => void
  onVerified: (receipt: TransactionReceipt) => void
}

export default function SpiceRenewal(props: Props) {
  return (
    <SpiceFlowProvider network='mainnet' appName='Grails' mode='7702' privy='spicenet' rpcOverrides={rpcOverrides}>
      <Payment {...props} />
    </SpiceFlowProvider>
  )
}

function Payment({ order, onClose, onBack, onVerified }: Props) {
  const { entry, payer, total } = order
  const { connector, chainId, address } = useAccount()
  const { signMessageAsync } = useSignMessage()
  const { ready, authenticated, user, logout } = usePrivy()
  const { generateSiweMessage, loginWithSiwe } = useLoginWithSiwe()
  const { ready: walletsReady, wallets } = useWallets()
  const host = useExtendDomains()
  const [failed, setFailed] = useState<FailedRenewal | null>(null)
  const [source, setSource] = useState<Asset | null>(null)
  const [signingIn, setSigningIn] = useState(false)
  const [loginError, setLoginError] = useState('')
  const paymentAmount = formatUnits(total, destinationToken.decimals)
  const connected = !!address && isAddressEqual(address, payer)
  const linked = user?.linkedAccounts.some(
    (account) =>
      account.type === 'wallet' &&
      account.chainType === 'ethereum' &&
      account.connectorType !== 'embedded' &&
      account.address.toLowerCase() === payer.toLowerCase()
  )
  const embedded = getEmbeddedConnectedWallet(wallets)?.address
  const executor =
    embedded &&
    isAddress(embedded) &&
    user?.linkedAccounts.some(
      (account) =>
        account.type === 'wallet' &&
        account.connectorType === 'embedded' &&
        account.address.toLowerCase() === embedded.toLowerCase()
    )
      ? embedded
      : undefined
  const enabled = !!(connected && ready && walletsReady && authenticated && linked && executor)

  async function signIn() {
    if (!connected || !chainId || !connector || signingIn) return
    setSigningIn(true)
    setLoginError('')
    try {
      if (authenticated) {
        await logout()
        setSource(null)
        return
      }
      const message = await generateSiweMessage({ address: payer, chainId: `eip155:${chainId}` })
      const signature = await signMessageAsync({ account: payer, message })
      await loginWithSiwe({ message, signature, connectorType: connector.type })
    } catch {
      setLoginError('Sign-in did not complete. Try again with your connected wallet.')
    } finally {
      setSigningIn(false)
    }
  }

  const buildActionCalls = useCallback(
    (amount: bigint, context: BuildActionCallsContext) => {
      if (!executor) throw new Error('Waiting for your payment wallet.')
      return renewalCalls(order, executor, amount, context)
    },
    [executor, order]
  )

  const flow = useSpiceSupply({
    enabled,
    destinationToken,
    amountDirection: 'output',
    paymentAmount,
    buildActionCalls,
    sourceWallet: 'external',
    balances: { external: true, embedded: false },
    selectedAsset: source && { asset: source, amount: paymentAmount },
    async beforeSubmit(review) {
      if (
        !enabled ||
        !source ||
        !executor ||
        !selected ||
        selected.balanceError ||
        selected.balanceStatus ||
        !review.feeQuote ||
        review.feeQuote.destinationAmount !== total ||
        review.operationKey !== flow.operationKey ||
        review.feeQuote !== flow.feeQuote ||
        !review.selectedAsset ||
        assetPositionId(review.selectedAsset.asset) !== assetPositionId(source) ||
        !flow.assets.externalAddress ||
        !isAddressEqual(flow.assets.externalAddress, payer) ||
        !flow.assets.embeddedWalletAddress ||
        !isAddressEqual(flow.assets.embeddedWalletAddress, executor)
      )
        throw new Error('The wallet or payment changed. Review the latest quote.')
      await checkRenewal(order, host)
      const [current] = (await connector?.getAccounts()) ?? []
      if (!current || !isAddressEqual(current, payer)) throw new Error('Reconnect your original wallet.')
    },
    async onSuccess(hash) {
      if (!executor || !isHash(hash)) throw new Error('Waiting for the Ethereum receipt.')
      const receipt = await host.publicClient.getTransactionReceipt({ hash })
      try {
        await verifyRenewal(host.publicClient, order, executor, receipt)
      } catch (error) {
        if (error instanceof FailedRenewal) setFailed(error)
        throw error
      }
      onVerified(receipt)
    },
  })

  if (failed) {
    return (
      <ModalShell
        title='Renewal failed'
        onClose={onClose}
        footer={
          <SecondaryButton className={modalActionClassName} onClick={onClose}>
            Close
          </SecondaryButton>
        }
      >
        <div className='flex flex-col items-start gap-3'>
          <p className='font-bold wrap-anywhere'>{entry.domain.name}</p>
          <p role='alert'>{failed.message}</p>
          <TxLink hash={failed.hash} label='Ethereum' />
        </div>
      </ModalShell>
    )
  }

  const { assets, quote, fees, status } = flow
  const { preview, sourceSpendCap } = fees
  const choices = assets.selectable.filter(
    (asset) => asset.chainId !== 1 && asset.location === 'external' && asset.owner && isAddressEqual(asset.owner, payer)
  )
  const selected = source && choices.find((asset) => assetPositionId(asset) === assetPositionId(source))
  const locked = signingIn || status.isExecuting || status.finalizing
  const pending = status.pending || status.submissionStatus === 'unknown' || !!status.finalizationError
  const error =
    loginError ||
    status.error ||
    status.recoveryError ||
    fees.error ||
    quote.quoteError ||
    (source && !selected && !assets.loading ? 'Choose an available balance.' : null) ||
    (flow.amount.isInsufficientBalance ? 'Insufficient balance for the renewal and fees.' : null)
  const reviewed =
    selected &&
    !selected.balanceError &&
    !selected.balanceStatus &&
    fees.ready &&
    preview &&
    sourceSpendCap !== undefined &&
    sourceSpendCap > BigInt(0) &&
    fees.destinationAmount === total
  const canPay = !!(enabled && reviewed && !pending && flow.canExecute && !flow.amount.isInsufficientBalance)
  const signInRequired = ready && (!authenticated || !linked)
  const format = (amount: bigint, token: { decimals: number; symbol: string }) =>
    formatUnits(amount, token.decimals) + ' ' + token.symbol

  return (
    <ModalShell
      title='Pay from another chain'
      onClose={onClose}
      locked={locked}
      footer={
        <>
          {status.finalizationError ? (
            <PrimaryButton className={modalPrimaryActionClassName} disabled={locked} onClick={flow.retryFinalization}>
              Check renewal
            </PrimaryButton>
          ) : pending || status.recoveryError ? (
            <PrimaryButton
              className={modalPrimaryActionClassName}
              disabled={locked || status.recoveryChecking}
              onClick={() => flow.refreshStatus()}
            >
              Check payment status
            </PrimaryButton>
          ) : signInRequired ? (
            <PrimaryButton className={modalPrimaryActionClassName} disabled={locked || !connected} onClick={signIn}>
              {authenticated ? 'Switch Spice Flow account' : 'Sign in with your wallet'}
            </PrimaryButton>
          ) : (
            <PrimaryButton className={modalPrimaryActionClassName} disabled={!canPay || locked} onClick={flow.submit}>
              {locked || pending ? 'Checking renewal…' : 'Pay and extend'}
            </PrimaryButton>
          )}
          <SecondaryButton className={modalActionClassName} disabled={locked} onClick={pending ? onClose : onBack}>
            {pending ? 'Close' : 'Back'}
          </SecondaryButton>
        </>
      }
    >
      <div className='flex flex-col gap-3'>
        <div className='bg-secondary border-tertiary rounded-lg border p-3'>
          <p className='font-bold wrap-anywhere'>{entry.domain.name}</p>
          <p>Current expiration: {formatExpiryDate(entry.currentExpiry * 1000)}</p>
          <p>New expiration: {formatExpiryDate((entry.currentExpiry + Number(entry.duration)) * 1000)}</p>
          <p>Renewal cost: {paymentAmount} USDC on Ethereum</p>
        </div>
        {!connected ? (
          <p role='alert'>Reconnect the original wallet to continue.</p>
        ) : signInRequired ? (
          <p>
            Sign in to Spice Flow with your connected wallet to see balances on other chains. Your selected balance
            funds a payment wallet that extends the name on Ethereum.
          </p>
        ) : authenticated && walletsReady && !executor ? (
          <p role='alert'>
            Your payment wallet is unavailable.{' '}
            <button className='underline' disabled={locked} onClick={signIn}>
              Sign out and reconnect
            </button>
          </p>
        ) : !enabled ? (
          <p role='status'>Opening your payment wallet…</p>
        ) : (
          <label className='flex flex-col gap-1'>
            Pay with
            <select
              className='bg-secondary border-tertiary w-full rounded-lg border p-3'
              value={selected ? assetPositionId(selected) : ''}
              disabled={locked || pending}
              onChange={(event) =>
                setSource(choices.find((asset) => assetPositionId(asset) === event.target.value) ?? null)
              }
            >
              <option value=''>
                {assets.loading ? 'Checking balances…' : choices.length ? 'Choose a balance' : 'No eligible balances'}
              </option>
              {choices.map((asset) => (
                <option
                  key={assetPositionId(asset)}
                  value={assetPositionId(asset)}
                  disabled={!!asset.balanceError || !!asset.balanceStatus}
                >
                  {format(asset.balance, asset)} on {getChainName(asset.chainId)}
                </option>
              ))}
            </select>
          </label>
        )}
        {enabled && reviewed && (
          <div className='text-sm'>
            <p className='font-bold'>
              Maximum payment: {format(sourceSpendCap, selected)} on {getChainName(selected.chainId)}
            </p>
            {preview.feePayer === 'relayer' ? (
              <p>Route fees covered</p>
            ) : (
              <>
                <p>
                  Network and bridge fees included: {format(preview.gasFee + (preview.bridgeFee ?? BigInt(0)), preview)}
                </p>
                <p>Spicenet fee included: {format(preview.spicenetFee, preview)}</p>
              </>
            )}
            <p className='text-neutral'>
              Your wallet also pays source network gas. Spice Flow approves exactly {paymentAmount} USDC for the
              renewal. Ownership stays the same.
            </p>
          </div>
        )}
        <div role='status'>
          {status.finalizationError
            ? 'Check the original Ethereum receipt without paying again.'
            : status.statusMsg || (source && (fees.isLoading || quote.isQuoting) ? 'Getting payment details…' : null)}
        </div>
        {(error || (!choices.length && assets.error)) && (
          <p role='alert' className='text-sm wrap-anywhere text-red-400'>
            {error || assets.error}
          </p>
        )}
      </div>
    </ModalShell>
  )
}
