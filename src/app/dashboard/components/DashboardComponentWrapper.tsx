'use client'

import React, { useEffect, useRef, useState } from 'react'
import { Cross } from 'ethereum-identity-kit'
import { useContainerWidth } from 'react-grid-layout'
import SecondaryButton from '@/components/ui/buttons/secondary'
import { AppContainerWidthContext } from '@/hooks/useAppContainerWidth'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import PrimaryButton from '@/components/ui/buttons/primary'
import { modalActionClassName, modalDangerActionClassName } from '@/components/ui/modal/modalShell'
import { hasCustomSettings, removeComponent, renameComponent } from '@/state/reducers/dashboard'
import { selectDashboardComponent } from '@/state/reducers/dashboard/selectors'
import { WIDGET_LABELS, type DashboardComponentType } from '@/state/reducers/dashboard/types'

// Keep a failed widget removable and leave the rest of the dashboard usable.
class WidgetErrorBoundary extends React.Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <div role='alert' className='p-lg flex h-full flex-col items-center justify-center gap-3 text-center'>
        <p className='text-neutral text-lg'>This widget couldn’t load.</p>
        <SecondaryButton onClick={() => this.setState({ failed: false })}>Try again</SecondaryButton>
      </div>
    )
  }
}

interface DashboardComponentWrapperProps {
  id: string
  type: DashboardComponentType
  readOnly?: boolean
  onAdjust: (key: string, resize: boolean) => void
  children: React.ReactNode
}

const DashboardComponentWrapper: React.FC<DashboardComponentWrapperProps> = ({
  id,
  type,
  readOnly = false,
  onAdjust,
  children,
}) => {
  const dispatch = useAppDispatch()
  const config = useAppSelector((state) => selectDashboardComponent(state, id))
  // Don't mount personal queries or show custom titles when viewing a public layout.
  const isPrivate = readOnly && (type === 'watchlist' || type === 'portfolio-summary' || type === 'expiring-domains')
  const displayName = isPrivate ? WIDGET_LABELS[type] : config?.name || WIDGET_LABELS[type]
  const { width, mounted, containerRef } = useContainerWidth({ measureBeforeMount: true })
  const [isEditing, setIsEditing] = useState(false)
  const [editValue, setEditValue] = useState(displayName)
  const inputRef = useRef<HTMLInputElement>(null)
  const titleRef = useRef<HTMLButtonElement>(null)
  const removalDialog = useRef<HTMLDialogElement>(null)

  const remove = () => {
    removalDialog.current?.close()
    dispatch(removeComponent(id))
    requestAnimationFrame(() => document.getElementById('dashboard-undo')?.focus({ preventScroll: true }))
  }

  useEffect(() => {
    if (isEditing) inputRef.current?.select()
  }, [isEditing])

  const finishRename = (save: boolean) => {
    const trimmed = editValue.trim()
    if (save && trimmed && trimmed !== displayName) dispatch(renameComponent({ id, name: trimmed }))
    setIsEditing(false)
  }

  return (
    <section
      aria-label={displayName}
      className='border-tertiary bg-background flex h-full flex-col overflow-hidden rounded-lg border'
    >
      {readOnly ? (
        <h2 className='border-tertiary px-lg shrink-0 truncate border-b py-3 text-lg font-semibold' title={displayName}>
          {displayName}
        </h2>
      ) : (
        <div className='dashboard-drag-handle border-tertiary flex min-h-11 shrink-0 cursor-grab touch-none items-center gap-1 border-b px-1.5 select-none active:cursor-grabbing'>
          <div
            tabIndex={0}
            role='group'
            aria-label={`Move ${displayName} with arrow keys. Hold Shift to resize.`}
            title='Drag or use arrow keys to move. Hold Shift and use arrow keys to resize.'
            className='text-neutral hover:text-primary z-10 shrink-0 rounded p-1.5'
            onKeyDown={(event) => {
              if (!event.key.startsWith('Arrow') || event.metaKey || event.ctrlKey || event.altKey) return
              event.preventDefault()
              onAdjust(event.key, event.shiftKey)
            }}
          >
            <svg width='14' height='14' viewBox='0 0 16 16' fill='currentColor' aria-hidden>
              <circle cx='4' cy='3' r='1.5' />
              <circle cx='12' cy='3' r='1.5' />
              <circle cx='4' cy='8' r='1.5' />
              <circle cx='12' cy='8' r='1.5' />
              <circle cx='4' cy='13' r='1.5' />
              <circle cx='12' cy='13' r='1.5' />
            </svg>
          </div>
          {isEditing ? (
            <input
              ref={inputRef}
              aria-label='Widget name'
              maxLength={256}
              value={editValue}
              onChange={(event) => setEditValue(event.target.value)}
              onBlur={() => finishRename(true)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return
                event.preventDefault()
                finishRename(event.key === 'Enter')
                requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }))
              }}
              className='bg-secondary min-w-0 flex-1 rounded px-1.5 py-1 text-lg font-semibold select-text'
            />
          ) : (
            <button
              type='button'
              ref={titleRef}
              aria-label={`Rename ${displayName}`}
              title={displayName}
              className='hover:text-primary min-w-0 cursor-text truncate py-1 text-left text-lg font-semibold'
              onClick={() => {
                setEditValue(displayName)
                setIsEditing(true)
              }}
            >
              {displayName}
            </button>
          )}
          <button
            type='button'
            aria-label={`Remove ${displayName}`}
            onClick={() => {
              if (config && hasCustomSettings(config)) removalDialog.current?.showModal()
              else remove()
            }}
            className='text-neutral z-10 ml-auto shrink-0 cursor-pointer rounded p-2.5 transition-colors hover:bg-white/10 hover:text-white'
          >
            <Cross className='h-3 w-3' />
          </button>
        </div>
      )}
      {!readOnly && (
        <dialog
          ref={removalDialog}
          aria-label='Remove widget'
          className='border-tertiary bg-background text-foreground shadow-modal backdrop:bg-scrim m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border p-5 backdrop:backdrop-blur-sm'
        >
          <h2 className='font-sedan-sc text-3xl'>Remove widget?</h2>
          <p className='my-4 text-lg wrap-anywhere'>Removing “{displayName}” will also remove its custom settings.</p>
          <div className='flex gap-3'>
            <SecondaryButton className={modalActionClassName} onClick={() => removalDialog.current?.close()}>
              Cancel
            </SecondaryButton>
            <PrimaryButton className={modalDangerActionClassName} onClick={remove}>
              Remove
            </PrimaryButton>
          </div>
        </dialog>
      )}
      <div ref={containerRef} className='@container/app relative min-h-0 flex-1 overflow-auto'>
        {isPrivate ? (
          <p className='text-neutral px-lg flex h-full items-center justify-center text-center text-lg'>
            Personal data is hidden on public dashboards.
          </p>
        ) : (
          mounted && (
            <AppContainerWidthContext.Provider value={width}>
              <WidgetErrorBoundary>{children}</WidgetErrorBoundary>
            </AppContainerWidthContext.Provider>
          )
        )}
      </div>
    </section>
  )
}

export default DashboardComponentWrapper
