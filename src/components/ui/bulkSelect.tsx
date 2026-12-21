import React, { useCallback, useEffect, useState } from 'react'
import { Cross } from 'ethereum-identity-kit'
import PrimaryButton from './buttons/primary'
import SecondaryButton from './buttons/secondary'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { setTransferModalDomains, setTransferModalOpen } from '@/state/reducers/modals/transferModal'
import { setBulkEditRecordsModalNames, setBulkEditRecordsModalOpen } from '@/state/reducers/modals/bulkEditRecordsModal'
import { setBulkMigrationModalNames, setBulkMigrationModalOpen } from '@/state/reducers/modals/bulkMigrationModal'
import { setBulkRenewalModalDomains, setBulkRenewalModalOpen } from '@/state/reducers/modals/bulkRenewalModal'
import {
  clearBulkSelect,
  selectBulkSelect,
  setBulkSelectIsSelecting,
  clearSelectAllError,
  removeBulkSelectWatchlistId,
} from '@/state/reducers/modals/bulkSelectModal'
import {
  CancelListingListing,
  setCancelListingModalOpen,
  setCancelListingModalListings,
} from '@/state/reducers/modals/cancelListingModal'
import {
  setMakeListingModalDomains,
  setMakeListingModalOpen,
  setMakeListingModalPreviousListings,
} from '@/state/reducers/modals/makeListingModal'
import { selectUserProfile } from '@/state/reducers/portfolio/profile'
import { selectCategory } from '@/state/reducers/category/category'
import { useSelectAll } from '@/context/selectAll'
import { useUserContext } from '@/context/user'
import { cn } from '@/utils/tailwind'
import { useShiftKeyListener } from '@/hooks/useShiftKey'
import { removeFromWatchlist } from '@/api/watchlist/removeFromWatchlist'
import { useQueryClient } from '@tanstack/react-query'
import Label from './label'
import { REGISTERED, REGISTERABLE_STATUSES, REGISTERED_STATUSES } from '@/constants/domains/registrationStatuses'
import { getRegistrationStatus } from '@/utils/getRegistrationStatus'
import { openBulkRegistrationModal, selectRegistration } from '@/state/reducers/registration'
import { selectWatchlistFilters } from '@/state/reducers/filters/watchlistFilters'
import { selectMarketplace } from '@/state/reducers/marketplace/marketplace'
import { selectCategoriesPage } from '@/state/reducers/categoriesPage/categoriesPage'
import { useFilterRouter } from '@/hooks/filters/useFilterRouter'
import { EmbeddedScrollContext } from '@/hooks/useVirtualScroll'

interface BulkSelectProps {
  isMyProfile?: boolean
  pageType?: 'profile' | 'category' | 'marketplace' | 'categories'
}

const BulkSelect: React.FC<BulkSelectProps> = ({ isMyProfile = false, pageType = 'profile' }) => {
  const [isRemovingFromWatchlist, setIsRemovingFromWatchlist] = useState(false)
  const scrollParent = React.useContext(EmbeddedScrollContext)

  const dispatch = useAppDispatch()
  const {
    isSelecting,
    domains: selectedDomains,
    previousListings,
    selectAll,
    watchlistIds: selectedWatchlistIds,
  } = useAppSelector(selectBulkSelect)
  const registrationState = useAppSelector(selectRegistration)

  const profileState = useAppSelector(selectUserProfile)
  const categoryState = useAppSelector(selectCategory)
  const marketplaceState = useAppSelector(selectMarketplace)
  const categoriesState = useAppSelector(selectCategoriesPage)
  const selectAllContext = useSelectAll()
  const { userAddress, setIsCartOpen } = useUserContext()
  const queryClient = useQueryClient()
  const watchlistFilters = useAppSelector(selectWatchlistFilters)
  const { selectors } = useFilterRouter()
  const filtersOpen = selectors.filters.open

  // Get the selected tab based on page type
  const marketplaceTab = marketplaceState.selectedTab
  const categoryTab = categoryState.selectedTab
  const categoriesTab = categoriesState.categoriesPage.selectedTab
  const profileTab = profileState.selectedTab
  const selectedTab =
    pageType === 'category'
      ? categoryTab
      : pageType === 'categories'
        ? categoriesTab
        : pageType === 'marketplace'
          ? marketplaceTab
          : profileTab

  useEffect(() => {
    dispatch(setBulkSelectIsSelecting(false))
    dispatch(clearBulkSelect())
  }, [selectedTab, dispatch])

  const namesExtend = selectedDomains.filter(
    (domain) => domain.expiry_date && REGISTERED_STATUSES.includes(getRegistrationStatus(domain))
  )
  const namesList = userAddress
    ? selectedDomains.filter(
        (domain) =>
          domain.owner?.toLowerCase() === userAddress.toLowerCase() && getRegistrationStatus(domain) === REGISTERED
      )
    : []
  const namesTransfer = userAddress
    ? selectedDomains.filter(
        (domain) =>
          domain.owner?.toLowerCase() === userAddress.toLowerCase() && getRegistrationStatus(domain) === REGISTERED
      )
    : []
  const namesCancel = userAddress
    ? selectedDomains.filter(
        (domain) =>
          domain.owner?.toLowerCase() === userAddress.toLowerCase() &&
          domain.listings?.some(
            (listing) => listing.order_data.protocol_data.parameters.offer[0].identifierOrCriteria === domain.token_id
          )
      )
    : []
  const namesMigrate = namesTransfer.filter((domain) => domain.version === 1)
  const namesRegister = selectedDomains.filter((domain) =>
    REGISTERABLE_STATUSES.includes(getRegistrationStatus(domain))
  )

  const handleBulkSelect = () => {
    dispatch(setBulkSelectIsSelecting(true))
  }

  const handleCancelBulkSelect = useCallback(() => {
    dispatch(setBulkSelectIsSelecting(false))
    dispatch(clearBulkSelect())
  }, [dispatch])

  // Keyboard shortcuts: SHIFT+A for select all, Escape to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (scrollParent && (!(e.target instanceof Node) || !scrollParent.current?.contains(e.target))) return
      // Skip if user is typing in an input field
      const activeElement = document.activeElement
      const isInputField =
        activeElement instanceof HTMLInputElement ||
        activeElement instanceof HTMLTextAreaElement ||
        activeElement?.getAttribute('contenteditable') === 'true'

      if (isInputField) return

      // SHIFT + A: Select all (only when bulk select is active)
      if (e.shiftKey && e.key.toLowerCase() === 'a' && isSelecting) {
        e.preventDefault()
        if (selectAllContext?.canSelectAll) {
          selectAllContext.startSelectAll()
        }
        return
      }

      // Escape: Close bulk select (only when bulk select is active)
      if (e.key === 'Escape' && isSelecting) {
        e.preventDefault()
        handleCancelBulkSelect()
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isSelecting, selectAllContext, handleCancelBulkSelect, pageType, scrollParent])

  const handleListAction = () => {
    const namesToList = namesList.filter((domain) => getRegistrationStatus(domain) === REGISTERED)
    dispatch(setMakeListingModalDomains(namesToList))
    dispatch(setMakeListingModalPreviousListings(previousListings))
    dispatch(setMakeListingModalOpen(true))
  }

  const handleExtendAction = () => {
    dispatch(setBulkRenewalModalDomains(namesExtend))
    dispatch(setBulkRenewalModalOpen(true))
  }

  const handleRemoveFromWatchlistAction = async () => {
    setIsRemovingFromWatchlist(true)

    console.log('Selected watchlist IDs:', selectedWatchlistIds)

    const results = await Promise.all(
      selectedWatchlistIds.map(async (id) => {
        const result = await removeFromWatchlist(id)
        if (result.success) {
          dispatch(removeBulkSelectWatchlistId(id))
        }
        return result
      })
    )

    console.log('Results:', results)

    if (results.some((result) => !result.success)) {
      console.error(
        'Failed to remove from watchlist' +
          results
            .filter((result) => !result.success)
            .map((result) => result.watchlistId)
            .join(', ')
      )
    } else {
      dispatch(clearBulkSelect())
    }

    queryClient.refetchQueries({
      queryKey: ['marketplace', 'domains'],
    })

    queryClient.refetchQueries({
      queryKey: [
        'profile',
        'watchlist',
        userAddress,
        watchlistFilters.search,
        watchlistFilters.length,
        watchlistFilters.priceRange,
        watchlistFilters.categories,
        watchlistFilters.type,
        watchlistFilters.status,
        watchlistFilters.sort,
        watchlistFilters.textMatch,
        watchlistFilters.market,
      ],
    })

    setIsRemovingFromWatchlist(false)
  }

  const handleTransferAction = () => {
    const transferDomains = namesTransfer.map((domain) => ({
      name: domain.name,
      tokenId: domain.token_id,
      version: domain.version,
      owner: domain.owner,
      expiry_date: domain.expiry_date,
    }))
    dispatch(setTransferModalDomains(transferDomains))
    dispatch(setTransferModalOpen(true))
  }

  const handleEditRecordsAction = () => {
    dispatch(setBulkEditRecordsModalNames(namesTransfer.map(({ name, version }) => ({ name, version }))))
    dispatch(setBulkEditRecordsModalOpen(true))
  }

  const handleMigrateAction = () => {
    if (pageType !== 'profile' || !isMyProfile || namesMigrate.length === 0) return
    dispatch(setBulkMigrationModalNames(namesMigrate.map(({ name }) => name)))
    dispatch(setBulkMigrationModalOpen(true))
  }

  const handleCancelListingsAction = () => {
    // Transform previousListings (DomainListingType) to CancelListingListing format
    // We need to match each listing with its domain name
    const cancelListings: CancelListingListing[] = previousListings.map((listing) => {
      const domain = namesCancel.find((d) => d.listings?.some((l) => l.id === listing.id))

      return {
        id: listing.id,
        name: domain?.name ?? '',
        price: listing.price,
        currency: listing.currency_address,
        expires: listing.expires_at,
        source: listing.source,
      }
    })
    dispatch(setCancelListingModalListings(cancelListings))
    dispatch(setCancelListingModalOpen(true))
  }

  const handleRegisterAction = () => {
    if (registrationState.flowState !== 'review') return

    dispatch(
      openBulkRegistrationModal({
        entries: namesRegister.map((d) => ({ name: d.name, domain: d })),
      })
    )
  }

  const handleSelectAll = () => {
    if (selectAllContext?.canSelectAll) {
      selectAllContext.startSelectAll()
    }
  }

  const handleCancelSelectAll = () => {
    if (selectAllContext) {
      selectAllContext.cancelSelectAll()
    }
  }

  const handleDismissError = () => {
    dispatch(clearSelectAllError())
  }

  // For profile tabs
  const isMarketplaceTab = pageType === 'marketplace'
  const isProfileTab = pageType === 'profile'
  const isCategoryTab = pageType === 'category'
  const isCategoriesTab = pageType === 'categories'

  // Define which tabs support bulk select for each page type
  const marketplaceBulkSelectTabs = ['names', 'listings', 'available', 'premium']
  const profileBulkSelectTabs = ['domains', 'listings', 'grace', 'expired', 'watchlist']
  const categoryBulkSelectTabs = ['names', 'listings', 'premium', 'available']
  const categoriesBulkSelectTabs = ['names', 'listings', 'premium', 'available']

  const isBulkSelectSupportedTab = isProfileTab
    ? profileBulkSelectTabs.includes(selectedTab?.value || '')
    : isMarketplaceTab
      ? marketplaceBulkSelectTabs.includes(selectedTab?.value || '')
      : isCategoriesTab
        ? categoriesBulkSelectTabs.includes(selectedTab?.value || '')
        : categoryBulkSelectTabs.includes(selectedTab?.value || '')
  useShiftKeyListener(isBulkSelectSupportedTab, scrollParent)

  const showOwnedActionButtons = isCategoryTab
    ? selectedTab?.value === 'names'
    : isMyProfile
      ? selectedTab?.value === 'domains' || selectedTab?.value === 'listings' || selectedTab?.value === 'names'
      : selectedTab?.value === 'watchlist'
  const showWatchlistButton = isProfileTab && isMyProfile && selectedTab?.value === 'watchlist'

  const canListDomains =
    selectedTab?.value === 'domains' || selectedTab?.value === 'listings' || selectedTab?.value === 'names'
  const canExtendDomains =
    selectedTab?.value === 'domains' ||
    selectedTab?.value === 'listings' ||
    selectedTab?.value === 'grace' ||
    selectedTab?.value === 'names' ||
    selectedTab?.value === 'watchlist'
  const canTransferDomains =
    selectedTab?.value === 'domains' ||
    selectedTab?.value === 'listings' ||
    selectedTab?.value === 'grace' ||
    selectedTab?.value === 'names'
  const canEditRecords =
    selectedTab?.value === 'domains' ||
    selectedTab?.value === 'listings' ||
    selectedTab?.value === 'grace' ||
    selectedTab?.value === 'names'
  const canCancelListings = selectedTab?.value === 'domains' || selectedTab?.value === 'listings'
  const canRegisterDomains =
    (!isProfileTab && (selectedTab?.value === 'names' || selectedTab?.value === 'domains')) ||
    selectedTab?.value === 'watchlist' ||
    selectedTab?.value === 'available' ||
    selectedTab?.value === 'premium' ||
    selectedTab?.value === 'expired'

  const isSelectAllLoading = selectAll?.isLoading ?? false
  const selectAllProgress = selectAll?.progress
  const selectAllError = selectAll?.error

  if (!isBulkSelectSupportedTab) return null

  return (
    <div
      className={cn(
        'bg-background border-tertiary px-sm right-0 bottom-0 z-10 flex w-full items-center justify-end border-t-2 transition-all sm:gap-2 sm:px-3 @[1280px]/app:justify-between',
        scrollParent ? 'sticky' : 'bulk-select-container fixed'
      )}
      style={{
        paddingLeft: filtersOpen && !scrollParent ? '308px' : undefined,
      }}
    >
      {isSelecting && selectAllError && (
        <div
          className='bg-secondary text-grace flex flex-row items-center justify-between gap-2 rounded-md p-2 @[40rem]/app:p-3'
          onAnimationEnd={() => {
            setTimeout(() => {
              handleDismissError()
            }, 3000)
          }}
        >
          <p className='text-md font-bold'>{selectAllError}</p>
          <button onClick={handleDismissError} className='text-yellow-100 hover:text-white'>
            <Cross className='h-3 w-3' />
          </button>
        </div>
      )}

      {isSelecting && isSelectAllLoading && selectAllProgress && (
        <div className='bg-secondary p-md flex flex-row items-center gap-3 rounded-md'>
          <div className='flex items-center gap-2'>
            <div className='h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-white' />
            <p className='text-lg text-nowrap'>
              Loading names... {selectAllProgress.loaded}/{selectAllProgress.total}
            </p>
          </div>
        </div>
      )}

      {!isSelectAllLoading &&
        (isSelecting ? (
          <div className='border-tertiary hidden flex-col justify-start border-l-2 p-1.5 @[1536px]/app:flex'>
            <p className='text-neutral -translate-y-0.75 text-sm font-semibold text-nowrap'>
              Select a domain & Hold{' '}
              <span className='bg-secondary rounded-md py-0.75 pr-1.5 pl-1 text-white'>⇧SHIFT</span> to select range
            </p>
            <p className='text-neutral translate-y-0.75 text-sm font-semibold text-nowrap'>
              <span className='bg-secondary rounded-md py-0.75 pr-1.5 pl-1 text-white'>⇧SHIFT</span> + A to Select All
            </p>
          </div>
        ) : (
          <div className='border-tertiary hidden flex-col justify-start border-l-2 p-1.5 @[1280px]/app:flex'>
            <p className='text-neutral text-sm font-semibold text-nowrap'>
              Press <span className='bg-secondary rounded-md py-0.75 pr-1.5 pl-1 text-white'>⇧SHIFT</span> to start
              selecting domains
            </p>
          </div>
        ))}

      <div className='bg-background overflow-hidden rounded-md'>
        {isSelecting ? (
          <div
            className={cn(
              'scrollbar-custom flex max-w-full flex-row overflow-x-auto',
              isSelecting ? 'opacity-100' : 'opacity-0'
            )}
          >
            <div className='flex flex-row gap-1.5 p-1 py-1.5 @[40rem]/app:px-2 @[40rem]/app:py-2.5'>
              {showWatchlistButton && (
                <PrimaryButton
                  className='flex items-center gap-2'
                  onClick={handleRemoveFromWatchlistAction}
                  disabled={selectedWatchlistIds.length === 0}
                >
                  {isRemovingFromWatchlist ? (
                    <div className='h-4 w-4 animate-spin rounded-full border-2 border-black/20 border-t-black' />
                  ) : null}
                  <p>Remove&nbsp;from&nbsp;Watchlist</p>
                  <Label label={selectedWatchlistIds.length} className='bg-tertiary w-7 min-w-fit text-white' />
                </PrimaryButton>
              )}
              {canExtendDomains && (
                <PrimaryButton
                  onClick={handleExtendAction}
                  disabled={selectedDomains.length === 0 || !canExtendDomains || namesExtend.length === 0}
                  className='flex items-center gap-1.5'
                >
                  <p>Extend</p>
                  <Label label={namesExtend.length} className='bg-tertiary w-7 min-w-fit text-white' />
                </PrimaryButton>
              )}
              {canRegisterDomains && (
                <PrimaryButton
                  onClick={handleRegisterAction}
                  disabled={
                    selectedDomains.length === 0 ||
                    namesRegister.length === 0 ||
                    registrationState.flowState !== 'review'
                  }
                  className='flex items-center gap-1.5'
                >
                  <p>Register</p>
                  <Label label={namesRegister.length} className='bg-tertiary w-7 min-w-fit text-white' />
                </PrimaryButton>
              )}
              {showOwnedActionButtons && (
                <>
                  <PrimaryButton
                    onClick={handleTransferAction}
                    disabled={selectedDomains.length === 0 || !canTransferDomains || namesTransfer.length === 0}
                    className='flex items-center gap-1.5'
                  >
                    <p>Transfer</p>
                    <Label label={namesTransfer.length} className='bg-tertiary w-7 min-w-fit text-white' />
                  </PrimaryButton>
                  <PrimaryButton
                    onClick={handleEditRecordsAction}
                    disabled={selectedDomains.length === 0 || !canEditRecords || namesTransfer.length === 0}
                    className='flex items-center gap-1.5'
                  >
                    <p>Edit&nbsp;Records</p>
                    <Label label={namesTransfer.length} className='bg-tertiary w-7 min-w-fit text-white' />
                  </PrimaryButton>
                  {isProfileTab && isMyProfile && (
                    <PrimaryButton
                      onClick={handleMigrateAction}
                      disabled={namesMigrate.length === 0}
                      className='flex items-center gap-1.5'
                    >
                      <p>Migrate</p>
                      <Label label={namesMigrate.length} className='bg-tertiary w-7 min-w-fit text-white' />
                    </PrimaryButton>
                  )}
                  <PrimaryButton
                    onClick={handleListAction}
                    disabled={selectedDomains.length === 0 || !canListDomains || namesList.length === 0}
                    className='flex items-center gap-1.5'
                  >
                    <p>List</p>
                    <Label label={namesList.length} className='bg-tertiary w-7 min-w-fit text-white' />
                  </PrimaryButton>
                  <PrimaryButton
                    onClick={handleCancelListingsAction}
                    disabled={previousListings.length === 0 || !canCancelListings || namesCancel.length === 0}
                    className='flex items-center gap-1.5'
                  >
                    <p>Cancel&nbsp;Listings</p>
                    <Label label={namesCancel.length} className='bg-tertiary w-7 min-w-fit text-white' />
                  </PrimaryButton>
                </>
              )}
            </div>
            <div className='bg-background border-tertiary sticky top-0 right-0 hidden flex-col gap-1 border-l-2 px-1 py-2.5 @[40rem]/app:flex @[40rem]/app:pr-0 @[40rem]/app:pl-2'>
              <div className='flex flex-row gap-1.5'>
                <SecondaryButton
                  className={cn(
                    'hover:bg-background-hover flex h-9 min-w-9 cursor-auto items-center justify-center bg-transparent p-0! text-nowrap @[48rem]/app:h-10 @[48rem]/app:min-w-10',
                    selectedDomains.length > 999 ? 'text-xl' : 'text-2xl'
                  )}
                >
                  {selectedDomains.length}
                </SecondaryButton>
                {isSelectAllLoading ? (
                  <SecondaryButton onClick={handleCancelSelectAll} className='h-9 @[48rem]/app:h-10'>
                    Cancel
                  </SecondaryButton>
                ) : (
                  <SecondaryButton
                    className='hidden @[40rem]/app:block'
                    onClick={handleSelectAll}
                    disabled={!selectAllContext?.canSelectAll}
                  >
                    Select&nbsp;All
                  </SecondaryButton>
                )}
                <SecondaryButton
                  onClick={handleCancelBulkSelect}
                  className='hidden w-24 items-center justify-center @[40rem]/app:flex'
                >
                  Close
                </SecondaryButton>
              </div>
            </div>
            <div className='bg-background border-tertiary sticky top-0 right-0 flex flex-row gap-1.5 border-l-2 p-1 py-1.5 pr-0 @[40rem]/app:hidden'>
              <SecondaryButton
                onClick={handleCancelBulkSelect}
                className='flex w-9 min-w-9 items-center justify-center p-0! @[48rem]/app:w-10'
              >
                <Cross className='h-3 w-3' />
              </SecondaryButton>
            </div>
          </div>
        ) : (
          <div className='flex flex-row gap-1.5 py-1.5 sm:py-2.5'>
            <SecondaryButton onClick={() => setIsCartOpen(true)} className='w-28'>
              Open Cart
            </SecondaryButton>
            <PrimaryButton onClick={handleBulkSelect} className='w-28'>
              Bulk&nbsp;Select
            </PrimaryButton>
          </div>
        )}
      </div>
    </div>
  )
}

export default BulkSelect
