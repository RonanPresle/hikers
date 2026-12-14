import { useState, type FormEvent } from 'react'
import Dialog from './Dialog.tsx'
import type { FormErrors } from './formErrors.ts'

type NameFormProps = {
  title: string
  /** The name input's id, unique on the page. */
  fieldId: string
  initialName: string
  onSubmit: (input: { name: string }) => Promise<FormErrors | null>
  onCancel: () => void
}

/** The design's dialog for an entity that is only a name, such as a Park or a Hiker. */
function NameForm({ title, fieldId, initialName, onSubmit, onCancel }: NameFormProps) {
  const [name, setName] = useState(initialName)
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
    <Dialog title={title} onClose={onCancel}>
      <form noValidate className="app-dialog-form" onSubmit={(e) => { void handleSubmit(e) }}>
        {errors.form && <p role="alert" className="app-form-alert">{errors.form}</p>}
        <div className="field">
          <label htmlFor={fieldId}>Nom</label>
          <input id={fieldId} className="input" type="text" value={name} onChange={(e) => setName(e.target.value)} />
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

export default NameForm
