import type { Hiker } from '../types/hiker.ts'
import Dialog from './Dialog.tsx'

type UnlinkConfirmationProps = { hiker: Hiker; unlinking: boolean; onCancel: () => void; onConfirm: () => void }

// What stays after unlinking, said to the person whose Hiker it is, or about someone else's profile.
const note = ({ name, mine }: Hiker) => mine
  ? `Tu ne seras plus associé à ${name}. Ses sorties et ses notes restent sur sa fiche.`
  : `Le profil ne sera plus associé à ${name}. Les sorties et les notes restent sur la fiche du randonneur.`

/** The design's « Délier <Nom> ? » confirmation. */
function UnlinkConfirmation({ hiker, unlinking, onCancel, onConfirm }: UnlinkConfirmationProps) {
  return (
    <Dialog title={`Délier ${hiker.name} ?`} onClose={onCancel}>
      <p className="dialog-body">{note(hiker)}</p>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" disabled={unlinking} onClick={onCancel}>Annuler</button>
        <button type="button" className="btn btn-primary" disabled={unlinking} onClick={onConfirm}>Délier</button>
      </div>
    </Dialog>
  )
}

export default UnlinkConfirmation
