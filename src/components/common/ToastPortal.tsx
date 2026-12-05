import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'
import './toast-viewport.css'

export default function ToastPortal({ children }: { children: ReactNode }) {
  return createPortal(children, document.getElementById('saw-toast-root')!)
}
