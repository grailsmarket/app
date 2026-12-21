'use client'

import { useEffect, useRef, useState } from 'react'
import User from '@/components/ui/user'
import { useIsTouchDevice } from '@/hooks/useDevice'
import styles from './dashboardOwner.module.css'

export default function DashboardOwner({ address }: { address: `0x${string}` }) {
  const owner = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState(false)
  const touch = useIsTouchDevice()

  // EIK 0.2.78 flips vertically against the document, but doesn't shift
  // horizontally. Measure only the active owner and let CSS fit the real card.
  useEffect(() => {
    const element = owner.current
    if (!hovered || !element || touch) return
    const measure = () => {
      const { left, top, bottom } = element.getBoundingClientRect()
      const below = window.innerHeight - bottom
      element.style.setProperty('--room-right', `${document.documentElement.clientWidth - left}px`)
      element.style.setProperty('--room-vertical', `${Math.max(top, below)}px`)
      element.dataset.side = top > below ? 'above' : 'below'
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [hovered, touch])

  return (
    <div
      ref={owner}
      className={`${styles.owner} relative flex max-w-full min-w-0`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <User
        address={address}
        alignTooltip='left'
        disableTooltip={touch}
        wrapperClassName='min-w-0 max-w-full'
        className='max-w-full min-w-0'
      />
    </div>
  )
}
