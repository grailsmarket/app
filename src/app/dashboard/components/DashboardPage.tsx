'use client'

import Link from 'next/link'
import LoadingSpinner from '@/components/ui/loadingSpinner'
import Image from 'next/image'
import { useConnectModal } from '@rainbow-me/rainbowkit'
import { useUserContext } from '@/context/user'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { setSidebarOpen } from '@/state/reducers/dashboard'
import { selectDashboardSidebarOpen } from '@/state/reducers/dashboard/selectors'
import DashboardGrid from './DashboardGrid'
import DashboardSidebar from './DashboardSidebar'
import LayoutSelector from './LayoutSelector'
import { DashboardActivityProvider } from '../context/DashboardActivityProvider'
import { useDashboardSync, type DashboardSync } from '../hooks/useDashboardSync'
import PrimaryButton from '@/components/ui/buttons/primary'
import Notice from '@/components/ui/modal/notice'
import { MAX_DASHBOARDS } from '@/state/reducers/dashboard/types'
import Plus from 'public/icons/plus.svg'
import { cn } from '@/utils/tailwind'
import { useNavbar } from '@/context/navbar'

const BrowseLink = () => (
  <Link href='/dashboards' className='text-primary text-lg font-semibold hover:underline'>
    Browse community dashboards
  </Link>
)

const Loading = () => (
  <main
    className='flex min-h-[calc(100dvh-var(--vertical-padding-dashboard-mobile))] items-center justify-center md:min-h-[calc(100dvh-var(--vertical-padding-dashboard-desktop))]'
    role='status'
  >
    <span className='sr-only'>Loading dashboards</span>
    <LoadingSpinner size='h-10 w-10' />
  </main>
)

const DashboardConflict = ({ sync }: { sync: DashboardSync }) => {
  const { latest, draft, selectedLayoutId, busy, error, resolveConflict } = sync
  const original = latest?.find((item) => item.id === selectedLayoutId)
  const atLimit = latest && latest.length >= MAX_DASHBOARDS
  return (
    <main className='flex min-h-[calc(100dvh-var(--vertical-padding-dashboard-mobile))] flex-col items-center justify-center gap-4 px-4 md:min-h-[calc(100dvh-var(--vertical-padding-dashboard-desktop))]'>
      <div className='flex w-full max-w-md flex-col gap-4'>
        <h1 className='font-sedan-sc text-3xl'>Dashboard changed</h1>
        <Notice tone='warning' title='Saving paused'>
          Another session changed this dashboard.{' '}
          {latest
            ? original
              ? `The latest version is ${original.isPublic ? 'public' : 'private'}.`
              : 'The original is no longer available.'
            : error
              ? 'Could not check the current sharing status.'
              : 'Checking the current sharing status…'}
          {draft && ' Your unsaved edits are still in this tab. They haven’t been published.'}
        </Notice>
        {draft && (
          <>
            {atLimit ? (
              <p>You’ve reached the dashboard limit. Download your edits before loading the latest version.</p>
            ) : (
              <PrimaryButton disabled={busy} onClick={() => resolveConflict(true)}>
                Save edits as a private copy
              </PrimaryButton>
            )}
            <button
              type='button'
              className='text-primary cursor-pointer text-center font-semibold hover:underline'
              onClick={() => {
                const link = document.createElement('a')
                link.href = URL.createObjectURL(
                  new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' })
                )
                link.download = 'dashboard-draft.json'
                link.click()
                setTimeout(() => URL.revokeObjectURL(link.href), 1000)
              }}
            >
              Download unsaved edits
            </button>
          </>
        )}
        <button
          type='button'
          className='text-neutral hover:text-foreground cursor-pointer font-medium underline disabled:opacity-50'
          disabled={busy}
          onClick={() => resolveConflict(false)}
        >
          {draft ? 'Discard edits and load latest' : 'Load latest version'}
        </button>
        {error && <Notice tone='danger'>{error}</Notice>}
      </div>
    </main>
  )
}

const DashboardPage = () => {
  const { authStatus, authStatusIsLoading, userAddress, handleSignIn, isSigningIn } = useUserContext()
  const { openConnectModal } = useConnectModal()

  if (userAddress && (authStatusIsLoading || authStatus === 'loading')) return <Loading />

  if (!userAddress || authStatus !== 'authenticated') {
    return (
      <main className='flex min-h-[calc(100dvh-var(--vertical-padding-dashboard-mobile))] flex-col items-center justify-center gap-6 px-4 text-center md:min-h-[calc(100dvh-var(--vertical-padding-dashboard-desktop))]'>
        <div className='flex flex-col items-center gap-3'>
          <h1 className='font-sedan-sc text-4xl'>Dashboard</h1>
          <p className='text-neutral max-w-md text-lg'>Sign in with your wallet to open your personal dashboards.</p>
        </div>
        <PrimaryButton
          disabled={isSigningIn}
          onClick={() => (userAddress ? handleSignIn() : openConnectModal?.())}
          className='px-8 text-lg'
        >
          {userAddress ? 'Sign in' : 'Connect Wallet'}
        </PrimaryButton>
        <BrowseLink />
      </main>
    )
  }

  return <AuthenticatedDashboard key={userAddress} owner={userAddress.toLowerCase()} />
}

const AuthenticatedDashboard = ({ owner }: { owner: string }) => {
  const dispatch = useAppDispatch()
  const { isNavbarVisible } = useNavbar()
  const sidebarOpen = useAppSelector(selectDashboardSidebarOpen)
  const sync = useDashboardSync(owner)
  const {
    loading,
    loadError,
    retryLoad,
    selectedLayoutId,
    createNewLayout,
    busy,
    error,
    status,
    retrySave,
    clearError,
  } = sync

  if (loading) return <Loading />
  if (status === 'conflict') return <DashboardConflict sync={sync} />
  if (loadError) {
    return (
      <main className='flex min-h-[calc(100dvh-var(--vertical-padding-dashboard-mobile))] flex-col items-center justify-center gap-4 px-4 text-center md:min-h-[calc(100dvh-var(--vertical-padding-dashboard-desktop))]'>
        <h1 className='font-sedan-sc text-4xl'>Dashboard</h1>
        <p role='alert'>{loadError}</p>
        <PrimaryButton onClick={retryLoad}>Try again</PrimaryButton>
        <BrowseLink />
      </main>
    )
  }

  if (selectedLayoutId == null) {
    return (
      <main className='flex min-h-[calc(100dvh-var(--vertical-padding-dashboard-mobile))] flex-col items-center justify-center gap-4 px-4 text-center md:min-h-[calc(100dvh-var(--vertical-padding-dashboard-desktop))]'>
        <h1 className='font-sedan-sc text-4xl'>Dashboard</h1>
        <p className='text-neutral max-w-md text-lg'>
          Create your first dashboard to arrange widgets and save changes automatically.
        </p>
        <PrimaryButton disabled={busy} onClick={() => createNewLayout('New Layout')}>
          {busy ? 'Creating…' : 'Create dashboard'}
        </PrimaryButton>
        <BrowseLink />
        {error && (
          <p role='alert' className='text-red-400'>
            {error}
          </p>
        )}
      </main>
    )
  }

  return (
    <main className='relative flex min-h-screen min-w-0 flex-col'>
      <h1 className='sr-only'>Dashboard</h1>
      <div
        className={cn(
          'border-tertiary bg-background sticky z-20 border-b-2 transition-[top] duration-300',
          isNavbarVisible ? 'top-14 md:top-[72px]' : 'top-0'
        )}
      >
        <div className='flex min-h-12 items-stretch justify-between md:min-h-14'>
          <button
            id='dashboard-widgets-toggle'
            aria-label='Widgets'
            aria-controls='dashboard-widgets'
            aria-expanded={sidebarOpen}
            disabled={busy}
            onClick={() => dispatch(setSidebarOpen(!sidebarOpen))}
            className={cn(
              'border-tertiary bg-background hover:bg-secondary text-md flex w-12 shrink-0 cursor-pointer items-center justify-center gap-1.5 border-r-2 font-medium transition-all md:w-auto md:px-3',
              sidebarOpen && 'bg-primary/10 border-primary/40 text-primary'
            )}
          >
            <Image
              src={Plus}
              alt=''
              height={16}
              width={16}
              className={cn('transition-transform', sidebarOpen && 'rotate-45')}
            />
            <span className='hidden md:block'>Widgets</span>
          </button>
          <LayoutSelector sync={sync} />
        </div>
        {(status === 'error' || error) && (
          <div
            role='alert'
            className='border-tertiary flex items-center justify-center gap-3 border-t px-3 py-2 text-sm text-red-400'
          >
            {status === 'error' ? 'Dashboard changes could not be saved.' : error}
            <button
              type='button'
              disabled={busy}
              onClick={status === 'error' ? retrySave : clearError}
              className='cursor-pointer underline'
            >
              {status === 'error' ? 'Retry save' : 'Dismiss'}
            </button>
          </div>
        )}
      </div>
      <div inert={busy} className='relative flex min-w-0 flex-1'>
        <DashboardSidebar />
        <div className='w-full min-w-0 overflow-x-hidden pb-8'>
          <DashboardActivityProvider key={selectedLayoutId}>
            <DashboardGrid />
          </DashboardActivityProvider>
        </div>
      </div>
    </main>
  )
}

export default DashboardPage
