import { useState } from 'react'
import type { Park, ParkInput } from '../types/park.ts'

export type ParkFormErrors = { form?: string; fields?: Record<string, string> }

type ParkFormProps = {
  initialPark?: Park
  onSubmit: (input: ParkInput) => Promise<ParkFormErrors | null>
  onCancel: () => void
}

function ParkForm(_props: ParkFormProps) {
  const [name, setName] = useState('')

  return (
    <form noValidate>
      <h2>Add park</h2>
      <div>
        <label htmlFor="park-name">Name</label>
        <input id="park-name" type="text" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
    </form>
  )
}

export default ParkForm
