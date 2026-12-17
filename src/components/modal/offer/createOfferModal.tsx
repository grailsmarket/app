'use client'

import { useState } from 'react'
import { MarketplaceDomainType } from '@/types/domains'
import DatePicker from '@/components/ui/datepicker'
import useModifyCart from '@/hooks/useModifyCart'
import { useSeaportContext } from '@/context/seaport'
import ClaimPoap from '../poap/claimPoap'
import { selectUserProfile } from '@/state/reducers/portfolio/profile'
import { useAppSelector } from '@/state/hooks'
import { beautifyName } from '@/lib/ens'
import { selectMarketplaceDomains } from '@/state/reducers/domains/marketplaceDomains'
import { track } from '@/lib/analytics'
import { config } from '@/lib/config'
import useETHPrice from '@/hooks/useETHPrice'
import { cn } from '@/utils/tailwind'
import ModalShell from '@/components/ui/modal/modalShell'
import type { SeaportProgressEvent } from '@/lib/seaport/seaportClient'
import {
  EMPTY_RUN,
  applySeaportProgress,
  formatDaysUntil,
  getErrorParts,
  getRunOrder,
  marketplaceLabel,
  type SeaportRun,
} from '../listing/seaport-progress'
import {
  BusyView,
  CloseFooter,
  ErrorView,
  NameSubject,
  RetryFooter,
  SubjectAmount,
  SuccessView,
  getBusyHint,
} from '../listing/seaport-views'
import { getMakeOfferBusyScreen, getMakeOfferPartial } from './offer-screens'
import OfferReviewForm, { OfferReviewActions } from './offerReviewForm'
import useOfferForm from './useOfferForm'

interface CreateOfferModalProps {
  onClose: () => void
  domain: MarketplaceDomainType | null
}

type OfferStatus = 'review' | 'submitting' | 'success' | 'error'

const CreateOfferModal: React.FC<CreateOfferModalProps> = ({ onClose, domain }) => {
  const { modifyCart } = useModifyCart()
  const { createOffer, isLoading } = useSeaportContext()
  const { ethPrice } = useETHPrice()
  const { poapClaimed } = useAppSelector(selectUserProfile)
  const { cartRegisteredDomains, cartUnregisteredDomains } = useAppSelector(selectMarketplaceDomains)

  const form = useOfferForm(domain?.compromised)
  const { selectedMarketplace, currency, price, isPrivate, expiryDate } = form
  const [status, setStatus] = useState<OfferStatus>('review')
  const [error, setError] = useState<string | null>(null)
  const [errorDetails, setErrorDetails] = useState<string | null>(null)
  // What the Seaport client reported: per-marketplace approval and signature, then each API save
  const [run, setRun] = useState<SeaportRun>(EMPTY_RUN)

  if (!domain) return null

  const ensName = beautifyName(domain.name)
  const { id: domainId, token_id: tokenId, owner: currentOwner } = domain

  const showError = (err: unknown, fallback: string) => {
    const { message, details } = getErrorParts(err, fallback)
    setError(message)
    setErrorDetails(details)
    setStatus('error')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setErrorDetails(null)
    setRun(EMPTY_RUN)

    if (form.isCompromiseBlocked || form.approvalCheck.blocksTrading) return

    if (!currentOwner) {
      console.error('Domain is not registered')
      showError('Domain is not registered', 'Domain is not registered')
      return
    }

    if (!price) {
      console.error('Price is required')
      showError('Price is required', 'Price is required')
      return
    }

    if (expiryDate === 0) {
      console.error('Expiry date is required')
      showError('Expiry date is required', 'Expiry date is required')
      return
    }

    if (selectedMarketplace.length === 0) {
      console.error('Please select a marketplace')
      showError('Please select a marketplace', 'Please select a marketplace')
      return
    }

    setStatus('submitting')

    try {
      await createOffer({
        tokenId: tokenId.toString(),
        ensName,
        version: domain.version,
        price,
        currency,
        expiryDate,
        currentOwner,
        ensNameId: domainId,
        isPrivate,
        marketplace: selectedMarketplace,
        onProgress: (event: SeaportProgressEvent) => setRun((current) => applySeaportProgress(current, event)),
      })

      setRun((current) => ({ ...current, publish: 'done' }))
      setStatus('success')

      track('offer_created', {
        name: ensName,
        currency,
        amount: price,
        expiry: expiryDate,
        marketplaces: selectedMarketplace,
      })

      const cartDomain =
        cartRegisteredDomains.find((cartDomain) => cartDomain.token_id === domain.token_id) ||
        cartUnregisteredDomains.find((cartDomain) => cartDomain.token_id === domain.token_id)
      if (cartDomain) {
        modifyCart({ domain: cartDomain, inCart: true, cartType: cartDomain.cartType })
      }
    } catch (err) {
      console.error('Failed to create offer:', err)
      showError(err, 'Failed to create offer')
    }
  }

  const isBusy = status === 'submitting'
  const showPoapClaim = status === 'success' && config.canClaimPoap && !poapClaimed
  const isDatePickerOpen = status === 'review' && form.showDatePicker
  const runOrder = getRunOrder(selectedMarketplace)
  const label = selectedMarketplace.length > 0 ? marketplaceLabel(selectedMarketplace) : null
  const durationText = expiryDate > 0 ? formatDaysUntil(expiryDate) : null
  const amountLabel = price ? `${Number(price).toLocaleString('en-US', { maximumFractionDigits: 6 })} ${currency}` : ''
  const usdValue = price ? (currency === 'USDC' ? Number(price) : Number(price) * ethPrice) : null

  const busyScreen = isBusy ? getMakeOfferBusyScreen({ run, marketplaces: runOrder, currency, amountLabel }) : null

  const getModalContent = () => {
    if (busyScreen) return <BusyView screen={busyScreen} />

    switch (status) {
      case 'success':
        if (showPoapClaim) return <ClaimPoap />
        return <SuccessView title='Offer Created' message={`Your offer for ${ensName} is live on ${label}.`} />

      case 'error': {
        const partial = getMakeOfferPartial(run, runOrder)
        if (partial) {
          return (
            <ErrorView
              title={partial.title}
              message={partial.message}
              warning={partial.warning}
              error={error}
              details={errorDetails}
            />
          )
        }

        return <ErrorView title='Offer Failed' error={error} details={errorDetails} />
      }

      default:
        return <OfferReviewForm ensName={ensName} form={form} />
    }
  }

  const getFooter = () => {
    switch (status) {
      case 'review':
        return <OfferReviewActions form={form} isLoading={isLoading} onSubmit={handleSubmit} onClose={onClose} />

      case 'success':
        return showPoapClaim ? null : <CloseFooter onClose={onClose} />

      case 'error':
        return <RetryFooter onRetry={() => setStatus('review')} onClose={onClose} />

      default:
        return null
    }
  }

  return (
    <ModalShell
      title={showPoapClaim ? undefined : 'Make Offer'}
      onClose={onClose}
      locked={isBusy}
      // As today: the scrim closes the form, not the success
      dismissible={(status === 'review' && !isLoading && !isDatePickerOpen) || status === 'error'}
      stageKey={isBusy ? 'progress' : showPoapClaim ? 'poap' : status}
      subject={
        showPoapClaim || status === 'review' ? null : (
          <NameSubject
            names={[
              { name: domain.name, tokenId: domain.token_id, version: domain.version, expiryDate: domain.expiry_date },
            ]}
            compact={isBusy || status === 'error'}
            meta={
              [status === 'success' && label ? `Offer on ${label}` : label, durationText].filter(Boolean).join(' · ') ||
              undefined
            }
            price={price ? <SubjectAmount>{amountLabel}</SubjectAmount> : undefined}
            priceSub={
              usdValue !== null
                ? `≈ $${usdValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : undefined
            }
          />
        )
      }
      footer={getFooter()}
      footerHint={busyScreen ? getBusyHint(busyScreen) : undefined}
      overlay={
        isDatePickerOpen ? (
          <DatePicker onSelect={form.selectExpiryDate} onClose={form.closeDatePicker} className='w-full' />
        ) : null
      }
      className={cn(isDatePickerOpen && 'min-h-120')}
    >
      {getModalContent()}
    </ModalShell>
  )
}

export default CreateOfferModal
