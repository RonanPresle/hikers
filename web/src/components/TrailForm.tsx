import type { Park } from '../types/park.ts'
import type { Trail, TrailInput } from '../types/trail.ts'

export type TrailFormErrors = { form?: string; fields?: Record<string, string> }

type TrailFormProps = {
  parks: readonly Park[]
  initialTrail?: Trail
  onSubmit: (input: TrailInput) => Promise<TrailFormErrors | null>
  onCancel: () => void
}

function TrailForm(_props: TrailFormProps) {
  return (
    <form noValidate>
      <h2>Add trail</h2>
      <div>
        <label htmlFor="trail-name">Name</label>
        <input id="trail-name" type="text" />
      </div>
      <div>
        <label htmlFor="trail-park">Park</label>
        <select id="trail-park" />
      </div>
      <div>
        <label htmlFor="trail-length">Length (km)</label>
        <input id="trail-length" type="number" step="any" />
      </div>
      <div>
        <label htmlFor="trail-elevation">Elevation gain (m)</label>
        <input id="trail-elevation" type="number" step="any" />
      </div>
    </form>
  )
}

export default TrailForm
