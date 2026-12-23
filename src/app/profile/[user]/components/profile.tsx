'use client'

import React, { useContext, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { EmbeddedScrollContext } from '@/hooks/useVirtualScroll'
import { Address, isAddress } from 'viem'
import {
  fetchProfileDetails,
  FollowersAndFollowing,
  FullWidthProfile,
  ProfileTabType,
  useIsClient,
} from 'ethereum-identity-kit'
import MainPanel from './main-panel'
import { useUserContext } from '@/context/user'
import { useQuery } from '@tanstack/react-query'
import { getPoap } from '@/api/user/getPoap'
import Details from './details'
import {
  setListSettingsModalList,
  setListSettingsModalOpen,
  setListSettingsModalUser,
} from '@/state/reducers/modals/listSettingsModal'
import { useAppDispatch } from '@/state/hooks'
import { fetchNameMetadata, formatNameMetadataRecord } from '@/api/name/metadata'
import {
  setEditRecordsModalMetadata,
  setEditRecordsModalName,
  setEditRecordsModalOpen,
} from '@/state/reducers/modals/editRecordsModal'
import { useRouter } from 'next/navigation'
import { PersistGate } from 'redux-persist/integration/react'
import { persistor } from '@/state'
import { useResponsiveSize } from '@/hooks/useResponsiveSize'
import MigrationReward from './migrationReward'

interface Props {
  user: Address | string
  list?: number
}

const Profile: React.FC<Props> = ({ user, list }) => {
  const [isFollowersAndFollowingOpen, setIsFollowersAndFollowingOpen] = useState(false)
  const [defaultTab, setDefaultTab] = useState<ProfileTabType>('following')
  const [resolvedOwner, setResolvedOwner] = useState<{ user: string; address: Address }>()

  const { width, windowWidth } = useResponsiveSize()
  const embedded = !!useContext(EmbeddedScrollContext)
  const router = useRouter()
  const isClient = useIsClient()
  const dispatch = useAppDispatch()
  const { userAddress, authStatus } = useUserContext()
  const { data: userPoap } = useQuery({
    queryKey: ['userPoap', user],
    queryFn: async () => {
      if (!user) return null

      const result = await getPoap(user)

      if (result?.badges.length === 0) return null

      return result
    },
    enabled: !!user,
  })

  const { data: userProfile } = useQuery({
    queryKey: ['profile', user, undefined, false, undefined],
    queryFn: () => (user ? fetchProfileDetails(user, list) : null),
    refetchOnWindowFocus: false,
  })

  useEffect(() => {
    if (userProfile?.address) setResolvedOwner({ user, address: userProfile.address })
  }, [user, userProfile?.address])

  const profileOwner =
    userProfile?.address ?? (isAddress(user) ? user : resolvedOwner?.user === user ? resolvedOwner.address : undefined)
  const isMyProfile = authStatus === 'authenticated' && profileOwner?.toLowerCase() === userAddress?.toLowerCase()

  const isSubname = userProfile?.ens?.name ? userProfile?.ens?.name.split('.').length > 2 : false

  const { data: profileMetadata } = useQuery({
    queryKey: ['profileMetadata', userProfile],
    queryFn: async () => {
      if (!userProfile?.ens?.name) return null

      const result = await fetchNameMetadata(userProfile?.ens?.name)
      return formatNameMetadataRecord(result)
    },
    enabled: !!userProfile?.ens?.name,
  })

  const followers = isFollowersAndFollowingOpen && (
    <div
      onClick={() => setIsFollowersAndFollowingOpen(false)}
      className='fixed top-0 left-0 z-50 flex h-dvh w-full items-end justify-center overflow-y-auto bg-black/50 backdrop-blur-sm md:items-start'
    >
      <div className='max-h-[90vh] w-full max-w-2xl overflow-y-auto md:max-h-none md:overflow-y-visible md:py-12'>
        <FollowersAndFollowing connectedAddress={userAddress} user={user} defaultTab={defaultTab} />
      </div>
    </div>
  )

  return (
    <div>
      {embedded && followers ? createPortal(followers, document.body) : followers}
      <div className='dark relative z-0 w-full'>
        <div
          className='border-tertiary relative z-20 flex w-full flex-col border-b-2 @[64rem]/app:flex-row'
          suppressHydrationWarning={true}
        >
          {/* Issues inside of EIK, so having to render on the client */}
          {isClient && (
            <>
              <FullWidthProfile
                connectedAddress={userAddress}
                addressOrName={user}
                showPoaps={(embedded ? width : windowWidth) > 1280}
                showFollowButton={true}
                showFollowerState={true}
                style={{ paddingLeft: '10px' }}
                onStatClick={({ stat }) => {
                  setIsFollowersAndFollowingOpen(true)
                  setDefaultTab(stat)
                }}
                extraOptions={{
                  // customPoaps: isPoapClaimed ? [GRAILS_POAP] : undefined,
                  openListSettings: () => {
                    if (!userProfile || !userProfile?.primary_list) return
                    dispatch(setListSettingsModalOpen(true))
                    dispatch(setListSettingsModalUser(userProfile))
                    dispatch(setListSettingsModalList(parseInt(userProfile?.primary_list)))
                  },
                  onEditProfileClick:
                    userProfile?.ens?.name && !isSubname
                      ? () => {
                          if (!profileMetadata || !userProfile?.ens?.name) return
                          dispatch(setEditRecordsModalName(userProfile?.ens?.name))
                          dispatch(setEditRecordsModalMetadata(profileMetadata))
                          dispatch(setEditRecordsModalOpen(true))
                        }
                      : undefined,
                  hideSocials: ['grails', 'vision'],
                  hideEFPPoaps: true,
                  customPoaps: userPoap?.badges
                    ? userPoap.badges.map((badge) => ({
                        eventId: badge.event.id.toString(),
                        participated: true,
                        collection: badge,
                      }))
                    : undefined,
                  onBioLinkClick: (link: string) => {
                    const sanitizedLink =
                      link[link.length - 1] === ',' ? link.slice(0, -1).replace('@', '') : link.replace('@', '')
                    router.push(`/profile/${sanitizedLink}`)
                  },
                }}
                // style={{ paddingBottom: '60px', transform: 'translateY(80px)' }}
              />
              <Details user={userProfile?.address} />
            </>
          )}
        </div>
        {!embedded && isMyProfile && userAddress && <MigrationReward owner={userAddress} />}
        <div className='w-full'>
          <PersistGate loading={null} persistor={persistor}>
            <MainPanel user={user} list={list} resolvedOwner={profileOwner} />
          </PersistGate>
        </div>
      </div>
    </div>
  )
}

export default Profile
