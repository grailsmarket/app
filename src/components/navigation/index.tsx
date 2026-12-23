'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import Cart from './cart'
import Pages from './pages'
import Link from 'next/link'
import Image from 'next/image'
import Hamburger from './hamburger'
import Watchlist from './watchlist'
import SearchIcon from './searchIcon'
import { cn } from '@/utils/tailwind'
import Searchbar from '../ui/searchbar'
import logoMobile from 'public/logo.svg'
import logo from 'public/logo-w-text.svg'
import logoMobileWinter from 'public/logo-winter.svg'
import logoWinter from 'public/logo-w-text-winter.svg'
import SnowBorder from '../winter-snow/SnowBorder'
import Notifications from './notifications'
import Chats from './chats'
import { useNavbar } from '@/context/navbar'
import { useAppSelector } from '@/state/hooks'
import SignInButton from '../ui/buttons/signInButton/index'
import { selectMarketplaceFilters } from '@/state/reducers/filters/marketplaceFilters'
import { selectProfileListingsFilters } from '@/state/reducers/filters/profileListingsFilter'
import { selectCategoryDomainsFilters } from '@/state/reducers/filters/categoryDomainsFilters'
import Explore from './dropdowns/explore'
import Categories from './dropdowns/categories'
import CrossIcon from 'public/icons/cross.svg'
import More from './dropdowns/more'
import Premium from './dropdowns/premium'
import { useUserContext } from '@/context/user'
import { useQueryClient } from '@tanstack/react-query'
import { useIsTouchDevice } from '@/hooks/useDevice'
import {
  categoriesDropdownQueryOptions,
  exploreDropdownQueryOptions,
  premiumDropdownQueryOptions,
} from './dropdowns/queries'

const Navigation = ({ showInfo }: { showInfo: boolean }) => {
  const [dropdownOption, setDropdownOption] = useState<string | null>(null)
  const [previousDropdownOption, setPreviousDropdownOption] = useState<string | null>(null)
  const [isVisible, setIsVisible] = useState(true)
  const [lastScrollY, setLastScrollY] = useState(0)
  const { setNavbarVisible, hideWhenKeyboardOpen } = useNavbar()
  const { userAddress, authStatus } = useUserContext()
  const queryClient = useQueryClient()
  const isTouchDevice = useIsTouchDevice()
  const hasPrefetchedRef = useRef(false)
  const [showWinterTheme, setShowWinterTheme] = useState(false)

  useEffect(() => {
    setShowWinterTheme(new Date().getMonth() === 11)
  }, [])

  const prefetchDropdownData = useCallback(() => {
    if (isTouchDevice || hasPrefetchedRef.current) return

    hasPrefetchedRef.current = true
    const isAuthenticated = authStatus === 'authenticated'
    void queryClient.prefetchQuery(categoriesDropdownQueryOptions())
    void queryClient.prefetchQuery(exploreDropdownQueryOptions(isAuthenticated))
    void queryClient.prefetchQuery(premiumDropdownQueryOptions(isAuthenticated))
  }, [isTouchDevice, authStatus, queryClient])

  // Check if any filter panel is open
  const marketplaceFilters = useAppSelector(selectMarketplaceFilters)
  const profileFilters = useAppSelector(selectProfileListingsFilters)
  const categoryFilters = useAppSelector(selectCategoryDomainsFilters)
  const isAnyFilterOpen = marketplaceFilters.open || profileFilters.open || categoryFilters.open

  // Compute effective visibility (visible if scrolled up OR filters are open).
  const effectiveVisibility = (isVisible || isAnyFilterOpen || !!dropdownOption) && !hideWhenKeyboardOpen

  // Update context whenever effective visibility changes
  useEffect(() => {
    setNavbarVisible(effectiveVisibility)
  }, [effectiveVisibility, setNavbarVisible])

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY

      // Show navbar when scrolling up or at top, hide when scrolling down
      if (currentScrollY < lastScrollY || currentScrollY < 10) {
        setIsVisible(true)
      } else if (currentScrollY > lastScrollY && currentScrollY > 60) {
        setIsVisible(false)
      }

      setLastScrollY(currentScrollY)
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [lastScrollY])

  const handleDropdownOption = (option: string | null) => {
    setPreviousDropdownOption(dropdownOption)
    setDropdownOption(option)
  }

  useEffect(() => {
    if (dropdownOption === null) {
      setTimeout(() => {
        setPreviousDropdownOption(null)
      }, 400)
    }
  }, [dropdownOption])

  // Lock body scroll when dropdown is open on mobile
  useEffect(() => {
    if (dropdownOption) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }

    return () => {
      document.body.style.overflow = ''
    }
  }, [dropdownOption])

  return (
    <header
      onMouseLeave={() => {
        setPreviousDropdownOption(dropdownOption)
        setDropdownOption(null)
      }}
      className={cn(
        'bg-background border-tertiary app:border-r-2 app:border-l-2 max-w-app sticky top-0 left-0 z-50 mx-auto h-14 w-full border-b-2 transition-transform duration-300 md:h-18',
        showInfo ? 'mt-6' : '',
        !effectiveVisibility ? '-translate-y-full' : 'translate-y-0'
      )}
    >
      <nav className='bg-background max-w-app px-md md:px-lg xl:px-xl relative z-30 mx-auto flex h-full items-center justify-between'>
        <div onMouseEnter={prefetchDropdownData} className='flex min-w-0 items-center gap-2 md:gap-3 xl:gap-4'>
          <Link
            href='/'
            onMouseEnter={() => {
              setPreviousDropdownOption(dropdownOption)
              handleDropdownOption(null)
            }}
            className='-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-md transition-opacity hover:opacity-80 md:ml-0 md:h-auto md:w-auto'
            aria-label='Grails Market home'
          >
            <Image
              src={showWinterTheme ? logoMobileWinter : logoMobile}
              alt='Grails Market'
              width={32}
              height={32}
              className='block h-8 w-auto md:h-9 xl:hidden'
            />
            <Image
              src={showWinterTheme ? logoWinter : logo}
              alt='Grails Market'
              width={130}
              height={40}
              className='hidden h-11 w-32 xl:block'
              priority
            />
          </Link>
          <div className='hidden lg:block'>
            <Searchbar onSearch={() => {}} className='h-10 w-44' placeholder='Search (type /)' />
          </div>
          <Pages
            className='hidden md:flex md:max-xl:gap-3 md:max-xl:text-lg'
            setDropdownOption={handleDropdownOption}
            dropdownOption={dropdownOption}
            onClick={() => {
              setPreviousDropdownOption(dropdownOption)
              setDropdownOption(null)
            }}
          />
          {showWinterTheme && <SnowBorder />}
        </div>
        <div
          className={cn(
            'flex min-w-0 items-center justify-end gap-3 xl:gap-4',
            'md:max-lg:[&_.sign-in-button-content]:px-3! lg:max-xl:[&_.signed-in-user-profile-name]:max-w-24!',
            // The kit renders the name or its loading placeholder between the avatar and arrow.
            // Keep the name as the wallet button's accessible label.
            'md:max-lg:[&_.signed-in-user-profile-content>:nth-child(2)]:sr-only!'
          )}
          onMouseEnter={() => {
            setPreviousDropdownOption(dropdownOption)
            handleDropdownOption(null)
          }}
        >
          <div className='flex min-w-0 items-center gap-3 xl:gap-4'>
            <SearchIcon />
            <Cart />
            <Chats />
            <Notifications />
            <Watchlist />
            <Hamburger
              onClick={() => {
                setPreviousDropdownOption(dropdownOption)
                setDropdownOption(dropdownOption === 'explore' ? null : 'explore')
              }}
              isOpen={dropdownOption === 'explore'}
            />
          </div>
          <SignInButton />
        </div>
      </nav>
      <div
        className={cn(
          'border-tertiary bg-background/80 p-lg pt-lg md:p-xl absolute top-14 left-0 -z-10 flex h-[calc(100dvh-56px)] w-full flex-col justify-between gap-4 overflow-y-scroll border-b-2 shadow-none backdrop-blur-md transition-all duration-500 ease-out md:top-16 md:h-fit md:shadow-md md:duration-350',
          dropdownOption ? 'translate-y-0' : '-translate-y-full'
        )}
      >
        <div className='flex w-full flex-col'>
          {userAddress && (
            <Link
              href={`/profile/${userAddress}`}
              onClick={() => {
                setPreviousDropdownOption(dropdownOption)
                setDropdownOption(null)
              }}
              className='px-md border-neutral flex items-center justify-between gap-1.5 border-b-2 py-3 md:hidden'
            >
              <h3 className='text-3xl font-semibold'>My Profile</h3>
              {/* <Image src={ArrowrightIcon} alt='Arrow Right' width={24} height={24} /> */}
            </Link>
          )}
          <div
            className={cn(
              'border-neutral w-full border-b-2 md:border-none',
              dropdownOption === 'explore' || (dropdownOption === null && previousDropdownOption === 'explore')
                ? 'block'
                : 'block md:hidden'
            )}
          >
            <Explore
              dropdownOption={dropdownOption}
              setDropdownOption={handleDropdownOption}
              previousDropdownOption={previousDropdownOption}
            />
          </div>
          <div
            className={cn(
              'border-neutral w-full border-b-2 md:border-none',
              dropdownOption === 'premium' || (dropdownOption === null && previousDropdownOption === 'premium')
                ? 'block'
                : 'block md:hidden'
            )}
          >
            <Premium
              dropdownOption={dropdownOption}
              setDropdownOption={handleDropdownOption}
              previousDropdownOption={previousDropdownOption}
            />
          </div>
          <div
            className={cn(
              'border-neutral w-full border-b-2 md:border-none',
              dropdownOption === 'categories' || (dropdownOption === null && previousDropdownOption === 'categories')
                ? 'block'
                : 'block md:hidden'
            )}
          >
            <Categories
              dropdownOption={dropdownOption}
              setDropdownOption={handleDropdownOption}
              previousDropdownOption={previousDropdownOption}
            />
          </div>
          {/* <div
            className={cn(
              'border-neutral w-full border-b-2 md:border-none',
              dropdownOption === 'leaderboard' || (dropdownOption === null && previousDropdownOption === 'leaderboard')
                ? 'block'
                : 'block block md:hidden'
            )}
          >
            <Leaderboard setDropdownOption={handleDropdownOption} previousDropdownOption={previousDropdownOption} />
          </div> */}
          <div
            className={cn(
              'w-full',
              dropdownOption === 'more' || (dropdownOption === null && previousDropdownOption === 'more')
                ? 'block'
                : 'block md:hidden'
            )}
          >
            <More setDropdownOption={handleDropdownOption} previousDropdownOption={previousDropdownOption} />
          </div>
        </div>
        <div
          className='pt-lg py-md border-neutral flex w-full items-center justify-center gap-1.5 border-t-2 opacity-70 md:hidden'
          onClick={() => {
            setPreviousDropdownOption(dropdownOption)
            setDropdownOption(null)
          }}
        >
          <Image src={CrossIcon} alt='Cross' width={14} height={14} />
          <p>Close</p>
        </div>
      </div>
    </header>
  )
}

export default Navigation
