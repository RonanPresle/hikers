import { useEffect, useEffectEvent, useId, useRef, type ReactNode } from 'react'

const FIELDS = 'input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
const FOCUSABLE = `a[href], button:not([disabled]), ${FIELDS}, [tabindex]:not([tabindex="-1"])`

type DialogProps = {
  title: string
  /** Called on Escape. Clicking the backdrop does nothing, so a half-filled form isn't lost. */
  onClose: () => void
  children: ReactNode
}

/**
 * A modal over the page: focus moves to its first field (or first button), Tab stays inside,
 * and focus goes back to whatever opened it once it closes.
 */
function Dialog({ title, onClose, children }: DialogProps) {
  const titleId = useId()
  const ref = useRef<HTMLDivElement>(null)
  const close = useEffectEvent(onClose)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    ;(dialog.querySelector<HTMLElement>(FIELDS) ?? dialog.querySelector<HTMLElement>('button'))?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close(); return }
      if (event.key !== 'Tab') return
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE))
      const first = focusable.at(0)
      const last = focusable.at(-1)
      const inside = dialog.contains(document.activeElement)
      const wrapTo = event.shiftKey
        ? (!inside || document.activeElement === first ? last : null)
        : (!inside || document.activeElement === last ? first : null)
      if (wrapTo) { event.preventDefault(); wrapTo.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      opener?.focus()
    }
  }, [])

  return (
    <div className="dialog-backdrop app-dialog-backdrop">
      <div ref={ref} className="dialog app-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId} className="dialog-title">{title}</h2>
        {children}
      </div>
    </div>
  )
}

export default Dialog
