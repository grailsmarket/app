'use client'

import { activeChain } from '@/constants/web3/chain'
import Image from 'next/image'
import React, { useContext, useState } from 'react'
import { EmbeddedScrollContext } from '@/hooks/useVirtualScroll'
import LoadingCell from '@/components/ui/loadingCell'
import { MarketplaceDomainType, RegistrationStatus } from '@/types/domains'
import User from '@/components/ui/user'
import CopyIcon from 'public/icons/copy.svg'
import CheckIcon from 'public/icons/check.svg'
import { formatExpiryDate } from '@/utils/time/formatExpiryDate'
import {
  PREMIUM,
  GRACE_PERIOD,
  UNREGISTERED,
  REGISTERED_STATUSES,
  REGISTERABLE_STATUSES,
  REGISTERED,
} from '@/constants/domains/registrationStatuses'
import { beautifyName } from '@/lib/ens'
import NameImage from '@/components/ui/nameImage'
import NameVersionBadge from '@/components/ui/nameVersionBadge'
import PrimaryButton from '@/components/ui/buttons/primary'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { setBulkRenewalModalDomains, setBulkRenewalModalOpen } from '@/state/reducers/modals/bulkRenewalModal'
import { setTransferModalDomains, setTransferModalOpen } from '@/state/reducers/modals/transferModal'
import { useUserContext } from '@/context/user'
import { accountQueryKey } from '@/utils/queryKeys'
import { useConnectModal } from '@rainbow-me/rainbowkit'
import SecondaryButton from '@/components/ui/buttons/secondary'
import { cn } from '@/utils/tailwind'
import { useExpiryCountdown } from '@/hooks/useExpiryCountdown'
import { fetchAccount, truncateAddress } from 'ethereum-identity-kit'
import ENS_LOGO from 'public/logos/ens-circle.svg'
import OPENSEA_LOGO from 'public/logos/opensea.svg'
import ETHERSCAN_LOGO from 'public/logos/etherscan.svg'
import { checkIfWrapped } from '@/api/domains/checkIfWrapped'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Tooltip from '@/components/ui/tooltip'
import { useRouter } from 'next/navigation'
import { getRegistrationDates } from '@/utils/getRegistrationStatus'
import CartIcon from '@/components/domains/table/components/CartIcon'
import useCartDomains from '@/hooks/useCartDomains'
import RefreshIcon from 'public/icons/refresh.svg'
import { invalidateNameMetadataCache } from '@/api/name/invalidateMetadataCache'
import { markImageForRefresh, selectImageRefreshKey } from '@/state/reducers/imageRefresh'
import { config } from '@/lib/config'

interface NameDetailsProps {
  name: string
  nameDetails?: MarketplaceDomainType | null
  nameDetailsIsLoading: boolean
  registrationStatus: RegistrationStatus
  registrationStatusIsLoading?: boolean
  registrationExpiryDate?: string | null
  isSubname: boolean
  isOwnerOrV1Manager: boolean
  openEditMetadataModal: () => void
  isRecordEditorReady: boolean
  openMigrationModal: () => void
}

const PrimaryDetails: React.FC<NameDetailsProps> = ({
  name,
  nameDetails,
  nameDetailsIsLoading,
  registrationStatus,
  registrationStatusIsLoading = false,
  registrationExpiryDate,
  isSubname,
  isOwnerOrV1Manager,
  openEditMetadataModal,
  isRecordEditorReady,
  openMigrationModal,
}) => {
  const [isOwnerCopied, setIsOwnerCopied] = useState(false)
  const [isRefreshingMetadata, setIsRefreshingMetadata] = useState(false)

  // Determine countdown type based on registration status
  const countdownType =
    registrationStatus === PREMIUM ? 'premium' : registrationStatus === GRACE_PERIOD ? 'grace' : null
  const useNameGracePeriod = registrationStatus === GRACE_PERIOD && !!nameDetails?.expiry_date
  const countdownExpiryDate = useNameGracePeriod
    ? nameDetails.expiry_date
    : (registrationExpiryDate ?? nameDetails?.expiry_date ?? null)
  const countdownVersion = useNameGracePeriod || registrationExpiryDate === undefined ? (nameDetails?.version ?? 1) : 2
  const registrationDetails = {
    ...(countdownVersion === nameDetails?.version && countdownExpiryDate === nameDetails?.expiry_date
      ? nameDetails
      : undefined),
    expiry_date: countdownExpiryDate,
    version: countdownVersion,
  }
  const { timeLeftString } = useExpiryCountdown(registrationDetails, countdownType)
  const { graceEndsAt } = getRegistrationDates(registrationDetails)

  const embedded = !!useContext(EmbeddedScrollContext)
  const { data: isWrapped } = useQuery({
    queryKey: embedded ? ['dashboard', 'isWrapped', name] : ['isWrapped', name],
    queryFn: () => checkIfWrapped(name, embedded ? `${config.grailsApiUrl}/subgraph` : undefined),
  })

  // v2 names are ERC1155 tokens on the ETHRegistry; v1 names live on the BaseRegistrar or NameWrapper
  const tokenContract = (
    nameDetails?.version === 2 ? config.ensV2Registry : isWrapped ? config.ensNameWrapper : config.ensRegistrar
  ).toLowerCase()

  const { data: ownerAccount } = useQuery({
    queryKey: accountQueryKey(nameDetails?.owner),
    queryFn: () => fetchAccount(nameDetails?.owner as `0x${string}`),
    enabled: !!nameDetails?.owner,
  })

  const router = useRouter()
  const queryClient = useQueryClient()
  const dispatch = useAppDispatch()
  const { onSelect: toggleCart } = useCartDomains()
  const { userAddress, authStatus } = useUserContext()
  const { openConnectModal } = useConnectModal()
  const pendingRefreshKey = useAppSelector(selectImageRefreshKey(name))

  const openExtendNameModal = () => {
    if (!userAddress) {
      openConnectModal?.()
      return
    }
    if (!nameDetails) return
    dispatch(setBulkRenewalModalDomains([nameDetails]))
    dispatch(setBulkRenewalModalOpen(true))
  }

  const openTransferModal = () => {
    if (!userAddress || authStatus !== 'authenticated') {
      openConnectModal?.()
      return
    }

    if (!nameDetails) return

    dispatch(
      setTransferModalDomains([
        {
          name: nameDetails.name,
          tokenId: nameDetails.token_id,
          version: nameDetails.version,
          owner: nameDetails.owner,
          expiry_date: nameDetails.expiry_date,
        },
      ])
    )
    dispatch(setTransferModalOpen(true))
  }

  const isOwner = !!userAddress && userAddress.toLowerCase() === nameDetails?.owner?.toLowerCase()

  const refreshMetadata = async () => {
    if (isRefreshingMetadata) return

    try {
      setIsRefreshingMetadata(true)
      await invalidateNameMetadataCache(name)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['name', 'metadata', name] }),
        queryClient.invalidateQueries({ queryKey: ['name', 'details', name] }),
        queryClient.invalidateQueries({ queryKey: ['name', 'roles', name] }),
      ])
      dispatch(markImageForRefresh(name))
    } catch (error) {
      console.error('Failed to refresh metadata:', error)
    } finally {
      setIsRefreshingMetadata(false)
    }
  }

  return (
    <div className='bg-secondary border-tertiary flex flex-col @[40rem]/app:rounded-lg @[40rem]/app:border-2'>
      <div className='bg-tertiary relative h-fit w-full'>
        {nameDetails?.token_id && (
          <NameImage
            name={nameDetails.name}
            tokenId={nameDetails.token_id}
            version={nameDetails.version}
            expiryDate={nameDetails.expiry_date}
            forceRegStatus={registrationStatus}
            forceRefreshKey={pendingRefreshKey}
            className='bg-tertiary mx-auto aspect-square w-full max-w-lg'
          />
        )}
        {nameDetailsIsLoading && <LoadingCell height='100%' width='100%' className='aspect-square' />}
        {!REGISTERABLE_STATUSES.includes(registrationStatus) && (
          <div className='absolute top-2 right-2 z-10'>
            <NameVersionBadge version={nameDetails?.version} align='right' />
          </div>
        )}
      </div>

      <div className='p-lg flex flex-col items-center gap-3 @[64rem]/app:pt-5'>
        {isOwner && nameDetails?.version === 1 && REGISTERED_STATUSES.includes(registrationStatus) && (
          <PrimaryButton
            onClick={openMigrationModal}
            className='w-full text-lg'
            disabled={authStatus !== 'authenticated' || !isRecordEditorReady}
          >
            Migrate to V2
          </PrimaryButton>
        )}
        {REGISTERED_STATUSES.includes(registrationStatus) && (isOwnerOrV1Manager || !isSubname) && (
          <div className='flex w-full flex-row items-center justify-between gap-2'>
            {!isSubname && (
              <PrimaryButton onClick={openExtendNameModal} className='w-full text-lg'>
                Extend
              </PrimaryButton>
            )}
            {isOwner && registrationStatus === REGISTERED && (
              <SecondaryButton
                onClick={openTransferModal}
                className='w-full text-lg'
                disabled={authStatus !== 'authenticated'}
              >
                Transfer
              </SecondaryButton>
            )}
            {isOwnerOrV1Manager && registrationStatus === REGISTERED && (
              <SecondaryButton
                onClick={openEditMetadataModal}
                className='w-full text-lg'
                disabled={authStatus !== 'authenticated' || !isRecordEditorReady}
              >
                Edit
              </SecondaryButton>
            )}
            {nameDetails && !isOwner && (
              <button
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  toggleCart(e, nameDetails)
                }}
              >
                <CartIcon
                  domain={nameDetails}
                  hasBorder={true}
                  includeText={false}
                  className='flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-sm transition-colors @[48rem]/app:min-h-10! @[48rem]/app:min-w-10!'
                />
              </button>
            )}
          </div>
        )}
        <div className='flex w-full flex-row items-center justify-between gap-2'>
          <CopyValue
            value={nameDetails?.name ? beautifyName(nameDetails.name) : name}
            canCopy={true}
            truncateValue={false}
            className='text-2xl font-bold @[48rem]/app:text-3xl'
            containerClassName='max-w-[calc(100%-52px)]!'
          />
          <Tooltip label='Refresh metadata' align='right' position='top'>
            <button
              type='button'
              className='bg-tertiary hover:bg-foreground/15 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-sm transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 @[48rem]/app:h-10 @[48rem]/app:w-10'
              onClick={refreshMetadata}
              disabled={isRefreshingMetadata || !nameDetails?.name}
              aria-label='Refresh metadata'
            >
              <Image
                src={RefreshIcon}
                alt=''
                width={20}
                height={20}
                className={cn('h-5 w-5', isRefreshingMetadata && 'animate-spin')}
              />
            </button>
          </Tooltip>
        </div>
        {nameDetailsIsLoading ? (
          <div className='border-neutral flex w-full flex-row items-center justify-between gap-2 border-l-2 pt-0.5 pl-2'>
            <LoadingCell height='26px' width='128px' />
            <LoadingCell height='20px' width='110px' />
          </div>
        ) : (
          nameDetails?.owner && (
            <div className='border-neutral flex w-full flex-row items-center justify-between gap-2 border-l-2 pt-0.5 pl-2'>
              <div className='flex flex-col items-start gap-0.5'>
                <div className='flex flex-row items-center gap-2'>
                  {nameDetails?.owner && <User address={nameDetails.owner} alignTooltip='left' />}
                  {nameDetails?.owner && ownerAccount?.ens?.name && (
                    <Image
                      src={isOwnerCopied ? CheckIcon : CopyIcon}
                      alt='Copy'
                      className='h-4 w-4 cursor-pointer hover:opacity-80'
                      width={16}
                      height={16}
                      onClick={async () => {
                        if (!ownerAccount?.ens?.name) return
                        navigator.clipboard.writeText(ownerAccount?.ens?.name)
                        setIsOwnerCopied(true)
                        setTimeout(() => {
                          setIsOwnerCopied(false)
                        }, 2000)
                      }}
                    />
                  )}
                </div>
                <div className='pt-1 @[40rem]/app:hidden'>
                  <CopyValue
                    value={nameDetails.owner}
                    canCopy={true}
                    truncateValue={true}
                    className='text-neutral text-lg'
                  />
                </div>
                <p className='text-neutral text-lg font-medium'>
                  {REGISTERABLE_STATUSES.includes(registrationStatus) ? 'Previous Owner' : 'Owner'}
                </p>
              </div>
              <div className='hidden @[40rem]/app:block'>
                <CopyValue value={nameDetails.owner} canCopy={true} truncateValue={true} className='text-neutral' />
              </div>
            </div>
          )
        )}
        <div className='grid w-full grid-cols-2 gap-2 py-2'>
          <div className='border-neutral z-10 flex h-fit flex-col items-start border-l-2 pl-2'>
            {nameDetailsIsLoading ? (
              <LoadingCell height='44px' width='128px' />
            ) : (
              <>
                <p className='text-xl font-semibold'>
                  {nameDetails?.expiry_date
                    ? formatExpiryDate(nameDetails?.expiry_date, { includeTime: false, dateDivider: '/' })
                    : '-'}
                </p>
                <p className='text-neutral text-lg font-medium'>Expiration</p>
              </>
            )}
          </div>
          {!isSubname && (
            <div className='border-neutral z-10 flex h-fit flex-col items-start border-l-2 pl-2'>
              {nameDetailsIsLoading || registrationStatusIsLoading ? (
                <LoadingCell height='44px' width='128px' />
              ) : (
                <>
                  {registrationStatus === GRACE_PERIOD ? (
                    <Tooltip
                      label={
                        graceEndsAt
                          ? `Ends ${formatExpiryDate(graceEndsAt, { includeTime: true, dateDivider: '/' })}`
                          : 'Grace period'
                      }
                      align='right'
                      position='top'
                    >
                      <p className='text-grace text-xl font-medium tabular-nums'>
                        Grace {timeLeftString ? `(${timeLeftString})` : ''}
                      </p>
                    </Tooltip>
                  ) : (
                    <p
                      className={`cursor-pointer text-xl font-semibold tabular-nums hover:opacity-80 ${registrationStatus === PREMIUM ? 'text-premium' : registrationStatus === UNREGISTERED ? 'text-available' : 'text-foreground/70 cursor-text hover:opacity-100'}`}
                      onClick={() => {
                        if (registrationStatus === PREMIUM || registrationStatus === UNREGISTERED) {
                          router.push(`/marketplace?tab=${registrationStatus.toLowerCase()}&sort=expiry_date_asc`)
                        }
                      }}
                    >
                      {registrationStatus}
                      {timeLeftString && registrationStatus === PREMIUM && <> ({timeLeftString})</>}
                    </p>
                  )}
                  <p className='text-neutral text-lg font-medium'>Status</p>
                </>
              )}
            </div>
          )}
        </div>
        <div className='grid w-full grid-cols-3 flex-row gap-2'>
          <button
            className='flex h-9 w-full cursor-pointer items-center justify-center rounded-sm bg-[#0080BC] hover:opacity-80 @[40rem]/app:h-10'
            onClick={() => {
              window.open(`https://app.ens.domains/${name}?referrer=${config.ensReferrerAddress}`, '_blank')
            }}
          >
            <Image
              src={ENS_LOGO}
              alt='ENS Logo'
              width={28}
              height={28}
              className='h-7.5 w-7.5 @[40rem]/app:h-8.5 @[40rem]/app:w-8.5'
            />
          </button>
          <button
            className='flex h-9 w-full cursor-pointer items-center justify-center rounded-sm bg-[#0086FF] hover:opacity-80 @[40rem]/app:h-10'
            onClick={() => {
              window.open(`https://opensea.io/item/ethereum/${tokenContract}/${nameDetails?.token_id}`, '_blank')
            }}
          >
            <Image
              src={OPENSEA_LOGO}
              alt='Opensea Logo'
              width={28}
              height={28}
              className='h-7.5 w-7.5 @[40rem]/app:h-8.5 @[40rem]/app:w-8.5'
            />
          </button>
          {/* <button
            className='flex h-9 w-1/4 cursor-pointer items-center justify-center rounded-sm bg-[#895a01] hover:opacity-80 @[40rem]/app:h-10'
            onClick={() => {
              window.open(`https://ensvision.com/name/${name}`, '_blank')
            }}
          >
            <Image
              src={ENSVISION_LOGO}
              alt='ENS Vision Logo'
              width={28}
              height={28}
              className='h-6 w-6 @[40rem]/app:h-7 @[40rem]/app:w-7'
            />
          </button> */}
          <button
            className='flex h-9 w-full cursor-pointer items-center justify-center rounded-sm bg-[#293e70] hover:opacity-80 @[40rem]/app:h-10'
            onClick={() => {
              window.open(
                `${activeChain.blockExplorers.default.url}/token/${tokenContract}?a=${nameDetails?.token_id as `0x${string}`}`,
                '_blank'
              )
            }}
          >
            <Image src={ETHERSCAN_LOGO} alt='ENS Vision Logo' width={28} height={28} className='h-6.5 w-6.5' />
          </button>
        </div>
      </div>
    </div>
  )
}

export const CopyValue = ({
  value,
  canCopy,
  truncateValue,
  className,
  containerClassName,
}: {
  value: string
  canCopy: boolean
  truncateValue?: boolean
  className?: string
  containerClassName?: string
}) => {
  const [isCopied, setIsCopied] = useState(false)
  const handleCopy = (value: string) => {
    navigator.clipboard.writeText(value)
    setIsCopied(true)
    setTimeout(() => {
      setIsCopied(false)
    }, 2000)
  }

  return (
    <div
      className={cn('flex max-w-full cursor-pointer flex-row items-center gap-1.5', containerClassName)}
      onClick={() => {
        if (canCopy) handleCopy(value)
      }}
    >
      <p className={cn('max-w-[calc(100%-16px)] truncate', className)}>
        {truncateValue && value ? truncateAddress(value as `0x${string}`) : value}
      </p>
      {canCopy && <Image src={isCopied ? CheckIcon : CopyIcon} alt='Copy' className='h-3.5 w-3.5' />}
    </div>
  )
}

export default PrimaryDetails
