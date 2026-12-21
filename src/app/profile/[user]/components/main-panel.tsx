'use client'

import React, { Suspense, useContext, useEffect } from 'react'
import { FilterProvider } from '@/context/filters'
import { Address, isAddress } from 'viem'
import FilterPanel from '@/components/filters'
import DomainPanel from './domains'
import TabSwitcher from './tabSwitcher'
import { fetchAccount } from 'ethereum-identity-kit'
import { useIsClient } from 'ethereum-identity-kit'
import { useResponsiveSize } from '@/hooks/useResponsiveSize'
import ActivityPanel from './activity'
import BrokerPanel from './brokerPanel'
import { useQuery } from '@tanstack/react-query'
import OfferPanel from './offerPanel'
import { changeTab, selectUserProfile } from '@/state/reducers/portfolio/profile'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { useUserContext } from '@/context/user'
import { PROFILE_TABS } from '@/constants/domains/portfolio/tabs'
import ActionButtons from './actionButtons'
import { useFilterRouter } from '@/hooks/filters/useFilterRouter'
import { accountQueryKey } from '@/utils/queryKeys'
import { EmbeddedScrollContext } from '@/hooks/useVirtualScroll'
import { cn } from '@/utils/tailwind'

interface Props {
  user: string
  list?: number
  resolvedOwner?: Address
}

const MainPanel: React.FC<Props> = ({ user, list, resolvedOwner }) => {
  const { userAddress, authStatus } = useUserContext()
  const { selectedTab } = useAppSelector(selectUserProfile)
  const embedded = !!useContext(EmbeddedScrollContext)
  const profileTab = selectedTab.value
  const routeAddress = isAddress(user, { strict: false }) ? user : undefined
  const { data: fetchedUserAccount, isLoading } = useQuery({
    queryKey: list === undefined ? accountQueryKey(user) : ['listAccount', list],
    queryFn: async () => {
      const account = await fetchAccount(user, list)
      return account?.address ? account : null
    },
    enabled: !routeAddress && !resolvedOwner,
  })
  const owner = routeAddress ?? resolvedOwner ?? fetchedUserAccount?.address
  const address = owner && isAddress(owner, { strict: false }) ? (owner.toLowerCase() as Address) : undefined
  const isMyProfile = !!address && authStatus === 'authenticated' && address === userAddress?.toLowerCase()

  if (!address) {
    return (
      <p className='p-4' role='status'>
        {isLoading ? 'Loading profile…' : 'Could not resolve this profile’s address.'}
      </p>
    )
  }

  const showDomainsPanel =
    profileTab === 'domains' ||
    profileTab === 'watchlist' ||
    profileTab === 'listings' ||
    profileTab === 'grace' ||
    profileTab === 'expired'
  const showOfferPanel = profileTab === 'sent_offers' || profileTab === 'received_offers'
  const showActivityPanel = profileTab === 'activity'
  const showBrokerPanel = profileTab === 'broker'

  return (
    <Suspense>
      <FilterProvider
        key={address}
        embedded={embedded}
        filterType='profile'
        profileTab={selectedTab}
        profileAddress={address}
      >
        <div className='w-full'>
          <div className='z-10 w-full'>
            <div
              className={cn(
                'bg-background relative flex w-full flex-col gap-0',
                embedded
                  ? 'min-h-full [&_.transition-top]:top-12! @[48rem]/app:[&_.transition-top]:top-14! [&>div:first-child]:top-0!'
                  : 'min-h-[calc(100dvh-56px)] md:min-h-[calc(100dvh-70px)]'
              )}
            >
              <TabSwitcher user={address} />
              <div className='relative flex w-full flex-row gap-0 transition-all duration-300'>
                <FilterPanel embedded={embedded} />
                <ProfileContent
                  key={profileTab}
                  userAddress={address}
                  showDomainsPanel={showDomainsPanel}
                  showOfferPanel={showOfferPanel}
                  showActivityPanel={showActivityPanel}
                  showBrokerPanel={showBrokerPanel}
                  isMyProfile={isMyProfile}
                />
              </div>
              {!embedded && <ActionButtons />}
            </div>
          </div>
        </div>
      </FilterProvider>
    </Suspense>
  )
}

// Inner component to access filter state from context
interface ProfileContentProps {
  userAddress: Address | undefined
  showDomainsPanel: boolean
  showOfferPanel: boolean
  showActivityPanel: boolean
  showBrokerPanel: boolean
  isMyProfile: boolean
}

const ProfileContent: React.FC<ProfileContentProps> = ({
  userAddress,
  showDomainsPanel,
  showOfferPanel,
  showActivityPanel,
  showBrokerPanel,
  isMyProfile,
}) => {
  const isClient = useIsClient()
  const { width: responsiveWidth } = useResponsiveSize()
  const { selectors, profileTab } = useFilterRouter()
  const dispatch = useAppDispatch()
  const { authStatus } = useUserContext()
  const filtersOpen = selectors.filters.open

  // ensure that only the owner of the profile can see the watchlist
  useEffect(() => {
    if (profileTab?.value !== 'watchlist') return

    // if the auth status is loading, wait for it to resolve
    if (authStatus === 'loading') return

    // if the user is not authenticated, switch to domains
    if (authStatus !== 'authenticated') {
      dispatch(changeTab(PROFILE_TABS[0]))
      return
    }

    // if the user is authenticated but account data not loaded yet, we can't determine if they are the owner
    if (!userAddress) return

    // if the user is not the profile owner, switch to domains
    if (!isMyProfile) {
      dispatch(changeTab(PROFILE_TABS[0]))
    }
  }, [profileTab, isMyProfile, authStatus, userAddress, dispatch])

  const getContentWidth = () => {
    if (!isClient || !responsiveWidth) return '100%'
    if (responsiveWidth < 1024) return '100%'
    return filtersOpen ? 'calc(100% - 290px)' : '100%'
  }

  return (
    <div className='z-0 flex w-full flex-col transition-all duration-300' style={{ width: getContentWidth() }}>
      {showDomainsPanel && <DomainPanel user={userAddress} isMyProfile={isMyProfile} />}
      {showOfferPanel && <OfferPanel user={userAddress} />}
      {showActivityPanel && <ActivityPanel user={userAddress} />}
      {showBrokerPanel && <BrokerPanel user={userAddress} />}
    </div>
  )
}

export default MainPanel
