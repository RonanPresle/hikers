import { useState, type FormEvent } from 'react'
import type { Park, ParkInput } from '../types/park.ts'
import Dialog from './Dialog.tsx'
import type { FormErrors } from './formErrors.ts'

type ParkFormProps = {
  initialPark?: Park
  onSubmit: (input: ParkInput) => Promise<FormErrors | null>
  onCancel: () => void
}

function ParkForm({ initialPark, onSubmit, onCancel }: ParkFormProps) {
  const [name, setName] = useState(initialPark?.name ?? '')
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) { setErrors({ fields: { name: 'Le nom est obligatoire.' } }); return }
    setErrors({})
    setSubmitting(true)
    try {
      const result = await onSubmit({ name: trimmedName })
      if (result) setErrors(result)
    } finally { setSubmitting(false) }
  }

  return (
    <Dialog title={initialPark ? 'Modifier le parc' : 'Ajouter un parc'} onClose={onCancel}>
      <form noValidate className="app-dialog-form" onSubmit={(e) => { void handleSubmit(e) }}>
        {errors.form && <p role="alert" className="app-form-alert">{errors.form}</p>}
        <div className="field">
          <label htmlFor="park-name">Nom</label>
          <input id="park-name" className="input" type="text" value={name} onChange={(e) => setName(e.target.value)} />
          {errors.fields?.name && <p className="app-field-error">{errors.fields.name}</p>}
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>Annuler</button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>Enregistrer</button>
        </div>
      </form>
    </Dialog>
  )
}

export default ParkForm
