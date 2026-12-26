import { useLayoutEffect, useRef } from 'react'

// The new cards appear before the pager in tab order. Focus the first one
// after an explicit page change, leaving filters and initial focus alone.
export function useChoicePage(start: number, size: number, setStart: (start: number) => void) {
  const first = useRef<HTMLButtonElement>(null)
  const requested = useRef(false)
  useLayoutEffect(() => {
    if (!requested.current) return
    requested.current = false
    first.current?.focus()
  }, [start])
  function next() {
    requested.current = true
    setStart(start + 3 >= size ? 0 : start + 3)
  }
  return { first, next }
}

// Some mobile browsers pan the visible viewport inside the layout viewport
// while the keyboard is up. Keep the sticky exit bar inside the visible area.
export function useRoundControls() {
  const controls = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const position = () => {
      controls.current?.style.setProperty('--viewport-top', Math.max(0, viewport.offsetTop) + 'px')
    }
    position()
    viewport.addEventListener('scroll', position)
    viewport.addEventListener('resize', position)
    return () => {
      viewport.removeEventListener('scroll', position)
      viewport.removeEventListener('resize', position)
    }
  }, [])
  return controls
}
