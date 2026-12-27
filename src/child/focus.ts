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
    const bar = controls.current
    const main = bar?.closest('main')
    if (!bar || !main) return
    const position = () => {
      bar.style.setProperty('--viewport-top', Math.max(0, viewport?.offsetTop ?? 0) + 'px')
    }
    // Browsers can leave a partially visible field under the sticky bar when
    // tabbing backwards. Measure after native focus scrolling and wrapping.
    let frame = 0
    const reveal = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const field = document.activeElement
        if (!field?.matches(':focus-visible') || !main.contains(field) || bar.contains(field)) return
        const bounds = bar.getBoundingClientRect()
        if (!bounds.height) return
        const top = bounds.bottom + 10
        const bottom = (viewport ? viewport.offsetTop + viewport.height : window.innerHeight) - 10
        const box = field.getBoundingClientRect()
        if (box.top < top || box.bottom > bottom) {
          const delta = box.top < top || box.height > bottom - top ? box.top - top : box.bottom - bottom
          const target = window.scrollY + delta
          window.scrollBy(0, delta)
          // At the document edge a zoomed browser can still pan its visual
          // viewport, even when the layout viewport cannot scroll any more.
          if (viewport && viewport.height < window.innerHeight && Math.abs(window.scrollY - target) > 1)
            field.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        }
      })
    }
    const resize = () => {
      position()
      reveal()
    }
    // A keyboard can pan the viewport after its last resize. Check the field
    // when typing resumes, leaving the player free to scroll between edits.
    const onInput = () => {
      if (viewport && viewport.height < window.innerHeight) reveal()
    }
    position()
    main.addEventListener('focusin', reveal)
    main.addEventListener('input', onInput)
    viewport?.addEventListener('scroll', position)
    viewport?.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(frame)
      main.removeEventListener('focusin', reveal)
      main.removeEventListener('input', onInput)
      viewport?.removeEventListener('scroll', position)
      viewport?.removeEventListener('resize', resize)
    }
  }, [])
  return controls
}
