import type { Trail } from '../types/trail.ts'

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'fr-CA')

/** The Parks that have Trails, the only ones worth filtering on. */
const parksWithTrails = (trails: readonly Trail[]) =>
  Array.from(new Map(trails.map((trail) => [trail.parkId, trail.parkName])), ([id, name]) => ({ id, name })).sort(byName)

type ParkFilterProps = {
  trails: readonly Trail[]
  value: string
  onChange: (parkId: string) => void
}

/** Chooses the Park whose Trails to list. A Park that has lost its Trails reads as "All parks", as `TrailList` does. */
export function ParkFilter({ trails, value, onChange }: ParkFilterProps) {
  const parks = parksWithTrails(trails)
  const activeParkId = parks.some((park) => park.id === value) ? value : ''

  return (
    <div className="app-filter">
      <label htmlFor="park-filter">Park</label>
      <select id="park-filter" className="input app-filter-select" value={activeParkId} onChange={(e) => onChange(e.target.value)}>
        <option value="">All parks</option>
        {parks.map((park) => <option key={park.id} value={park.id}>{park.name}</option>)}
      </select>
    </div>
  )
}

type TrailListProps = {
  trails: readonly Trail[]
  /** The Park chosen in `ParkFilter`, or '' for all. */
  parkId: string
  onEdit?: (trail: Trail) => void
  onDelete?: (trail: Trail) => void
}

function TrailList({ trails, parkId, onEdit, onDelete }: TrailListProps) {
  const showActions = Boolean(onEdit || onDelete)
  const parkTrails = trails.filter((trail) => trail.parkId === parkId)
  const visibleTrails = [...(parkTrails.length > 0 ? parkTrails : trails)].sort(byName)

  return (
    <table className="table app-table-trails">
      <caption className="visually-hidden">Trails</caption>
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Park</th>
          <th scope="col">Length</th>
          <th scope="col">Elevation gain</th>
          {showActions && <th scope="col" className="app-cell-actions">Actions</th>}
        </tr>
      </thead>
      <tbody>
        {visibleTrails.map((trail) => (
          <tr key={trail.id}>
            <td className="app-cell-name">{trail.name}</td>
            <td>{trail.parkName}</td>
            <td>{`${trail.lengthKm} km`}</td>
            <td>{trail.elevationGainM === null ? '' : `${trail.elevationGainM} m`}</td>
            {showActions && (
              <td className="app-cell-actions">
                {onEdit && <button type="button" className="btn btn-ghost app-row-action" onClick={() => onEdit(trail)}>Edit</button>}
                {onDelete && <button type="button" className="btn btn-ghost app-row-action app-row-action-muted" onClick={() => onDelete(trail)}>Delete</button>}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default TrailList
