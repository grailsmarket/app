import { useId } from 'react'
import Image from 'next/image'
import Dropdown, { DropdownOption } from '@/components/ui/dropdown'
import Input from '@/components/ui/input'
import Tooltip from '@/components/ui/tooltip'
import FilterSelector from '@/components/filters/components/FilterSelector'
import RevokeApprovalsNotice from '@/components/compromised/revokeApprovalsNotice'
import PrimaryButton from '@/components/ui/buttons/primary'
import SecondaryButton from '@/components/ui/buttons/secondary'
import { modalActionClassName, modalPrimaryActionClassName } from '@/components/ui/modal/modalShell'
import { DAY_IN_SECONDS, WEEK_IN_SECONDS, MONTH_IN_SECONDS } from '@/constants/time'
import { cn } from '@/utils/tailwind'
import Calendar from 'public/icons/calendar.svg'
import WrappedEtherIcon from 'public/tokens/weth-circle.svg'
import UsdcIcon from 'public/tokens/usdc.svg'
import OpenSeaIcon from 'public/logos/opensea.svg'
import GrailsIcon from 'public/logo.svg'
import type useOfferForm from './useOfferForm'

type OfferForm = ReturnType<typeof useOfferForm>

const currencyOptions: DropdownOption[] = [
  { value: 'WETH', label: 'WETH (Wrapped Ether)', icon: WrappedEtherIcon },
  { value: 'USDC', label: 'USDC (USD Coin)', icon: UsdcIcon },
]

interface OfferReviewFormProps {
  ensName: string
  form: OfferForm
}

const OfferReviewForm: React.FC<OfferReviewFormProps> = ({ ensName, form }) => {
  const privacyId = useId()
  const {
    openedAt,
    expiryDate,
    selectExpiryDate,
    selectedMarketplace,
    toggleMarketplace,
    isPrivate,
    togglePrivate,
    currency,
    setCurrency,
    price,
    setPrice,
    currentBalanceFormatted,
    isCompromiseBlocked,
    approvalCheck,
  } = form

  const maxPrice = parseFloat(currentBalanceFormatted)
  const durationOptions: DropdownOption[] = [
    { value: openedAt + DAY_IN_SECONDS, label: '1 Day' },
    { value: openedAt + WEEK_IN_SECONDS, label: '1 Week' },
    { value: openedAt + MONTH_IN_SECONDS, label: '1 Month' },
    { value: openedAt + MONTH_IN_SECONDS * 3, label: '3 Months' },
    { value: 0, label: 'Custom' },
  ]

  return (
    <div className='space-y-3'>
      <div className='px-md flex w-full items-center justify-between gap-2'>
        <p className='font-sedan-sc text-2xl'>Name</p>
        <p className='max-w-2/3 truncate font-semibold'>{ensName}</p>
      </div>
      <div className='border-tertiary p-md flex flex-col gap-1 rounded-md border'>
        <label className='p-md mb-2 block pb-0 text-xl font-medium'>Marketplace</label>
        <div className='flex flex-col gap-0.5'>
          <div
            onClick={() => toggleMarketplace('grails')}
            className='p-md hover:bg-secondary flex w-full cursor-pointer items-center justify-between rounded-md transition-colors'
          >
            <div className='flex items-center gap-2'>
              <Image src={GrailsIcon} alt='Grails' width={24} height={24} />
              <p className='font-sedan-sc text-2xl'>Grails</p>
            </div>
            <FilterSelector
              onClick={() => toggleMarketplace('grails')}
              isActive={selectedMarketplace.includes('grails')}
            />
          </div>
          <Tooltip
            label='Private offers unavailable on Opensea'
            position='top'
            align='right'
            showTooltip={isPrivate}
            labelClassName='mr-2'
          >
            <div
              onClick={() => toggleMarketplace('opensea')}
              className={cn(
                'hover:bg-primary/10 flex w-full cursor-pointer items-center justify-between rounded-md p-2 transition-colors',
                isPrivate && 'pointer-events-none cursor-not-allowed opacity-50'
              )}
            >
              <div className='flex items-center gap-2'>
                <Image src={OpenSeaIcon} alt='OpenSea' width={24} height={24} />
                <p className='text-xl font-bold'>OpenSea</p>
              </div>
              <FilterSelector
                onClick={() => toggleMarketplace('opensea')}
                isActive={selectedMarketplace.includes('opensea')}
              />
            </div>
          </Tooltip>
        </div>
      </div>

      <div className='z-20 flex flex-col gap-2'>
        <Dropdown
          label='Duration'
          placeholder='Select a duration'
          options={durationOptions}
          value={expiryDate}
          onSelect={(value) => selectExpiryDate(Number(value))}
        />
        <button
          onClick={() => selectExpiryDate(0)}
          className='text-primary mx-auto flex cursor-pointer flex-row items-center gap-2 transition-opacity hover:opacity-80'
        >
          <p>Select a custom date</p>
          <Image src={Calendar} alt='calendar' width={18} height={18} />
        </button>
      </div>

      <div className='z-0'>
        <Dropdown
          label='Currency'
          options={currencyOptions}
          value={currency}
          onSelect={(value) => setCurrency(value as 'WETH' | 'USDC')}
          dropdownPosition='top'
        />
      </div>

      <div>
        <Input
          type='number'
          label='Price'
          value={price}
          onChange={(e) => {
            const value = e.target.value
            setPrice(value === '' ? '' : Math.min(Number(value), maxPrice))
          }}
          placeholder='0.1'
          min={0}
          step={0.001}
          max={maxPrice}
        />
        <div className='py-sm px-md mt-1 flex items-center justify-between'>
          <p className='text-md text-gray-400'>
            Balance: {currentBalanceFormatted} {currency}
          </p>
          <button className='flex items-center justify-center text-sm font-bold' onClick={() => setPrice(maxPrice)}>
            Max Offer
          </button>
        </div>
      </div>

      {selectedMarketplace.includes('grails') && (
        <div className='border-tertiary flex w-full items-center justify-between gap-2 rounded-md border p-3'>
          <div className='flex flex-col gap-0.5'>
            <label htmlFor={privacyId} className='text-md font-semibold'>
              Private Grails Offer
            </label>
            <p id={`${privacyId}-description`} className='text-neutral text-sm font-medium'>
              Only visible to you and the owner of the name on Grails.
            </p>
          </div>
          <input
            id={privacyId}
            type='checkbox'
            aria-describedby={`${privacyId}-description`}
            checked={isPrivate}
            onChange={(e) => togglePrivate(e.target.checked)}
            className='toggle min-w-13'
          />
        </div>
      )}

      <div className='text-center text-sm text-gray-400'>
        By making an offer, you&apos;re committing to purchase this NFT if the seller accepts. The offer will be signed
        with your wallet.
      </div>

      {isCompromiseBlocked && (
        <div className='rounded-lg border border-red-500/20 bg-red-900/20 p-3'>
          <p className='text-md text-red-400'>
            This name was reported stolen. Only the original owner can make offers on it.
          </p>
        </div>
      )}

      {!isCompromiseBlocked && <RevokeApprovalsNotice approvalCheck={approvalCheck} />}
    </div>
  )
}

interface OfferReviewActionsProps {
  form: OfferForm
  isLoading: boolean
  onSubmit: React.MouseEventHandler
  onClose: () => void
}

export const OfferReviewActions: React.FC<OfferReviewActionsProps> = ({ form, isLoading, onSubmit, onClose }) => {
  const { price, selectedMarketplace, currency, hasSufficientBalance } = form

  return (
    <>
      <PrimaryButton
        disabled={isLoading || !price || selectedMarketplace.length === 0 || !hasSufficientBalance}
        onClick={onSubmit}
        className={modalPrimaryActionClassName}
      >
        {!hasSufficientBalance ? `Insufficient ${currency} Balance` : isLoading ? 'Submitting Offer...' : 'Make Offer'}
      </PrimaryButton>
      <SecondaryButton onClick={onClose} className={modalActionClassName}>
        Close
      </SecondaryButton>
    </>
  )
}

export default OfferReviewForm
