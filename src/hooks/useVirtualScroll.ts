import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useFilterRouter } from '@/hooks/filters/useFilterRouter'
import { useAppDispatch } from '@/state/hooks'

// Embedded pages scroll inside their widget and must not restore the page's scroll position.
export const EmbeddedScrollContext = createContext<RefObject<HTMLDivElement | null> | null>(null)

export function useVirtualScroll(
  containerRef: RefObject<HTMLDivElement | null>,
  scrollY: number,
  useLocalScrollTop: boolean,
  containerScroll = false
) {
  const dispatch = useAppDispatch()
  const { selectors, actions } = useFilterRouter()
  const storedScrollTop = selectors.filters.scrollTop
  const setScrollTop = actions.setScrollTop
  const scrollParent = useContext(EmbeddedScrollContext)
  const persistScroll = !scrollParent && !useLocalScrollTop && !containerScroll
  const [elementTop, setElementTop] = useState<number | null>(null)
  const hasRestored = useRef(false)
  const relativeScrollTop = containerScroll ? scrollY : Math.max(0, scrollY - (elementTop ?? 0))

  useEffect(() => {
    const element = containerRef.current
    if (containerScroll || !element) return

    const parent = scrollParent?.current
    const measure = () => {
      const top = element.getBoundingClientRect().top
      setElementTop(parent ? top - parent.getBoundingClientRect().top + parent.scrollTop : top + window.scrollY)
    }
    measure()

    const observer = new ResizeObserver(measure)
    observer.observe(element)
    // The profile header can change height without resizing the list itself.
    observer.observe(parent ?? document.body)
    if (parent?.firstElementChild) observer.observe(parent.firstElementChild)

    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [containerRef, containerScroll, scrollParent])

  useLayoutEffect(() => {
    if (!persistScroll || hasRestored.current || elementTop === null) return
    if (!storedScrollTop) {
      hasRestored.current = true
      return
    }

    // The browser applies its own history scroll before the next animation frame.
    const frame = requestAnimationFrame(() => {
      if (!containerRef.current) return

      const top = containerRef.current.getBoundingClientRect().top + window.scrollY
      window.scrollTo({ top: top + storedScrollTop, behavior: 'instant' })
      hasRestored.current = true
    })

    return () => cancelAnimationFrame(frame)
  }, [persistScroll, storedScrollTop, elementTop, containerRef])

  useEffect(() => {
    if (!persistScroll || !setScrollTop || !hasRestored.current) return

    const timeout = setTimeout(() => dispatch(setScrollTop(relativeScrollTop)), 100)
    return () => clearTimeout(timeout)
  }, [persistScroll, setScrollTop, dispatch, relativeScrollTop])

  return { elementTop: elementTop ?? 0, relativeScrollTop, scrollParent }
}

export function useViewportScroll(
  scrollParent: RefObject<HTMLDivElement | null> | null,
  setScrollState: (state: { scrollY: number; viewportHeight: number }) => void,
  enabled = true
) {
  useEffect(() => {
    if (!enabled) return
    const parent = scrollParent?.current
    const target = parent ?? window
    const handleScroll = () => {
      setScrollState({
        scrollY: parent?.scrollTop ?? window.scrollY,
        viewportHeight: parent?.clientHeight ?? window.innerHeight,
      })
    }

    handleScroll()
    target.addEventListener('scroll', handleScroll, { passive: true })
    const observer = parent ? new ResizeObserver(handleScroll) : undefined
    if (parent) observer?.observe(parent)
    else window.addEventListener('resize', handleScroll, { passive: true })

    return () => {
      target.removeEventListener('scroll', handleScroll)
      observer?.disconnect()
      window.removeEventListener('resize', handleScroll)
    }
  }, [enabled, scrollParent, setScrollState])
}
