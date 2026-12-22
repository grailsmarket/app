'use client'

import React, { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import { Cross } from 'ethereum-identity-kit'
import { useAppDispatch } from '@/state/hooks'
import { clearDomainFilters, updateDomainFilters } from '@/state/reducers/dashboard'
import FilterDropdown from '@/components/filters/components/FilterDropdown'
import FilterSelector from '@/components/filters/components/FilterSelector'
import DatePicker from '@/components/ui/datepicker'
import { CategoryAvatar } from './WidgetCategories'
import { useCategories } from '@/components/filters/hooks/useCategories'
import { localizeNumber } from '@/utils/localizeNumber'
import { cn } from '@/utils/tailwind'
import arrowDown from 'public/icons/arrow-down.svg'
import type { CategoryType } from '@/types/domains'
import filter from 'public/icons/filter.svg'
import type { NameFilters, StatusType } from '@/types/filters/name'
import {
  MARKET_FILTER_LABELS,
  MARKET_FILTER_OPTION_LABELS,
  MARKET_FILTER_OPTIONS,
  MARKETPLACE_OPTION_LABELS,
  MARKETPLACE_OPTIONS,
  MARKETPLACE_TYPE_FILTER_LABELS,
  NAME_STATUS_FILTER_LABELS,
  TEXT_MATCH_FILTER_LABELS,
  TEXT_NON_MATCH_FILTER_LABELS,
  TYPE_FILTER_OPTION_LABELS,
  TYPE_FILTER_OPTIONS,
} from '@/constants/filters/name'

const STATUS_OPTIONS = ['none', ...NAME_STATUS_FILTER_LABELS] as const
const STATUS_OPTION_LABELS: Record<string, string> = {
  none: '---',
  ...Object.fromEntries(NAME_STATUS_FILTER_LABELS.map((s) => [s, s])),
}
const RELATED_RANGE_FILTERS = [
  ['length', 'Length'],
  ['priceRange', 'Price'],
  ['offerRange', 'Offer'],
] as const
// The related-search API has no marketplace or count filters.
const RANGE_FILTERS = [
  ...RELATED_RANGE_FILTERS,
  ['watchersCount', 'Watchlists'],
  ['viewCount', 'Views'],
  ['clubsCount', 'Categories'],
] as const
const BOUNDS = ['min', 'max'] as const
const inputClassName =
  'border-primary/20 p-md w-1/2 min-w-0 rounded-sm border-2 text-md outline-none focus:border-primary'

interface DomainsWidgetFiltersProps {
  instanceId: string
  filters: NameFilters
  relatedSearch: boolean
}

// Keep all edits local to this instance. Page filters use a separate URL-backed store.
const DomainsWidgetFilters = ({ instanceId, filters, relatedSearch }: DomainsWidgetFiltersProps) => {
  const dispatch = useAppDispatch()
  const [showCategories, setShowCategories] = useState(false)
  const { categories, categoriesLoading } = useCategories()

  const update = (patch: Partial<NameFilters>) => dispatch(updateDomainFilters({ id: instanceId, filters: patch }))
  const selected = filters.categories
  const firstCategory =
    categories?.find((c) => c.name === selected[0])?.display_name ??
    (selected.length ? (categoriesLoading ? 'Loading…' : 'Unavailable') : '')
  const categorySummary = selected.length > 1 ? `${firstCategory} +${selected.length - 1}` : firstCategory

  return (
    <div className='border-tertiary flex h-full overflow-hidden border-r'>
      <div
        inert={showCategories}
        className={cn(
          'divide-tertiary w-full shrink-0 divide-y overflow-y-auto overscroll-contain pb-2 transition-transform',
          showCategories && '-translate-x-full'
        )}
      >
        <div className='p-lg pb-md flex items-center justify-between'>
          <div className='flex items-center gap-2'>
            <Image src={filter} alt='' width={16} height={16} />
            <h4 className='text-lg font-medium'>Filters</h4>
          </div>
          <button
            className='px-lg bg-secondary h-10 cursor-pointer rounded-sm text-lg font-medium transition-opacity hover:opacity-70'
            onClick={() => dispatch(clearDomainFilters(instanceId))}
          >
            Clear
          </button>
        </div>
        <button
          className='p-lg hover:bg-secondary flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm'
          onClick={() => setShowCategories(true)}
        >
          <span className='text-lg font-medium'>Categories</span>
          <span className='text-neutral text-md ml-auto flex min-w-0 items-center gap-1.5 font-medium'>
            {selected[0] && <CategoryAvatar key={selected[0]} name={selected[0]} />}
            <span className='truncate'>{categorySummary}</span>
          </span>
          <Image src={arrowDown} alt='' className='-rotate-90' />
        </button>
        <FilterDropdown<StatusType | 'none'>
          label='Status'
          value={filters.status[0] ?? 'none'}
          options={STATUS_OPTIONS}
          optionLabels={STATUS_OPTION_LABELS}
          onChange={(value) => update({ status: value === 'none' ? [] : [value] })}
          noneValue='none'
        />
        <div>
          {MARKET_FILTER_LABELS.map((label) => (
            <FilterDropdown
              key={label}
              label={label}
              value={filters.market[label]}
              options={MARKET_FILTER_OPTIONS}
              optionLabels={MARKET_FILTER_OPTION_LABELS}
              onChange={(value) => update({ market: { ...filters.market, [label]: value } })}
              noneValue='none'
            />
          ))}
          {!relatedSearch && (
            <FilterDropdown
              label='Marketplace'
              value={filters.market.marketplace}
              options={MARKETPLACE_OPTIONS}
              optionLabels={MARKETPLACE_OPTION_LABELS}
              onChange={(marketplace) => update({ market: { ...filters.market, marketplace } })}
              noneValue='none'
            />
          )}
        </div>
        <div className='p-lg flex flex-col gap-3'>
          {TEXT_MATCH_FILTER_LABELS.map((label) => (
            <label key={label} className='flex items-center justify-between gap-1 text-lg font-medium'>
              {label}
              <input
                type='text'
                placeholder={label}
                value={filters.textMatch[label]}
                onChange={(e) => update({ textMatch: { ...filters.textMatch, [label]: e.target.value } })}
                className={inputClassName}
              />
            </label>
          ))}
        </div>
        <div className='p-lg flex flex-col gap-3'>
          {TEXT_NON_MATCH_FILTER_LABELS.map((label) => (
            <label key={label} className='text-md flex items-center justify-between gap-1 font-medium'>
              {label}
              <input
                type='text'
                placeholder={label}
                value={filters.textNonMatch[label]}
                onChange={(e) => update({ textNonMatch: { ...filters.textNonMatch, [label]: e.target.value } })}
                className={inputClassName}
              />
            </label>
          ))}
        </div>
        {(relatedSearch ? RELATED_RANGE_FILTERS : RANGE_FILTERS).map(([key, label]) => {
          const decimal = key === 'priceRange' || key === 'offerRange'
          return (
            <div className='p-lg flex items-center justify-between gap-2' key={key}>
              <p className='text-lg font-medium'>{label}</p>
              <div className='flex w-2/3 gap-2'>
                {BOUNDS.map((bound) => (
                  <input
                    key={bound}
                    type='number'
                    inputMode={decimal ? 'decimal' : 'numeric'}
                    min={0}
                    step={decimal ? 'any' : 1}
                    aria-label={`${label} ${bound}`}
                    placeholder={bound === 'min' ? 'Min' : 'Max'}
                    value={filters[key][bound] ?? ''}
                    onChange={(e) => {
                      const num = Math.max(0, e.target.valueAsNumber)
                      const value = Number.isFinite(num) ? (decimal ? num : Math.floor(num)) : null
                      update({ [key]: { ...filters[key], [bound]: value } })
                    }}
                    className={inputClassName}
                  />
                ))}
              </div>
            </div>
          )
        })}
        <CreationDateFilter value={filters.creationDate} onChange={(creationDate) => update({ creationDate })} />
        <div>
          {MARKETPLACE_TYPE_FILTER_LABELS.map((label) => (
            <FilterDropdown
              key={label}
              label={label}
              value={filters.type[label]}
              options={TYPE_FILTER_OPTIONS}
              optionLabels={TYPE_FILTER_OPTION_LABELS}
              onChange={(value) => update({ type: { ...filters.type, [label]: value } })}
              noneValue='none'
              dropdownPosition='top'
            />
          ))}
        </div>
      </div>
      {showCategories && (
        <div className='w-full shrink-0 -translate-x-full overflow-y-auto overscroll-contain pb-8'>
          <button
            className='p-lg hover:bg-secondary border-tertiary flex w-full cursor-pointer items-center gap-2 border-b'
            onClick={() => setShowCategories(false)}
          >
            <Image src={arrowDown} alt='Back' className='rotate-90' />
            <span className='text-lg font-medium'>Categories</span>
          </button>
          {categoriesLoading ? (
            <div className='flex items-center justify-center py-8'>
              <div className='border-primary h-5 w-5 animate-spin rounded-full border-b-2' />
            </div>
          ) : !categories?.length ? (
            <div className='text-neutral px-4 py-8 text-center text-sm'>No categories found</div>
          ) : (
            <CategoryFilter
              categories={categories}
              selected={selected}
              onChange={(categories) => update({ categories })}
            />
          )}
        </div>
      )}
    </div>
  )
}

const CreationDateFilter = ({
  value,
  onChange,
}: {
  value: NameFilters['creationDate']
  onChange: (value: NameFilters['creationDate']) => void
}) => {
  const [picker, setPicker] = useState<'min' | 'max' | null>(null)
  const dates = {
    min: value.min ? new Date(value.min + 'T00:00:00') : undefined,
    max: value.max ? new Date(value.max + 'T00:00:00') : undefined,
  }

  return (
    <div className='p-lg flex flex-col gap-2'>
      <p className='text-lg font-medium'>Creation Date</p>
      <div className='flex gap-2'>
        {BOUNDS.map((bound) => (
          <div className='border-primary/20 flex w-1/2 items-center rounded-sm border-2' key={bound}>
            <button
              onClick={() => setPicker(bound)}
              className='p-md hover:bg-secondary text-md flex-1 cursor-pointer text-left transition-colors'
              aria-label={`Choose ${bound} creation date`}
            >
              {dates[bound]?.toLocaleDateString() ?? (
                <span className='text-neutral'>{bound === 'min' ? 'Min date' : 'Max date'}</span>
              )}
            </button>
            {value[bound] && (
              <button
                className='cursor-pointer px-1 hover:opacity-80'
                aria-label={`Clear ${bound} creation date`}
                onClick={() => onChange({ ...value, [bound]: null })}
              >
                <Cross width={12} height={12} />
              </button>
            )}
          </div>
        ))}
      </div>
      {/* A transformed grid item would otherwise clip this fixed overlay. */}
      {picker &&
        createPortal(
          <div className='fixed inset-0 z-1000 flex items-center justify-center bg-black/40 p-2 backdrop-blur-sm'>
            <DatePicker
              onSelect={(timestamp) => {
                const date = new Date(timestamp * 1000)
                const mm = String(date.getMonth() + 1).padStart(2, '0')
                const dd = String(date.getDate()).padStart(2, '0')
                onChange({ ...value, [picker]: `${date.getFullYear()}-${mm}-${dd}` })
              }}
              onClose={() => setPicker(null)}
              maxDate={picker === 'min' ? dates.max : undefined}
              minDate={picker === 'max' ? dates.min : undefined}
              currentDate={dates[picker]}
              hideTime
              className='max-h-full w-88 max-w-full overflow-auto'
            />
          </div>,
          document.body
        )}
    </div>
  )
}

const memberCount = (categories: CategoryType[]) =>
  localizeNumber(categories.reduce((sum, c) => sum + c.member_count, 0))

const CategoryFilter = ({
  categories,
  selected,
  onChange,
}: {
  categories: CategoryType[]
  selected: string[]
  onChange: (selected: string[]) => void
}) => {
  const groups = useMemo(() => {
    const map = new Map<string, CategoryType[]>()
    for (const cat of categories) {
      for (const group of cat.classifications?.length ? cat.classifications : ['Other']) {
        if (!map.has(group)) map.set(group, [])
        map.get(group)?.push(cat)
      }
    }
    for (const cats of map.values()) cats.sort((a, b) => a.name.localeCompare(b.name))
    return Array.from(map.entries())
  }, [categories])

  const allSelected = categories.every((c) => selected.includes(c.name))
  const toggleAll = () => onChange(allSelected ? [] : categories.map((c) => c.name))

  return (
    <>
      <div
        className='p-lg hover:bg-secondary border-tertiary flex w-full cursor-pointer items-center justify-between gap-2 border-b'
        onClick={toggleAll}
      >
        <p className='text-lg font-medium'>All</p>
        <p className='text-neutral ml-auto text-xs font-medium'>{memberCount(categories)}</p>
        <FilterSelector onClick={toggleAll} isActive={allSelected} />
      </div>
      {groups.map(([group, items]) => (
        <details key={group} className='group border-tertiary border-b'>
          <summary className='p-lg hover:bg-secondary flex min-h-14 cursor-pointer items-center justify-between gap-2'>
            <span className='text-lg font-bold capitalize'>{group}</span>
            <span className='text-md ml-auto font-medium'>{memberCount(items)}</span>
            <Image src={arrowDown} alt='' className='transition-transform group-open:rotate-180' />
          </summary>
          {items.map(({ name, display_name, member_count }) => {
            const active = selected.includes(name)
            const toggle = () => onChange(active ? selected.filter((c) => c !== name) : [...selected, name])
            return (
              <div
                key={name}
                className='p-lg hover:bg-secondary flex cursor-pointer items-center justify-between gap-2'
                onClick={toggle}
              >
                <CategoryAvatar name={name} />
                <span className='text-lg font-medium'>{display_name}</span>
                <span className='text-neutral ml-auto text-xs font-medium'>{localizeNumber(member_count)}</span>
                <FilterSelector onClick={toggle} isActive={active} />
              </div>
            )
          })}
        </details>
      ))}
    </>
  )
}

export default DomainsWidgetFilters
