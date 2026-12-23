'use client'

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { API_ORIGIN } from '@/constants/api'
import type { ActivityType } from '@/types/profile'

type Listener = (event: ActivityType) => void
interface DashboardActivityContextValue {
  subscribe: (listener: Listener) => () => void
  isConnected: boolean
}

const DashboardActivityContext = createContext<DashboardActivityContextValue | null>(null)

export const useDashboardActivityContext = () => {
  const ctx = useContext(DashboardActivityContext)
  if (!ctx) throw new Error('useDashboardActivityContext must be used within DashboardActivityProvider')
  return ctx
}

export const DashboardActivityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const listeners = useRef(new Set<Listener>())
  const [active, setActive] = useState(false)
  const [isConnected, setIsConnected] = useState(false)

  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener)
    setActive(true)
    return () => {
      listeners.current.delete(listener)
      if (!listeners.current.size) setActive(false)
    }
  }, [])

  // One socket for all activity widgets, kept alive while filters change.
  useEffect(() => {
    if (!active) return
    const url = new URL('/ws/activity', API_ORIGIN || window.location.origin)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    let socket: WebSocket
    let retry: ReturnType<typeof setTimeout>
    const connect = () => {
      socket = new WebSocket(url)
      socket.onopen = () => {
        setIsConnected(true)
        socket.send(JSON.stringify({ type: 'subscribe_all' }))
        socket.send(
          JSON.stringify({ type: 'set_event_filter', filter_type: 'exclude', event_types: ['sent', 'received'] })
        )
      }
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data)
          if (message.type !== 'activity_event' || !message.data?.name) return
          listeners.current.forEach((listener) => listener(message.data))
        } catch {
          // Ignore malformed socket messages.
        }
      }
      socket.onclose = () => {
        setIsConnected(false)
        retry = setTimeout(connect, 5000)
      }
    }
    connect()
    return () => {
      clearTimeout(retry)
      socket.onclose = socket.onmessage = socket.onopen = null
      socket.close()
      setIsConnected(false)
    }
  }, [active])

  return (
    <DashboardActivityContext.Provider value={{ subscribe, isConnected }}>{children}</DashboardActivityContext.Provider>
  )
}
