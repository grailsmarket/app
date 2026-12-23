import React from 'react'
import { cn } from '@/utils/tailwind'
import PriceComponent from '@/components/ui/price'
import { formatExpiryDate } from '@/utils/time/formatExpiryDate'
import { DomainListingType, MarketplaceDomainType, RegistrationStatus } from '@/types/domains'
import { ALL_MARKETPLACE_COLUMNS } from '@/constants/domains/marketplaceDomains'
import { calculateRegistrationPrice } from '@/utils/calculateRegistrationPrice'
import useETHPrice from '@/hooks/useETHPrice'
import { useExpiryCountdown } from '@/hooks/useExpiryCountdown'
import { GRACE_PERIOD, PREMIUM, REGISTERABLE_STATUSES, UNREGISTERED } from '@/constants/domains/registrationStatuses'
import Tooltip from '@/components/ui/tooltip'
import { fetchAccount, truncateAddress } from 'ethereum-identity-kit'
import { useQuery } from '@tanstack/react-query'
import { beautifyName } from '@/lib/ens'
import { getRegistrationDates } from '@/utils/getRegistrationStatus'
import { accountQueryKey } from '@/utils/queryKeys'

interface PriceProps {
  domain: MarketplaceDomainType
  listing: DomainListingType
  registrationStatus: RegistrationStatus
  columnCount: number
  index: number
  showGracePeriod?: boolean
}

const Price: React.FC<PriceProps> = ({
  domain,
  listing,
  registrationStatus,
  columnCount,
  index,
  showGracePeriod = false,
}) => {
  const { ethPrice } = useETHPrice()
  const { name, expiry_date } = domain
  const { graceEndsAt } = getRegistrationDates(domain)
  // Only use 'premium' type for premium names, null for others (no grace period in table Price component)
  const countdownType =
    registrationStatus === PREMIUM ? 'premium' : registrationStatus === GRACE_PERIOD && showGracePeriod ? 'grace' : null
  const { premiumPrice, timeLeftString } = useExpiryCountdown(domain, countdownType)
  const regPrice = calculateRegistrationPrice(name, ethPrice)

  const { data: brokerAccount } = useQuery({
    queryKey: accountQueryKey(listing?.broker_address),
    queryFn: async () => {
      if (!listing?.broker_address) return null
      const response = await fetchAccount(listing.broker_address)
      return response
    },
    enabled: !!listing?.broker_address,
  })

  if (REGISTERABLE_STATUSES.includes(registrationStatus)) {
    return (
      <div className={cn(ALL_MARKETPLACE_COLUMNS['price'].getWidth(columnCount), 'text-md flex flex-col gap-px')}>
        <div>
          <span
            className={cn(
              'flex items-center gap-px font-semibold',
              registrationStatus === PREMIUM ? 'text-premium' : 'text-available'
            )}
          >
            {registrationStatus === PREMIUM ? (
              <>
                <span>$</span>
                <span>
                  {premiumPrice.toLocaleString(navigator.language, {
                    maximumFractionDigits: 2,
                    minimumFractionDigits: 2,
                  })}
                </span>
                <span>+</span>
                <span className='text-md text-neutral font-medium'>
                  ${regPrice.usd.toLocaleString(navigator.language, { maximumFractionDigits: 0 })}/yr
                </span>
              </>
            ) : (
              <>
                <span>$</span>
                <span>{regPrice.usd.toLocaleString(navigator.language, { maximumFractionDigits: 0 })}</span>
                <span className='text-neutral font-medium'>&nbsp;/&nbsp;yr</span>
              </>
            )}
          </span>
        </div>
        {registrationStatus === PREMIUM && timeLeftString && (
          <p className='text-premium/70 text-sm font-medium text-nowrap tabular-nums'>
            Premium&nbsp;({timeLeftString})
          </p>
        )}
        {registrationStatus === UNREGISTERED && <p className='text-available text-sm font-medium'>Available</p>}
      </div>
    )
  }

  if (registrationStatus === GRACE_PERIOD && showGracePeriod) {
    return (
      <div className={cn(ALL_MARKETPLACE_COLUMNS['price'].getWidth(columnCount), 'text-md flex flex-col gap-px')}>
        <Tooltip
          label={
            graceEndsAt
              ? `Ends ${formatExpiryDate(graceEndsAt, { includeTime: true, dateDivider: '/' })}`
              : 'Grace period'
          }
          align='left'
          position={index === 0 ? 'bottom' : 'top'}
        >
          <p className='text-md text-grace font-medium tabular-nums'>
            Grace {timeLeftString ? `(${timeLeftString.padStart(2, '0')})` : ''}
          </p>
        </Tooltip>
        {expiry_date && (
          <p className='text-md text-neutral font-semibold'>
            <span className='hidden @[26.25rem]/app:inline'>Expiry</span>{' '}
            {formatExpiryDate(expiry_date, { includeTime: false, dateDivider: '/' })}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className={cn(ALL_MARKETPLACE_COLUMNS['price'].getWidth(columnCount), 'text-md flex flex-col gap-px')}>
      {listing && (
        <>
          <div className='flex items-center gap-1.5'>
            <PriceComponent
              price={listing.price || listing.price_wei}
              currencyAddress={listing.currency_address}
              tooltipPosition={index === 0 ? 'bottom' : 'top'}
              iconSize='16px'
            />
            {listing.broker_address && listing.broker_fee_bps && (
              <Tooltip
                label={`${brokerAccount?.ens?.name ? beautifyName(brokerAccount?.ens?.name) : truncateAddress(listing.broker_address)} - ${listing.broker_fee_bps / 100}%`}
                position={index === 0 ? 'bottom' : 'top'}
                align='left'
              >
                <p className='bg-primary/20 text-primary hover:bg-primary/30 rounded-sm px-1 py-0.5 text-xs font-semibold transition-colors @[40rem]/app:px-1.5'>
                  Broker<span className='hidden @[40rem]/app:inline'>ed</span>
                </p>
              </Tooltip>
            )}
          </div>
          {listing.expires_at && (
            <p className='text-md text-neutral'>
              <span className='hidden @[26.25rem]/app:inline'>Ends</span>{' '}
              {formatExpiryDate(listing.expires_at, { includeTime: false, dateDivider: '/' })}
            </p>
          )}
        </>
      )}
    </div>
  )
}

export default Price
