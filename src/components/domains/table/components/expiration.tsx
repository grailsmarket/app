import React from 'react'
import { cn } from '@/utils/tailwind'
import { ALL_MARKETPLACE_COLUMNS } from '@/constants/domains/marketplaceDomains'
import { MarketplaceDomainType, RegistrationStatus } from '@/types/domains'
import { formatExpiryDate } from '@/utils/time/formatExpiryDate'
import { GRACE_PERIOD, UNREGISTERED } from '@/constants/domains/registrationStatuses'
import { useExpiryCountdown } from '@/hooks/useExpiryCountdown'
import { getRegistrationDates } from '@/utils/getRegistrationStatus'
import Tooltip from '@/components/ui/tooltip'

interface ExpirationProps {
  domain: MarketplaceDomainType
  columnCount: number
  index: number
  registrationStatus: RegistrationStatus
}

const Expiration: React.FC<ExpirationProps> = ({ domain, columnCount, registrationStatus, index }) => {
  const countdownType = registrationStatus === GRACE_PERIOD ? 'grace' : null
  const { timeLeftString } = useExpiryCountdown(domain, countdownType)
  const { graceEndsAt } = getRegistrationDates(domain)

  if (registrationStatus === GRACE_PERIOD) {
    return (
      <div className={cn(ALL_MARKETPLACE_COLUMNS['expires'].getWidth(columnCount), 'text-md flex flex-col gap-px')}>
        <Tooltip
          label={
            graceEndsAt
              ? `Ends ${formatExpiryDate(graceEndsAt, { includeTime: true, dateDivider: '/' })}`
              : 'Grace period'
          }
          align='right'
          position={index === 0 ? 'bottom' : 'top'}
        >
          <p className='text-md text-grace font-medium'>Grace {timeLeftString ? `(${timeLeftString})` : ''}</p>
        </Tooltip>
        {domain.expiry_date && (
          <p className='text-md font-semibold'>
            <span className='hidden @[26.25rem]/app:inline'>Expiry</span>{' '}
            {formatExpiryDate(domain.expiry_date, { includeTime: false, dateDivider: '/' })}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className={cn(ALL_MARKETPLACE_COLUMNS['expires'].getWidth(columnCount))}>
      {domain.expiry_date && registrationStatus !== UNREGISTERED && (
        <p className='text-light-600 text-md font-bold'>{formatExpiryDate(domain.expiry_date)}</p>
      )}
    </div>
  )
}

export default Expiration
