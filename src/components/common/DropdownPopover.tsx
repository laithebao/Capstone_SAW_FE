import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'

// Render outside cards/animated panels so overflow and stacking contexts cannot hide options.
export default function DropdownPopover({ anchor, panel, open, onClose, children }: {
  anchor: RefObject<HTMLInputElement | null>; panel: RefObject<HTMLDivElement | null>
  open: boolean; onClose: () => void; children: ReactNode
}) {
  const close = useRef(onClose); close.current = onClose
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0, maxHeight: 320 })
  useLayoutEffect(() => {
    if (!open || !anchor.current) return
    const update = () => {
      const rect = anchor.current?.getBoundingClientRect()
      if (!rect) return
      const height = window.innerHeight, width = window.innerWidth
      if (rect.bottom < 0 || rect.top > height) { close.current(); return }
      const above = rect.top - 8, below = height - rect.bottom - 8
      const flip = below < 240 && above > below
      const maxHeight = Math.max(0, Math.min(320, flip ? above : below))
      const menuWidth = Math.min(rect.width, width - 16)
      setPosition({ top: flip ? rect.top - 4 : rect.bottom + 4, left: Math.max(8, Math.min(rect.left, width - menuWidth - 8)), width: menuWidth, maxHeight })
      if (panel.current) panel.current.style.transform = flip ? 'translateY(-100%)' : 'none'
    }
    const outside = (event: PointerEvent) => {
      const target = event.target as Node
      if (!anchor.current?.contains(target) && !panel.current?.contains(target)) close.current()
    }
    update()
    const observer = new ResizeObserver(update); observer.observe(anchor.current)
    window.addEventListener('resize', update); window.addEventListener('scroll', update, true)
    document.addEventListener('pointerdown', outside, true)
    return () => { observer.disconnect(); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); document.removeEventListener('pointerdown', outside, true) }
  }, [open, anchor, panel])
  if (!open) return null
  const host = anchor.current?.closest('dialog[open]') ?? document.body
  return createPortal(<div ref={panel} data-dropdown-popover style={{ position: 'fixed', ...position, zIndex: 2147483000, backgroundColor: '#ffffff', opacity: 1, overflowY: 'auto' }}
    className="rounded-xl border border-slate-200 shadow-xl" onMouseDown={e => { if ((e.target as HTMLElement).closest('button,[role=option]')) e.preventDefault() }}>
    {children}
  </div>, host)
}
