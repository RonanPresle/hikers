import { useState, type FormEvent } from 'react'
import type { Park } from '../types/park.ts'
import type { Trail, TrailInput } from '../types/trail.ts'
import Dialog from './Dialog.tsx'

export type TrailFormErrors = { form?: string; fields?: Record<string, string> }

type TrailFormProps = {
  parks: readonly Park[]
  initialTrail?: Trail
  onSubmit: (input: TrailInput) => Promise<TrailFormErrors | null>
  onCancel: () => void
}

function TrailForm({ parks, initialTrail, onSubmit, onCancel }: TrailFormProps) {
  const [name, setName] = useState(initialTrail?.name ?? '')
  const [parkId, setParkId] = useState(initialTrail?.parkId ?? '')
  const [lengthKm, setLengthKm] = useState(initialTrail ? String(initialTrail.lengthKm) : '')
  const [elevationGainM, setElevationGainM] = useState(initialTrail?.elevationGainM != null ? String(initialTrail.elevationGainM) : '')
  const [errors, setErrors] = useState<TrailFormErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const sortedParks = [...parks].sort((a, b) => a.name.localeCompare(b.name, 'fr-CA'))

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmedName = name.trim()
    const parsedLength = Number(lengthKm)
    const parsedElevation = elevationGainM.trim() === '' ? null : Number(elevationGainM)
    const fields: Record<string, string> = {}
    if (!trimmedName) fields.name = 'Name is required.'
    if (!parkId) fields.parkId = 'Park is required.'
    if (lengthKm.trim() === '' || !Number.isFinite(parsedLength) || parsedLength <= 0) fields.lengthKm = 'Length must be greater than 0.'
    if (parsedElevation !== null && (!Number.isFinite(parsedElevation) || parsedElevation < 0)) fields.elevationGainM = 'Elevation gain must be 0 or greater.'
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
    <Dialog title={initialTrail ? 'Edit trail' : 'Add trail'} onClose={onCancel}>
      <form noValidate className="app-dialog-form" onSubmit={(e) => { void handleSubmit(e) }}>
        {errors.form && <p role="alert" className="app-form-alert">{errors.form}</p>}
        <div className="field">
          <label htmlFor="trail-name">Name</label>
          <input id="trail-name" className="input" type="text" value={name} onChange={(e) => setName(e.target.value)} />
          {fieldError('name')}
        </div>
        <div className="field">
          <label htmlFor="trail-park">Park</label>
          <select id="trail-park" className="input" value={parkId} onChange={(e) => setParkId(e.target.value)}>
            <option value="">Select a park</option>
            {sortedParks.map((park) => <option key={park.id} value={park.id}>{park.name}</option>)}
          </select>
          {fieldError('parkId')}
        </div>
        <div className="app-field-row">
          <div className="field">
            <label htmlFor="trail-length">Length (km)</label>
            <input id="trail-length" className="input" type="number" step="any" value={lengthKm} onChange={(e) => setLengthKm(e.target.value)} />
            {fieldError('lengthKm')}
          </div>
          <div className="field">
            <label htmlFor="trail-elevation">Elevation gain (m)</label>
            <input id="trail-elevation" className="input" type="number" step="any" value={elevationGainM} onChange={(e) => setElevationGainM(e.target.value)} />
            {fieldError('elevationGainM')}
          </div>
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>Save</button>
        </div>
      </form>
    </Dialog>
  )
}

export default TrailForm
