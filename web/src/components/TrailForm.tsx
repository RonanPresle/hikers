import { useState, type FormEvent } from 'react'
import { LOCALE } from '../locale.ts'
import type { Park } from '../types/park.ts'
import type { Trail, TrailInput } from '../types/trail.ts'
import Dialog from './Dialog.tsx'
import type { FormErrors } from './formErrors.ts'

type TrailFormProps = {
  parks: readonly Park[]
  initialTrail?: Trail
  onSubmit: (input: TrailInput) => Promise<FormErrors | null>
  onCancel: () => void
}

function TrailForm({ parks, initialTrail, onSubmit, onCancel }: TrailFormProps) {
  const [name, setName] = useState(initialTrail?.name ?? '')
  const [parkId, setParkId] = useState(initialTrail?.parkId ?? '')
  const [lengthKm, setLengthKm] = useState(initialTrail ? String(initialTrail.lengthKm) : '')
  const [elevationGainM, setElevationGainM] = useState(initialTrail?.elevationGainM != null ? String(initialTrail.elevationGainM) : '')
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const sortedParks = [...parks].sort((a, b) => a.name.localeCompare(b.name, LOCALE))

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmedName = name.trim()
    const parsedLength = Number(lengthKm)
    const parsedElevation = elevationGainM.trim() === '' ? null : Number(elevationGainM)
    const fields: Record<string, string> = {}
    if (!trimmedName) fields.name = 'Le nom est obligatoire.'
    if (!parkId) fields.parkId = 'Le parc est obligatoire.'
    if (lengthKm.trim() === '' || !Number.isFinite(parsedLength) || parsedLength <= 0) fields.lengthKm = 'La longueur doit être supérieure à 0.'
    if (parsedElevation !== null && (!Number.isFinite(parsedElevation) || parsedElevation < 0)) fields.elevationGainM = 'Le dénivelé doit être de 0 ou plus.'
    if (Object.keys(fields).length > 0) { setErrors({ fields }); return }
    setErrors({})
    setSubmitting(true)
    try {
      const result = await onSubmit({ name: trimmedName, parkId, lengthKm: parsedLength, elevationGainM: parsedElevation })
      if (result) setErrors(result)
    } finally { setSubmitting(false) }
  }

  const fieldError = (field: string) => errors.fields?.[field] && <p className="app-field-error">{errors.fields[field]}</p>

  return (
    <Dialog title={initialTrail ? 'Modifier le sentier' : 'Ajouter un sentier'} onClose={onCancel}>
      <form noValidate className="app-dialog-form" onSubmit={(e) => { void handleSubmit(e) }}>
        {errors.form && <p role="alert" className="app-form-alert">{errors.form}</p>}
        <div className="field">
          <label htmlFor="trail-name">Nom</label>
          <input id="trail-name" className="input" type="text" value={name} onChange={(e) => setName(e.target.value)} />
          {fieldError('name')}
        </div>
        <div className="field">
          <label htmlFor="trail-park">Parc</label>
          <select id="trail-park" className="input" value={parkId} onChange={(e) => setParkId(e.target.value)}>
            <option value="">Choisir un parc</option>
            {sortedParks.map((park) => <option key={park.id} value={park.id}>{park.name}</option>)}
          </select>
          {fieldError('parkId')}
        </div>
        <div className="app-field-row">
          <div className="field">
            <label htmlFor="trail-length">Longueur (km)</label>
            <input id="trail-length" className="input" type="number" step="any" value={lengthKm} onChange={(e) => setLengthKm(e.target.value)} />
            {fieldError('lengthKm')}
          </div>
          <div className="field">
            <label htmlFor="trail-elevation">Dénivelé positif (m)</label>
            <input id="trail-elevation" className="input" type="number" step="any" value={elevationGainM} onChange={(e) => setElevationGainM(e.target.value)} />
            {fieldError('elevationGainM')}
          </div>
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>Annuler</button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>Enregistrer</button>
        </div>
      </form>
    </Dialog>
  )
}

export default TrailForm
