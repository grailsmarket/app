'use client'

import React, { useMemo, useState } from 'react'
import Image from 'next/image'
import { ShortArrow } from 'ethereum-identity-kit'
import { useCategories } from '@/components/filters/hooks/useCategories'
import { useClickAway } from '@/hooks/useClickAway'
import { getCategoryDetails } from '@/utils/getCategoryDetails'
import { API_URL } from '@/constants/api'
import { cn } from '@/utils/tailwind'
import CheckIcon from 'public/icons/check.svg'

const MAX_SELECTED_CLUBS = 10

interface CategoryMultiSelectProps {
  selectedClubs: string[]
  compact?: boolean
  onSelectedClubsChange: (clubs: string[]) => void
}

const CategoryMultiSelect: React.FC<CategoryMultiSelectProps> = ({ selectedClubs, onSelectedClubsChange, compact }) => {
  const [isOpen, setIsOpen] = useState(false)
  const [prefetch, setPrefetch] = useState(false)
  const needsCategoriesData = isOpen || prefetch || selectedClubs.length === 1
  const { categories, categoriesLoading } = useCategories({ enabled: needsCategoriesData })
  const dropdownRef = useClickAway(() => setIsOpen(false))

  const label = useMemo(() => {
    if (selectedClubs.length === 0) return 'All Categories'
    if (selectedClubs.length === 1)
      return (
        categories?.find((category) => category.name === selectedClubs[0])?.display_name ??
        (categoriesLoading ? 'Loading category…' : 'Category unavailable')
      )
    return `${selectedClubs.length} Categories`
  }, [categories, categoriesLoading, selectedClubs])

  const toggleCategory = (categoryName: string) => {
    if (selectedClubs.includes(categoryName)) {
      onSelectedClubsChange(selectedClubs.filter((club) => club !== categoryName))
      return
    }
    if (selectedClubs.length >= MAX_SELECTED_CLUBS) return
    onSelectedClubsChange([...selectedClubs, categoryName])
  }

  return (
    <div
      ref={dropdownRef as React.RefObject<HTMLDivElement>}
      className={cn('relative', compact ? 'w-full' : 'max-w-1/2')}
    >
      <button
        type='button'
        onClick={() => setIsOpen((open) => !open)}
        onMouseEnter={() => setPrefetch(true)}
        onFocus={() => setPrefetch(true)}
        className='border-tertiary hover:border-foreground/50 px-md flex h-10 w-full cursor-pointer items-center justify-between gap-1.5 rounded-sm border-2 bg-transparent transition-all @[40rem]/app:w-[210px] @[48rem]/app:px-3'
      >
        <div className='flex min-w-0 items-center gap-2'>
          {selectedClubs.length > 0 && (
            <div className='flex items-center -space-x-2.5'>
              {selectedClubs.slice(0, 3).map((club) => (
                <Image
                  key={club}
                  src={getCategoryDetails(club).avatar}
                  unoptimized={API_URL.startsWith('http:')}
                  alt=''
                  width={20}
                  height={20}
                  className='border-background h-5 w-5 rounded-full border'
                />
              ))}
            </div>
          )}
          <p className='text-md truncate font-medium whitespace-nowrap @[48rem]/app:text-lg'>{label}</p>
        </div>
        <ShortArrow className={cn('h-3 w-3 shrink-0 transition-transform', isOpen ? 'rotate-0' : 'rotate-180')} />
      </button>

      {isOpen && (
        <div
          className={cn(
            'bg-background border-tertiary absolute left-0 z-50 mt-1 w-full min-w-[240px] overflow-y-auto rounded-md border-2 shadow-lg',
            compact !== undefined ? 'max-h-44' : 'max-h-[min(420px,60vh)]'
          )}
        >
          <button
            type='button'
            onClick={() => onSelectedClubsChange([])}
            className={cn(
              'hover:bg-tertiary text-md flex w-full items-center gap-2 px-3 py-2 text-left font-medium transition-colors',
              selectedClubs.length === 0 && 'bg-secondary'
            )}
          >
            All Categories
          </button>
          {categories?.map((category) => {
            const isSelected = selectedClubs.includes(category.name)
            const details = getCategoryDetails(category.name)
            return (
              <button
                key={category.name}
                type='button'
                onClick={() => toggleCategory(category.name)}
                className={cn(
                  'hover:bg-tertiary text-md flex w-full items-center justify-between gap-2 px-3 py-2 text-left font-medium transition-colors',
                  isSelected && 'bg-secondary'
                )}
              >
                <span className='flex min-w-0 items-center gap-2'>
                  <Image
                    src={details.avatar}
                    unoptimized={API_URL.startsWith('http:')}
                    alt={category.display_name}
                    width={20}
                    height={20}
                    className='h-5 w-5 rounded-full'
                  />
                  <span className='truncate'>{category.display_name}</span>
                </span>
                {isSelected && <Image src={CheckIcon} alt='Selected' width={16} height={16} />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default CategoryMultiSelect
