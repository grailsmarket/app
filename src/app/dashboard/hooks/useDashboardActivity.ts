import { useEffect, useState } from 'react'
import type { ActivityInstanceConfig } from '@/state/reducers/dashboard/types'
import type { ActivityType } from '@/types/profile'
import { useDashboardActivityContext } from '../context/DashboardActivityProvider'

const MAX_LIVE_EVENTS = 100

export const useDashboardActivity = (config?: ActivityInstanceConfig) => {
  const { eventTypes, category } = config ?? {}
  const { subscribe, isConnected } = useDashboardActivityContext()
  const [events, setEvents] = useState<ActivityType[]>([])

  useEffect(() => {
    setEvents([])
    if (!eventTypes) return
    return subscribe((event) => {
      if (eventTypes.length && !eventTypes.includes(event.event_type)) return
      if (category && !event.clubs?.includes(category)) return
      setEvents((prev) => [event, ...prev.filter((row) => row.id !== event.id)].slice(0, MAX_LIVE_EVENTS))
    })
  }, [category, eventTypes, subscribe])

  return { events, isConnected }
}
