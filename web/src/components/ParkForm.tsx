import { useState, type FormEvent } from 'react'
import type { Park, ParkInput } from '../types/park.ts'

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
    <form noValidate onSubmit={(e) => { void handleSubmit(e) }}>
      <h2>{initialPark ? 'Edit park' : 'Add park'}</h2>
      {errors.form && <p role="alert">{errors.form}</p>}
      <div>
        <label htmlFor="park-name">Name</label>
        <input id="park-name" type="text" value={name} onChange={(e) => setName(e.target.value)} />
        {errors.fields?.name && <p>{errors.fields.name}</p>}
      </div>
      <div>
        <button type="submit" disabled={submitting}>Save</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

export default ParkForm
