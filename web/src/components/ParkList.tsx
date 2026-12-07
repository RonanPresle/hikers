import type { Park } from '../types/park.ts'
import type { Trail } from '../types/trail.ts'

type ParkListProps = {
  parks: readonly Park[]
  /** Every Trail of the Catalogue, to count each Park's. */
  trails: readonly Trail[]
  onEdit?: (park: Park) => void
  onDelete?: (park: Park) => void
}

function ParkList({ parks, trails, onEdit, onDelete }: ParkListProps) {
  const showActions = Boolean(onEdit || onDelete)
  const sortedParks = [...parks].sort((a, b) => a.name.localeCompare(b.name, 'fr-CA'))
  const trailCounts = new Map<string, number>()
  for (const trail of trails) trailCounts.set(trail.parkId, (trailCounts.get(trail.parkId) ?? 0) + 1)

  return (
    <table className="table app-table-parks">
      <caption className="visually-hidden">Parks</caption>
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Trails</th>
          {showActions && <th scope="col" className="app-cell-actions">Actions</th>}
        </tr>
      </thead>
      <tbody>
        {sortedParks.map((park) => (
          <tr key={park.id}>
            <td className="app-cell-name">{park.name}</td>
            <td>{trailCounts.get(park.id) ?? 0}</td>
            {showActions && (
              <td className="app-cell-actions">
                {onEdit && <button type="button" className="btn btn-ghost app-row-action" onClick={() => onEdit(park)}>Edit</button>}
                {onDelete && <button type="button" className="btn btn-ghost app-row-action app-row-action-muted" onClick={() => onDelete(park)}>Delete</button>}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default ParkList
