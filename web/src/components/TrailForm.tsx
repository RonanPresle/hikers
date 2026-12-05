import { useState, type FormEvent } from 'react'
import type { Park } from '../types/park.ts'
import type { Trail, TrailInput } from '../types/trail.ts'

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
  const [elevationGainM, setElevationGainM] = useState(
    initialTrail?.elevationGainM != null ? String(initialTrail.elevationGainM) : '',
  )
  const [errors, setErrors] = useState<TrailFormErrors>({})
  const sortedParks = [...parks].sort((a, b) => a.name.localeCompare(b.name, 'fr-CA'))

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmedName = name.trim()
    const fields: Record<string, string> = {}
    if (!trimmedName) fields.name = 'Name is required.'
    if (!parkId) fields.parkId = 'Park is required.'
    if (Object.keys(fields).length > 0) {
      setErrors({ fields })
      return
    }
    setErrors({})
    await onSubmit({
      name: trimmedName,
      parkId,
      lengthKm: Number(lengthKm),
      elevationGainM: elevationGainM.trim() === '' ? null : Number(elevationGainM),
    })
  }

  return (
    <form noValidate onSubmit={(e) => { void handleSubmit(e) }}>
      <h2>{initialTrail ? 'Edit trail' : 'Add trail'}</h2>
      <div>
        <label htmlFor="trail-name">Name</label>
        <input id="trail-name" type="text" value={name} onChange={(e) => setName(e.target.value)} />
        {errors.fields?.name && <p>{errors.fields.name}</p>}
      </div>
      <div>
        <label htmlFor="trail-park">Park</label>
        <select id="trail-park" value={parkId} onChange={(e) => setParkId(e.target.value)}>
          <option value="">Select a park</option>
          {sortedParks.map((park) => (
            <option key={park.id} value={park.id}>{park.name}</option>
          ))}
        </select>
        {errors.fields?.parkId && <p>{errors.fields.parkId}</p>}
      </div>
      <div>
        <label htmlFor="trail-length">Length (km)</label>
        <input id="trail-length" type="number" step="any" value={lengthKm} onChange={(e) => setLengthKm(e.target.value)} />
      </div>
      <div>
        <label htmlFor="trail-elevation">Elevation gain (m)</label>
        <input id="trail-elevation" type="number" step="any" value={elevationGainM} onChange={(e) => setElevationGainM(e.target.value)} />
      </div>
      <div>
        <button type="submit">Save</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

export default TrailForm
