import React, { useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { Pencil, Trash } from 'ethereum-identity-kit'
import type { DashboardSync } from '../hooks/useDashboardSync'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import ModalShell, { modalDangerActionClassName, modalPrimaryActionClassName } from '@/components/ui/modal/modalShell'
import Notice from '@/components/ui/modal/notice'
import CopyButton from '@/components/ui/copyButton'
import MobileTabDropdown from '@/components/ui/mobileTabDropdown'
import DashboardViewLink from './DashboardViewLink'
import ShareIcon from 'public/icons/share-white.svg'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { undoWidgetEdit } from '@/state/reducers/dashboard'
import { MAX_DASHBOARDS } from '@/state/reducers/dashboard/types'
import PrimaryButton from '@/components/ui/buttons/primary'
import Input from '@/components/ui/input'
import { cn } from '@/utils/tailwind'
import Star from 'public/icons/star.svg'
import type { DashboardLayoutResponse } from '@/api/dashboard/types'

const defaultStar = <Image src={Star} alt='Default layout' className='h-3.5 w-3.5 shrink-0' height={14} width={14} />

const generateNewLayoutName = (layouts: DashboardLayoutResponse[]) => {
  const taken = new Set(layouts.map((layout) => layout.name))
  let name = 'New Layout'
  for (let n = 2; taken.has(name); n++) name = `New Layout ${n}`
  return name
}

type DialogAction = 'delete' | 'edit' | 'share'

const LayoutSelector = ({ sync, browseHref }: { sync: DashboardSync; browseHref: string }) => {
  const dispatch = useAppDispatch()
  const canUndo = useAppSelector((state) => state.dashboard.history.length > 0)
  const { reorder, selectedLayoutId, layouts, loadLayout, busy, status, createNewLayout, clearError } = sync
  const [order, setOrder] = useState<number[]>([])
  const [dialog, setDialog] = useState<DialogAction | null>(null)
  const suppressClick = useRef(false)
  const [draggingId, setDraggingId] = useState<number | null>(null)
  const press = useRef<{ id: number; x: number; dragging: boolean } | null>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const selected = layouts.find((layout) => layout.id === selectedLayoutId)

  const ordered = useMemo(() => {
    const position = (id: number) => (order.includes(id) ? order.indexOf(id) : order.length)
    return [...layouts].sort((a, b) => position(a.id) - position(b.id))
  }, [order, layouts])

  useEffect(() => {
    const tabs = tabsRef.current
    const active = tabs?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!active || !tabs) return
    const left = active.offsetLeft - tabs.scrollLeft
    if (left < 0) tabs.scrollLeft += left
    else if (left + active.offsetWidth > tabs.clientWidth)
      tabs.scrollLeft += left + active.offsetWidth - tabs.clientWidth
  }, [selectedLayoutId, selected?.name])

  if (!selected) return null

  const moveTab = (id: number, target: number) => {
    const ids = ordered.map((item) => item.id)
    const from = ids.indexOf(id)
    if (from === target || from < 0 || target < 0 || target >= ids.length) return
    ids.splice(from, 1)
    ids.splice(target, 0, id)
    setOrder(ids)
  }

  const drag = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = press.current
    if (!start || (Math.abs(start.x - event.clientX) < 4 && !start.dragging)) return
    start.dragging = true
    setDraggingId(start.id)
    const others = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-layout-id]')).filter(
      (tab) => tab.dataset.layoutId !== String(start.id)
    )
    const target = others.filter((tab) => {
      const bounds = tab.getBoundingClientRect()
      return event.clientX > bounds.left + bounds.width / 2
    }).length
    moveTab(start.id, target)
  }

  const select = (layout: DashboardLayoutResponse) => {
    if (layout.id !== selectedLayoutId) void loadLayout(layout)
  }

  const finishDrag = () => {
    const start = press.current
    if (start?.dragging) {
      const index = ordered.findIndex((item) => item.id === start.id)
      suppressClick.current = true
      if (layouts[index]?.id !== start.id) {
        void reorder(start.id, index).finally(() => setOrder([]))
      } else setOrder([])
    }
    press.current = null
    setDraggingId(null)
  }

  const atLimit = layouts.length >= MAX_DASHBOARDS

  return (
    <div className='flex min-w-0 flex-1 items-stretch justify-between'>
      <div className='flex min-w-0 flex-1 items-stretch px-1 md:items-center md:px-4'>
        <MobileTabDropdown
          className='max-xs:[&>button_img]:hidden min-w-0 md:hidden [&>[role=menu]]:min-w-40 [&>button]:gap-1 [&>button]:px-1 [&>button>svg]:min-w-3'
          value={String(selected.id)}
          options={ordered.map((layout) => ({
            value: String(layout.id),
            label: (
              <>
                <span className='truncate'>{layout.name}</span>
                {layout.isDefault && defaultStar}
              </>
            ),
            onClick: () => select(layout),
          }))}
        />
        <div
          ref={tabsRef}
          className='relative hidden h-10 min-w-0 items-center overflow-x-auto overflow-y-hidden md:flex [&::-webkit-scrollbar]:hidden'
          onPointerMove={drag}
          onPointerCancel={() => {
            press.current = null
            setDraggingId(null)
            setOrder([])
          }}
          onPointerUp={finishDrag}
        >
          {ordered.map((layout, index) => (
            <button
              type='button'
              key={layout.id}
              data-layout-id={layout.id}
              aria-pressed={layout.id === selectedLayoutId}
              aria-keyshortcuts='Alt+ArrowLeft Alt+ArrowRight'
              title={layout.name}
              disabled={busy}
              onPointerDown={(event) => {
                suppressClick.current = false
                if (event.button !== 0 || event.pointerType === 'touch') return
                event.currentTarget.setPointerCapture(event.pointerId)
                press.current = { id: layout.id, x: event.clientX, dragging: false }
              }}
              onKeyDown={(event) => {
                if (!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
                event.preventDefault()
                const target = index + (event.key === 'ArrowLeft' ? -1 : 1)
                if (target >= 0 && target < layouts.length) void reorder(layout.id, target)
              }}
              onClick={(event) => {
                if (event.detail && suppressClick.current) return
                select(layout)
              }}
              className={cn(
                'flex h-10 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 px-3 text-lg whitespace-nowrap transition-colors select-none',
                layout.id === selectedLayoutId
                  ? 'text-primary border-primary font-bold'
                  : 'border-transparent font-semibold opacity-50 hover:opacity-80',
                draggingId === layout.id && 'bg-secondary cursor-grabbing opacity-100'
              )}
            >
              {layout.isDefault && defaultStar}
              <span className='max-w-40 truncate'>{layout.name}</span>
            </button>
          ))}
        </div>
        <button
          type='button'
          onClick={() => createNewLayout(generateNewLayoutName(layouts))}
          disabled={busy || atLimit}
          aria-label='Create new layout'
          title={atLimit ? `Maximum of ${MAX_DASHBOARDS} dashboards` : 'Create new layout'}
          className='hover:bg-secondary text-foreground/80 hover:text-foreground flex w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-2xl leading-none font-light transition-colors disabled:cursor-not-allowed disabled:opacity-40 md:h-10 md:w-10'
        >
          +
        </button>
      </div>
      <span role='status' className='text-neutral sr-only self-center text-sm md:not-sr-only md:mr-3'>
        {status === 'saving' ? 'Saving…' : status === 'pending' ? 'Unsaved changes' : status === 'saved' ? 'Saved' : ''}
      </span>
      <div className='flex shrink-0 items-stretch'>
        <button
          type='button'
          disabled={busy}
          onClick={() => {
            clearError()
            setDialog('edit')
          }}
          aria-label='Edit dashboard'
          title='Edit dashboard'
          className='border-tertiary hover:bg-secondary xs:w-11 flex min-h-12 w-9 cursor-pointer items-center justify-center border-l-2 transition-all md:min-h-14 md:w-12'
        >
          <Pencil className='h-4 w-4' />
        </button>
        <button
          type='button'
          id='dashboard-undo'
          disabled={busy || !canUndo}
          onClick={() => dispatch(undoWidgetEdit())}
          aria-label='Undo last widget change'
          title='Undo last widget change'
          className='border-tertiary xs:w-11 enabled:hover:bg-secondary disabled:text-neutral/50 flex min-h-12 w-9 cursor-pointer items-center justify-center border-l-2 transition-colors disabled:cursor-not-allowed md:min-h-14 md:w-12'
        >
          <svg
            width='18'
            height='18'
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
            aria-hidden
          >
            <path d='M9 5 4 10l5 5M4 10h11a6 6 0 0 1 6 6v3' />
          </svg>
        </button>
        <button
          type='button'
          disabled={busy}
          onClick={() => {
            clearError()
            setDialog('delete')
          }}
          aria-label='Delete dashboard'
          title='Delete dashboard'
          className='border-tertiary xs:w-11 flex min-h-12 w-9 cursor-pointer items-center justify-center border-l-2 text-red-400 transition-all hover:bg-red-400/10 md:min-h-14 md:w-12'
        >
          <Trash className='h-4 w-4' />
        </button>
        <button
          type='button'
          disabled={busy}
          onClick={() => {
            clearError()
            setDialog('share')
          }}
          aria-label='Share dashboard'
          title='Share dashboard'
          className={cn(
            'border-tertiary hover:bg-secondary xs:w-11 flex min-h-12 w-9 cursor-pointer items-center justify-center gap-2 border-l-2 transition-all md:w-auto md:px-4',
            selected.isPublic && 'text-primary bg-primary-soft'
          )}
        >
          <Image src={ShareIcon} alt='' width={16} height={16} />
          <span className='hidden text-lg font-medium md:inline'>{selected.isPublic ? 'Published' : 'Share'}</span>
        </button>
        <DashboardViewLink
          href={browseHref}
          label='Explore dashboards'
          className='border-tertiary hover:bg-secondary text-primary text-md xs:px-2 flex items-center border-l-2 px-1.5 font-medium transition-colors md:px-3 md:text-lg'
        >
          <span>
            Explore<span className='hidden lg:inline'> dashboards</span>
          </span>
        </DashboardViewLink>
      </div>
      {dialog && (
        <LayoutDialog
          sync={sync}
          action={dialog}
          selected={selected}
          onClose={() => {
            setDialog(null)
            clearError()
          }}
        />
      )}
    </div>
  )
}

const LayoutDialog = ({
  sync,
  action,
  selected,
  onClose,
}: {
  sync: DashboardSync
  action: DialogAction
  selected: DashboardLayoutResponse
  onClose: () => void
}) => {
  const [name, setName] = useState(selected.name)
  const [isDefault, setIsDefault] = useState(selected.isDefault)
  const [colOverride, setColOverride] = useState(selected.colOverride)
  const deleting = action === 'delete'
  const sharing = action === 'share'
  const { busy, saveLayout, removeLayout, setPublished, error } = sync
  const shareUrl =
    selected.isPublic && selected.publicSlug
      ? new URL(`/dashboard/shared/${encodeURIComponent(selected.publicSlug)}`, window.location.origin).href
      : null

  const submit = async () => {
    if (busy) return
    if (sharing) {
      await setPublished(!selected.isPublic)
      return
    }
    const success = deleting ? await removeLayout() : await saveLayout({ name: name.trim(), isDefault, colOverride })
    if (success) onClose()
  }

  const actionText = sharing
    ? selected.isPublic
      ? 'Unpublish'
      : 'Publish dashboard'
    : deleting
      ? 'Delete'
      : 'Save changes'
  return createPortal(
    <ModalShell
      title={sharing ? 'Share dashboard' : deleting ? 'Delete dashboard' : 'Edit dashboard'}
      locked={busy}
      onClose={onClose}
      footer={
        <PrimaryButton
          onClick={submit}
          disabled={busy || (action === 'edit' && !name.trim())}
          className={
            deleting || (sharing && selected.isPublic) ? modalDangerActionClassName : modalPrimaryActionClassName
          }
        >
          {busy ? 'Please wait…' : actionText}
        </PrimaryButton>
      }
    >
      {sharing ? (
        <>
          {shareUrl ? (
            <>
              <Notice title='Published'>
                Anyone can view and copy this dashboard, including future edits. Unpublishing removes the public link
                and listing. Anyone who already made a copy keeps it.
              </Notice>
              <div className='border-tertiary bg-secondary flex items-center gap-3 rounded-md border p-3'>
                <Link href={shareUrl} className='text-primary min-w-0 flex-1 truncate text-lg hover:underline'>
                  {shareUrl}
                </Link>
                <CopyButton label='Copy share link' value={shareUrl} size={20} />
              </div>
            </>
          ) : (
            <Notice title='Publish to the community?' tone='warning'>
              Your wallet address, dashboard name, layout and widget settings, including searches and filters, will be
              public. Anyone can view and copy the dashboard. Future edits will also be public until you unpublish it.
            </Notice>
          )}
        </>
      ) : deleting ? (
        <p className='py-2 text-center text-lg font-medium wrap-anywhere'>
          Delete “{selected.name}” and all its widgets?
        </p>
      ) : (
        <>
          <Input
            label='Name'
            type='text'
            placeholder='My Dashboard'
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && name.trim()) void submit()
            }}
            maxLength={100}
            disabled={busy}
            required
          />
          <label className='p-md border-tertiary flex items-center justify-between rounded-md border text-lg font-medium'>
            Maximum columns
            <select
              className='bg-secondary rounded px-2 py-1'
              disabled={busy}
              value={colOverride ?? ''}
              onChange={(e) => setColOverride(Number(e.target.value) || null)}
            >
              <option value=''>Auto</option>
              {[1, 2, 3, 4].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <div className='p-md border-tertiary flex items-center justify-between rounded-md border'>
            <span className='text-lg font-medium'>Set as default dashboard</span>
            <button
              type='button'
              role='switch'
              aria-label='Set as default dashboard'
              aria-checked={isDefault}
              disabled={busy}
              onClick={() => setIsDefault(!isDefault)}
              className={cn(
                'relative h-6 w-11 cursor-pointer rounded-full transition-colors',
                isDefault ? 'bg-primary' : 'bg-tertiary'
              )}
            >
              <span
                className={cn(
                  'absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-lg transition-transform',
                  isDefault && 'translate-x-5'
                )}
              />
            </button>
          </div>
        </>
      )}
      {error && <Notice tone='danger'>{error}</Notice>}
    </ModalShell>,
    document.body
  )
}

export default LayoutSelector
