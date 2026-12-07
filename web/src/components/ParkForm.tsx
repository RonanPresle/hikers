import { useState, type FormEvent } from 'react'
import type { Park, ParkInput } from '../types/park.ts'
import Dialog from './Dialog.tsx'

export type ParkFormErrors = { form?: string; fields?: Record<string, string> }

type ParkFormProps = {
  initialPark?: Park
  onSubmit: (input: ParkInput) => Promise<ParkFormErrors | null>
  onCancel: () => void
}

function ParkForm({ initialPark, onSubmit, onCancel }: ParkFormProps) {
  const [name, setName] = useState(initialPark?.name ?? '')
  const [errors, setErrors] = useState<ParkFormErrors>({})
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) { setErrors({ fields: { name: 'Name is required.' } }); return }
    setErrors({})
    setSubmitting(true)
    try {
      const result = await onSubmit({ name: trimmedName })
      if (result) setErrors(result)
    } finally { setSubmitting(false) }
  }

  return (
    <Dialog title={initialPark ? 'Edit park' : 'Add park'} onClose={onCancel}>
      <form noValidate className="app-dialog-form" onSubmit={(e) => { void handleSubmit(e) }}>
        {errors.form && <p role="alert" className="app-form-alert">{errors.form}</p>}
        <div className="field">
          <label htmlFor="park-name">Name</label>
          <input id="park-name" className="input" type="text" value={name} onChange={(e) => setName(e.target.value)} />
          {errors.fields?.name && <p className="app-field-error">{errors.fields.name}</p>}
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>Save</button>
        </div>
      </form>
    </Dialog>
  )
}

export default ParkForm
