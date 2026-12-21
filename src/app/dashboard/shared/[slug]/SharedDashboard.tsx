'use client'

import { useEffect, useState } from 'react'
import { useAccount } from 'wagmi'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useConnectModal } from '@rainbow-me/rainbowkit'
import { useUserContext } from '@/context/user'
import { getPublicDashboard } from '@/api/dashboard/public'
import { openDashboardSession } from '@/api/dashboard'
import PrimaryButton from '@/components/ui/buttons/primary'
import LoadingSpinner from '@/components/ui/loadingSpinner'
import Notice from '@/components/ui/modal/notice'
import User from '@/components/ui/user'
import DashboardGrid from '../../components/DashboardGrid'
import { DashboardActivityProvider } from '../../context/DashboardActivityProvider'
import { PublicDashboardProvider } from '../../context/PublicDashboardProvider'
import { writePreference } from '../../hooks/dashboardAutoSave'

const Browse = () => (
  <Link className='text-primary text-lg font-semibold hover:underline' href='/dashboards'>
    Community dashboards
  </Link>
)

export default function SharedDashboard({ slug }: { slug: string }) {
  const { userAddress, authStatus, authStatusIsLoading, handleSignIn, isSigningIn } = useUserContext()
  const { isConnecting, isReconnecting } = useAccount()
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    // The parent WagmiProvider starts reconnecting after child effects and
    // cookie hydration. Its initial disconnected render is not a guest visit.
    const timer = setTimeout(() => setMounted(true), 0)
    return () => clearTimeout(timer)
  }, [])
  const ready =
    mounted && !isConnecting && !isReconnecting && (!userAddress || (!authStatusIsLoading && authStatus !== 'loading'))
  const signedIn = !!userAddress && authStatus === 'authenticated'
  const { openConnectModal } = useConnectModal()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [copying, setCopying] = useState(false)
  const [copyError, setCopyError] = useState('')
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['public-dashboard', slug, signedIn ? userAddress : null],
    queryFn: () => getPublicDashboard(slug, signedIn),
    enabled: ready,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })

  if (!ready || isLoading)
    return (
      <main
        className='flex min-h-[calc(100dvh-var(--vertical-padding-dashboard-mobile))] items-center justify-center md:min-h-[calc(100dvh-var(--vertical-padding-dashboard-desktop))]'
        role='status'
      >
        <LoadingSpinner />
        <span className='sr-only'>Loading dashboard</span>
      </main>
    )

  if (!data || isError)
    return (
      <main className='p-lg flex min-h-[calc(100dvh-var(--vertical-padding-dashboard-mobile))] flex-col items-center justify-center gap-4 md:min-h-[calc(100dvh-var(--vertical-padding-dashboard-desktop))]'>
        <Notice tone='danger'>{error?.message ?? 'Dashboard unavailable.'}</Notice>
        <PrimaryButton onClick={() => refetch()}>Try again</PrimaryButton>
        <Browse />
      </main>
    )

  const isOwner = signedIn && userAddress.toLowerCase() === data.owner.address.toLowerCase()

  const copy = async () => {
    if (!userAddress) return openConnectModal?.()
    if (!signedIn) return handleSignIn()
    if (copying) return
    setCopying(true)
    setCopyError('')
    try {
      const session = await openDashboardSession(userAddress)
      const created = await session.fork(slug)
      writePreference(`dashboard:${userAddress.toLowerCase()}:active`, created.id)
      void queryClient.invalidateQueries({ queryKey: ['public-dashboards'] })
      router.push('/dashboard')
    } catch (err) {
      setCopyError(err instanceof Error ? err.message : 'Could not copy this dashboard.')
      setCopying(false)
    }
  }

  return (
    <main className='min-h-screen min-w-0'>
      <header className='p-lg md:px-xl border-tertiary flex flex-wrap items-center justify-between gap-4 border-b-2'>
        <div className='flex min-w-0 flex-col items-start gap-1'>
          <Browse />
          <h1 className='font-sedan-sc text-3xl wrap-anywhere md:text-4xl'>{data.name}</h1>
          <div className='text-neutral flex items-center gap-2 text-lg'>
            By <User address={data.owner.address} />
          </div>
        </div>
        {isOwner ? (
          <Link className='text-primary text-lg font-semibold hover:underline' href='/dashboard'>
            My dashboards
          </Link>
        ) : (
          <PrimaryButton
            onClick={copy}
            disabled={copying || isSigningIn || (!!userAddress && authStatus === 'loading')}
          >
            {copying ? 'Copying…' : signedIn ? 'Copy to my dashboards' : 'Sign in to copy'}
          </PrimaryButton>
        )}
      </header>
      {copyError && (
        <Notice tone='danger' className='m-4'>
          {copyError}
        </Notice>
      )}
      <PublicDashboardProvider key={userAddress ?? 'guest'} data={data}>
        <DashboardActivityProvider>
          <DashboardGrid readOnly />
        </DashboardActivityProvider>
      </PublicDashboardProvider>
    </main>
  )
}
