'use client'

import React, { useState, useMemo, Fragment } from 'react'
import { useRouter } from 'next/navigation'
import { useDebounce } from '@/hooks/useDebounce'
import { Cross, MagnifyingGlass } from 'ethereum-identity-kit'
import { emptyFilterState, setSearch as setMarketplaceSearch } from '@/state/reducers/filters/marketplaceFilters'
import { useAppDispatch } from '@/state/hooks'
import Link from 'next/link'
import HoverPrefetchLink from '@/components/ui/hoverPrefetchLink'
import NameImage from '@/components/ui/nameImage'
import NameVersionBadge from '@/components/ui/nameVersionBadge'
import NoResults from '@/components/ui/noResults'
import { useCategories } from '@/components/filters/hooks/useCategories'
import UserRow from './components/userRow'
import NameLoadingRow from './components/loading-rows/nameLoadingRow'
import CategoryLoadingRow from './components/loading-rows/categoryLoadingRow'
import UserLoadingRow from './components/loading-rows/userLoadingRow'
import Image from 'next/image'
import { fetchDomains } from '@/api/domains/fetchDomains'
import { useQuery } from '@tanstack/react-query'
import { searchProfiles } from '@/api/search-profiles'
import { cn } from '@/utils/tailwind'
import { beautifyName, normalizeName } from '@/lib/ens'
import { getCategoryDetails } from '@/utils/getCategoryDetails'
import { track } from '@/lib/analytics'
import { getAddress, isAddress } from 'viem'
import { parseNameIdentifierSearch } from '@/utils/searchIdentifiers'
import { setBulkSearchTerms } from '@/state/reducers/bulkSearch/bulkSearch'
import { CategoryType, MarketplaceDomainType } from '@/types/domains'

interface DomainSearchResultProps {
  domain: MarketplaceDomainType
  categories: CategoryType[] | undefined
  onClose: () => void
}

const DomainSearchResult: React.FC<DomainSearchResultProps> = ({ domain, categories, onClose }) => {
  return (
    <HoverPrefetchLink
      href={`/${normalizeName(domain.name)}`}
      viewportPrefetch
      onClick={onClose}
      className='hover:bg-primary/10 flex w-full items-center justify-between rounded-md p-3 text-left transition-colors'
    >
      <div className='flex w-full flex-row items-center gap-2'>
        <NameImage
          name={domain.name}
          version={domain.version}
          tokenId={domain.token_id}
          expiryDate={domain.expiry_date}
          registrationStatus={domain.registration_status}
          className='h-9 w-9 shrink-0 rounded-sm sm:h-8.5 sm:w-8.5'
        />
        <div className='flex min-w-0 flex-col gap-px' style={{ maxWidth: 'calc(100% - 60px)' }}>
          <div className='flex min-w-0 items-center gap-1.5'>
            <div className='text-foreground truncate font-semibold'>{beautifyName(domain.name)}</div>
            <NameVersionBadge version={domain.version} />
          </div>
          {domain.clubs && domain.clubs.length > 0 && (
            <div className='text-md text-foreground/60 truncate font-semibold'>
              {domain.clubs.map((club) => categories?.find((c) => c.name === club)?.display_name).join(', ')}
            </div>
          )}
        </div>
      </div>
    </HoverPrefetchLink>
  )
}

interface GlobalSearchModalProps {
  isOpen: boolean
  onClose: () => void
  initialQuery?: string
}

const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ isOpen, onClose, initialQuery = '' }) => {
  const router = useRouter()
  const dispatch = useAppDispatch()

  const [query, setQuery] = useState(initialQuery)
  const [isClosing, setIsClosing] = useState(false)

  const handleClose = () => {
    setIsClosing(true)
    // Wait for animation to complete before actually closing
    setTimeout(() => {
      setQuery('')
      onClose()
      setIsClosing(false)
    }, 250) // Match the duration-250 class
  }

  const { categories } = useCategories()
  const debouncedQuery = useDebounce(query, 400)
  const isDebouncedAddressSearch = isAddress(debouncedQuery.trim())
  const isDebouncedIdentifierSearch = parseNameIdentifierSearch(debouncedQuery) !== null

  const { data: fetchedDomains, isLoading: isFetchedDomainsLoading } = useQuery({
    queryKey: ['globalSearch', 'domains', debouncedQuery],
    queryFn: async () => {
      if (debouncedQuery.length === 0) return { domains: [], nextPageParam: 0, hasNextPage: false }
      if (isDebouncedAddressSearch) return { domains: [], nextPageParam: 0, hasNextPage: false }
      const domains = await fetchDomains({
        limit: 5,
        pageParam: 1,
        filters: emptyFilterState,
        searchTerm: debouncedQuery,
        enableBulkSearch: true,
        resolveIdentifiers: true,
      })
      return domains
    },
    enabled: debouncedQuery.length >= 1,
  })

  const displayedCategories = useMemo(() => {
    if (debouncedQuery.length === 0 || isDebouncedAddressSearch || isDebouncedIdentifierSearch) return []
    return (
      categories?.filter(
        (category) =>
          category.name.toLowerCase().includes(debouncedQuery.toLowerCase()) ||
          category.description.toLowerCase().includes(debouncedQuery.toLowerCase())
      ) || [].slice(0, 5)
    )
  }, [categories, debouncedQuery, isDebouncedAddressSearch, isDebouncedIdentifierSearch])

  const { data: fetchedProfiles, isLoading: isFetchedProfilesLoading } = useQuery({
    queryKey: ['globalSearch', 'profiles', debouncedQuery],
    queryFn: async () => {
      if (debouncedQuery.length === 0 || isDebouncedIdentifierSearch) return []
      const profiles = await searchProfiles({ search: debouncedQuery, includeAddresses: true })
      return profiles
    },
    enabled: debouncedQuery.length >= 1,
  })

  const handleViewAllDomains = () => {
    const isBulkSearching = query.replaceAll(' ', ',').split(',').length > 1
    if (isBulkSearching) {
      const queries = query
        .replaceAll(' ', ',')
        .split(',')
        .map((query) => normalizeName(query.toLowerCase().trim()))
        .filter((query) => query.length > 2)

      track('search_submitted', {
        search_type: 'bulk',
        term_count: queries.length,
        result_count: fetchedDomains?.domains.length ?? 0,
      })

      if (query.length < 10000) {
        router.push(`/bulk-search?terms=${queries.join(',')}`)
      } else {
        router.push(`/bulk-search`)
      }

      dispatch(setBulkSearchTerms(queries.join(', ')))
      handleClose()
      return
    }

    const normalizedQuery = normalizeName(query)
    track('search_submitted', {
      search_type: 'view_all',
      term: normalizedQuery,
      result_count: fetchedDomains?.domains.length ?? 0,
    })
    dispatch(setMarketplaceSearch(normalizedQuery))
    if (normalizedQuery.length < 10000) {
      router.push(`/marketplace?search=${normalizedQuery}`)
    } else {
      router.push(`/marketplace`)
    }
    handleClose()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      handleClose()
    }
  }

  const isLoading = isFetchedDomainsLoading || isFetchedProfilesLoading

  const isEmptyResults =
    !isLoading &&
    debouncedQuery.trim() &&
    fetchedDomains?.domains.length === 0 &&
    displayedCategories.length === 0 &&
    fetchedProfiles?.length === 0

  if (!isOpen) return null

  return (
    <div
      className={cn(
        'fixed top-0 right-0 bottom-0 left-0 z-100 flex h-dvh w-screen items-end justify-center overflow-scroll bg-black/40 backdrop-blur-sm md:items-start md:py-12 xl:items-center',
        isOpen && !isClosing ? 'translate-y-0' : 'translate-y-[100vh] md:translate-y-0'
      )}
      onClick={(e) => {
        e.stopPropagation()
        handleClose()
      }}
    >
      <div
        className='bg-background border-tertiary relative flex h-[calc(100dvh-80px)] w-full flex-col border-t shadow-lg transition-all duration-300 md:h-fit md:max-w-2xl md:rounded-md md:border-2 starting:translate-y-full md:starting:translate-y-0'
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Header */}
        <div className='border-tertiary relative flex items-center gap-3 border-b px-4 py-5 md:p-6'>
          <MagnifyingGlass className='text-foreground/60 h-6 w-6' />
          <input
            type='text'
            placeholder='Search names, profiles, and categories...'
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className='text-foreground placeholder:text-foreground/40 flex-1 bg-transparent font-medium outline-none md:text-2xl'
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                handleClose()
              }

              if (e.key === 'Enter') {
                const trimmedQuery = query.trim()
                if (isAddress(trimmedQuery)) {
                  const address = getAddress(trimmedQuery)
                  track('search_submitted', {
                    search_type: 'profile_address_lookup',
                    term: address,
                  })
                  handleClose()
                  router.push(`/profile/${address}`)
                  return
                }

                if (parseNameIdentifierSearch(trimmedQuery)) {
                  const domain = fetchedDomains?.domains[0]
                  if (!domain) return

                  track('search_submitted', {
                    search_type: 'name_identifier_lookup',
                    term: trimmedQuery,
                    result: normalizeName(domain.name),
                  })
                  handleClose()
                  router.push(`/${encodeURIComponent(normalizeName(domain.name))}`)
                  return
                }

                const isBulkSearching = query.replaceAll(' ', ',').split(',').length > 1
                if (isBulkSearching) {
                  handleViewAllDomains()
                } else {
                  const lookupQuery = query.replace('.eth', '').trim() + '.eth'
                  track('search_submitted', {
                    search_type: 'name_lookup',
                    term: normalizeName(lookupQuery),
                  })
                  handleClose()
                  router.push(`/${normalizeName(lookupQuery)}`)
                }
              }
            }}
          />
          <button onClick={handleClose} className='hover:bg-primary/10 cursor-pointer rounded-md p-1 transition-colors'>
            <Cross className='text-foreground/90 h-4 w-4 md:h-5 md:w-5' />
          </button>
        </div>
        <p className='text-md text-neutral px-5 pt-3 pb-3 lg:px-7'>
          <strong>Bulk Search</strong>: Input up to 10k terms separated by commas or spaces, then press ENTER
        </p>

        {/* Results */}
        <div className='h-[calc(100dvh-160px)] overflow-y-auto md:max-h-[75vh]'>
          {query.trim() && (
            <>
              {/* Names */}
              {(isFetchedDomainsLoading || (fetchedDomains?.domains && fetchedDomains.domains.length > 0)) && (
                <div className='p-md md:p-lg flex flex-col gap-1'>
                  <div className='flex items-center'>
                    <h3 className='text-foreground px-3 font-bold md:text-2xl'>Names</h3>
                  </div>
                  <div className='flex flex-col'>
                    {isFetchedDomainsLoading
                      ? Array.from({ length: 5 }).map((_, index) => <NameLoadingRow key={index} />)
                      : fetchedDomains?.domains.map((domain) => (
                          <DomainSearchResult
                            key={domain.id}
                            domain={domain}
                            categories={categories}
                            onClose={handleClose}
                          />
                        ))}
                    <button
                      onClick={handleViewAllDomains}
                      className='text-primary hover:bg-primary/10 w-full cursor-pointer rounded-md p-3 text-left text-lg font-semibold transition-colors'
                    >
                      View all results →
                    </button>
                  </div>
                </div>
              )}

              {/* Categories */}
              {(isFetchedDomainsLoading || displayedCategories.length > 0) && (
                <div className='p-md pt-lg md:p-lg border-primary/20 flex flex-col gap-1 border-t'>
                  <div className='flex items-center'>
                    <h3 className='text-foreground px-3 font-bold md:text-2xl'>Categories</h3>
                  </div>
                  <div className='flex flex-col'>
                    {isFetchedDomainsLoading
                      ? Array.from({ length: 3 }).map((_, index) => <CategoryLoadingRow key={index} />)
                      : displayedCategories.map((category) => (
                          <Link
                            key={category.name}
                            href={`/categories/${category.name}`}
                            onClick={handleClose}
                            className='hover:bg-primary/10 flex w-full items-center justify-between rounded-md p-3 text-left transition-colors'
                          >
                            <div className='flex flex-row items-center gap-3'>
                              <Image
                                src={getCategoryDetails(category.name).avatar}
                                alt={`${category.name} avatar`}
                                width={100}
                                height={100}
                                className='h-9 w-9 rounded-full object-cover'
                              />
                              <div className='flex flex-col gap-px'>
                                <div className='text-foreground font-semibold'>{category.display_name}</div>
                                <div className='text-md text-foreground/60 line-clamp-1 font-medium'>
                                  {category.description}
                                </div>
                              </div>
                            </div>
                            <div className='text-md text-neutral font-semibold'>{category.member_count} names</div>
                          </Link>
                        ))}
                  </div>
                </div>
              )}

              {/* Profiles */}
              {(isFetchedProfilesLoading || (fetchedProfiles && fetchedProfiles.length > 0)) && (
                <div className='p-md pt-lg md:p-lg border-primary/20 flex flex-col gap-1 border-t'>
                  <div className='flex items-center'>
                    <h3 className='text-foreground px-3 font-bold md:text-2xl'>Users</h3>
                  </div>
                  <div className='flex flex-col'>
                    {isFetchedProfilesLoading
                      ? Array.from({ length: 3 }).map((_, i) => <UserLoadingRow key={i} />)
                      : fetchedProfiles?.map((profile, i) => {
                          const componentKey = `${profile.resolvedAddress?.id}-${i}`

                          // Prevent duplicate rows for user and owner + confusion on why owner but no user by having a combined label
                          const userIsOwner = profile.resolvedAddress?.id === profile.registrant?.id
                          if (userIsOwner && profile.resolvedAddress)
                            return (
                              <UserRow
                                key={componentKey}
                                name={profile.name}
                                address={profile.resolvedAddress.id}
                                role='owner & user'
                                onClick={handleClose}
                              />
                            )

                          return (
                            <Fragment key={componentKey}>
                              {profile.registrant && (
                                <UserRow
                                  name={profile.name}
                                  address={profile.registrant.id}
                                  role='owner'
                                  onClick={handleClose}
                                />
                              )}
                              {profile.resolvedAddress && (
                                <UserRow
                                  name={profile.name}
                                  address={profile.resolvedAddress.id}
                                  role='user'
                                  onClick={handleClose}
                                />
                              )}
                            </Fragment>
                          )
                        })}
                  </div>
                </div>
              )}

              {/* No results */}
              {isEmptyResults && (
                <div className='text-foreground/60 p-6 text-center'>
                  <NoResults label={`No results found for "${query}"`} height='400px' />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default GlobalSearchModal
