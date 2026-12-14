import type { ReactNode } from 'react'
import Dialog from './Dialog.tsx'

type ConfirmDialogProps = {
  title: string
  /** The confirming button's label, such as « Supprimer » or « Délier ». */
  action: string
  /** While the action runs, both buttons are disabled. */
  busy: boolean
  onCancel: () => void
  onConfirm: () => void
  /** What the action leaves behind, when the title alone doesn't say it. */
  children?: ReactNode
}

/** The design's confirmation: a question, an optional note, then « Annuler » and the action. */
function ConfirmDialog({ title, action, busy, onCancel, onConfirm, children }: ConfirmDialogProps) {
  return (
    <Dialog title={title} onClose={onCancel}>
      {children && <p className="dialog-body">{children}</p>}
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={onCancel}>Annuler</button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={onConfirm}>{action}</button>
      </div>
    </Dialog>
  )
}

export default ConfirmDialog
