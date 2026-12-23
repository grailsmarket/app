import Image from 'next/image'
import { useRef, useState } from 'react'
import { Check, ShortArrow } from 'ethereum-identity-kit'
import { useCategories } from '@/components/filters/hooks/useCategories'
import { API_URL } from '@/constants/api'
import { useClickAway } from '@/hooks/useClickAway'
import { getCategoryDetails } from '@/utils/getCategoryDetails'
import { cn } from '@/utils/tailwind'

export function CategoryAvatar({ name }: { name: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return (
    <Image
      src={getCategoryDetails(encodeURIComponent(name)).avatar}
      unoptimized={API_URL.startsWith('http:')}
      alt=''
      width={20}
      height={20}
      onError={() => setFailed(true)}
      className='border-background h-5 w-5 shrink-0 rounded-full border object-cover'
    />
  )
}

type Props = {
  selected: string[]
  multiple?: boolean
  allowAll?: boolean
  className?: string
  onChange: (categories: string[]) => void
}

export default function WidgetCategories({ selected, multiple, allowAll = multiple, className, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const dropdown = useClickAway<HTMLDivElement>(() => setOpen(false))
  const { categories, categoriesLoading } = useCategories({ enabled: open || selected.length > 0 })
  const first = categories?.find((category) => category.name === selected[0])
  const label = !selected.length
    ? allowAll
      ? 'All Categories'
      : 'Select a category'
    : selected.length > 1
      ? `${selected.length} categories`
      : first?.display_name || (categoriesLoading ? 'Loading category…' : 'Category unavailable')

  const close = () => {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }

  const choose = (name?: string) => {
    if (!name || !multiple) {
      onChange(name ? [name] : [])
      close()
      return
    }
    onChange(selected.includes(name) ? selected.filter((item) => item !== name) : [...selected, name])
  }

  return (
    <div
      ref={dropdown}
      className={cn('border-tertiary relative min-w-0 border-b', className)}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') close()
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <button
        type='button'
        ref={trigger}
        aria-expanded={open}
        aria-label={`Category: ${label}`}
        onClick={() => setOpen(!open)}
        className='hover:bg-secondary flex h-10 w-full cursor-pointer items-center gap-2 px-3 text-lg transition-colors'
      >
        {selected.length > 0 && (
          <span className='flex shrink-0 -space-x-2'>
            {selected.slice(0, 3).map((name) => (
              <CategoryAvatar key={name} name={name} />
            ))}
          </span>
        )}
        <span className='truncate'>{label}</span>
        <ShortArrow className={cn('ml-auto h-3 w-3 shrink-0 transition-transform', open ? 'rotate-0' : 'rotate-180')} />
      </button>
      {open && (
        <div className='border-tertiary bg-background absolute top-11 left-0 z-10 max-h-44 w-full overflow-y-auto rounded-md border-2 shadow-lg'>
          {allowAll && (
            <button
              type='button'
              aria-pressed={!selected.length}
              onClick={() => choose()}
              className='hover:bg-secondary flex w-full cursor-pointer items-center justify-between px-3 py-2 text-lg font-medium'
            >
              All Categories
              {!selected.length && <Check className='text-primary h-4 w-4' />}
            </button>
          )}
          {!categories?.length && (
            <p className='text-neutral px-3 py-2 text-lg'>
              {categoriesLoading ? 'Loading categories…' : 'No categories available'}
            </p>
          )}
          {categories?.map(({ name, display_name }) => (
            <button
              type='button'
              key={name}
              onClick={() => choose(name)}
              aria-pressed={selected.includes(name)}
              className='hover:bg-secondary flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-lg font-medium'
            >
              <CategoryAvatar name={name} />
              <span className='truncate'>{display_name}</span>
              {selected.includes(name) && <Check className='text-primary ml-auto h-4 w-4 shrink-0' />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
