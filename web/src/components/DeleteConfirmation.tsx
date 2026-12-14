import Dialog from './Dialog.tsx'

type DeleteConfirmationProps = { name: string; deleting: boolean; onCancel: () => void; onConfirm: () => void }

/** The design's « Supprimer « <Nom> » ? » confirmation, for whatever is being removed. */
function DeleteConfirmation({ name, deleting, onCancel, onConfirm }: DeleteConfirmationProps) {
  return (
    <Dialog title={`Supprimer « ${name} » ?`} onClose={onCancel}>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" disabled={deleting} onClick={onCancel}>Annuler</button>
        <button type="button" className="btn btn-primary" disabled={deleting} onClick={onConfirm}>Supprimer</button>
      </div>
    </Dialog>
  )
}

export default DeleteConfirmation
