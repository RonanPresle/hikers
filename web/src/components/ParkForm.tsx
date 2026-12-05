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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    await onSubmit({ name: name.trim() })
  }

  return (
    <form noValidate onSubmit={(e) => { void handleSubmit(e) }}>
      <h2>{initialPark ? 'Edit park' : 'Add park'}</h2>
      <div>
        <label htmlFor="park-name">Name</label>
        <input id="park-name" type="text" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <button type="submit">Save</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

export default ParkForm
