'use client'

import React, { useCallback, useRef, useState } from 'react'
import { EmbeddedScrollContext } from '@/hooks/useVirtualScroll'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { updateComponentConfig } from '@/state/reducers/dashboard'
import { selectProfileViewConfig } from '@/state/reducers/dashboard/selectors'
import { resolveLookup } from './resolveLookup'
import Profile from '@/app/profile/[user]/components/profile'
import ProfileWidgetProvider from '../../context/ProfileWidgetProvider'

interface ProfileWidgetProps {
  instanceId: string
}

const ProfileWidget: React.FC<ProfileWidgetProps> = ({ instanceId }) => {
  const dispatch = useAppDispatch()
  const config = useAppSelector((state) => selectProfileViewConfig(state, instanceId))
  const localQuery = config?.query ?? ''
  const [invalid, setInvalid] = useState(false)
  const submitted = resolveLookup(config?.submittedUser ?? '', true)
  const setLocalQuery = (query: string) => {
    setInvalid(false)
    dispatch(updateComponentConfig({ id: instanceId, patch: { query } }))
  }
  const containerRef = useRef<HTMLDivElement>(null)

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault()
      const resolved = resolveLookup(localQuery, true)
      setInvalid(!resolved)
      if (!resolved) return
      containerRef.current?.scrollTo({ top: 0 })
      dispatch(updateComponentConfig({ id: instanceId, patch: { query: localQuery, submittedUser: resolved } }))
    },
    [dispatch, instanceId, localQuery]
  )

  const handleClear = useCallback(() => {
    setInvalid(false)
    dispatch(updateComponentConfig({ id: instanceId, patch: { query: '', submittedUser: null } }))
  }, [dispatch, instanceId])

  if (!config) return null

  return (
    <div className='flex h-full flex-col'>
      <form onSubmit={handleSubmit} className='border-tertiary flex items-center border-b'>
        <input
          maxLength={4096}
          type='text'
          aria-invalid={invalid}
          value={localQuery}
          onChange={(e) => setLocalQuery(e.target.value)}
          placeholder='ENS name or 0x address'
          spellCheck={false}
          autoCapitalize='none'
          autoCorrect='off'
          className='h-10 min-w-0 flex-1 px-3 text-lg outline-none'
        />
        {config.submittedUser && (
          <button
            type='button'
            onClick={handleClear}
            className='text-neutral border-tertiary hover:bg-secondary h-10 cursor-pointer border-l px-3 text-sm transition-colors'
          >
            Clear
          </button>
        )}
        <button
          type='submit'
          className='bg-primary text-background hover:bg-primary/90 h-10 shrink-0 cursor-pointer px-4 text-sm font-semibold transition-colors'
        >
          Search
        </button>
      </form>
      {(invalid || (config.submittedUser && !submitted)) && (
        <p role='alert' className='px-3 py-1 text-sm text-red-400'>
          Enter a valid ENS name or address.
        </p>
      )}

      <div
        ref={containerRef}
        className='[container-type:size] relative flex-1 overflow-x-hidden overflow-y-auto [&_.full-width-profile-container]:max-w-full! [&_.full-width-profile-container]:min-w-0!'
      >
        {submitted ? (
          <EmbeddedScrollContext.Provider value={containerRef}>
            <ProfileWidgetProvider key={submitted}>
              <Profile user={submitted} />
            </ProfileWidgetProvider>
          </EmbeddedScrollContext.Provider>
        ) : (
          <div className='text-neutral flex h-full items-center justify-center px-4 text-center text-sm'>
            Enter a name or address above to view a profile.
          </div>
        )}
      </div>
    </div>
  )
}

export default ProfileWidget
