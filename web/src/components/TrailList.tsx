import { LOCALE } from '../locale.ts'
import type { Trail } from '../types/trail.ts'

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, LOCALE)
/** Rounds as the design does: lengths to one decimal, elevations to the metre. */
const formatNumber = (value: number, maximumFractionDigits: number) => value.toLocaleString(LOCALE, { maximumFractionDigits })

/** The Parks that have Trails, the only ones worth filtering on. */
const parksWithTrails = (trails: readonly Trail[]) =>
  Array.from(new Map(trails.map((trail) => [trail.parkId, trail.parkName])), ([id, name]) => ({ id, name })).sort(byName)

type ParkFilterProps = {
  trails: readonly Trail[]
  value: string
  onChange: (parkId: string) => void
}

/** Chooses the Park whose Trails to list. A Park that has lost its Trails reads as « Tous les parcs », as `TrailList` does. */
export function ParkFilter({ trails, value, onChange }: ParkFilterProps) {
  const parks = parksWithTrails(trails)
  const activeParkId = parks.some((park) => park.id === value) ? value : ''

  return (
    <div className="app-filter">
      <label htmlFor="park-filter">Parc</label>
      <select id="park-filter" className="input app-filter-select" value={activeParkId} onChange={(e) => onChange(e.target.value)}>
        <option value="">Tous les parcs</option>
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
      <caption className="visually-hidden">Sentiers</caption>
      <thead>
        <tr>
          <th scope="col">Nom</th>
          <th scope="col">Parc</th>
          <th scope="col">Longueur</th>
          <th scope="col">Dénivelé</th>
          {showActions && <th scope="col" className="app-cell-actions">Actions</th>}
        </tr>
      </thead>
      <tbody>
        {visibleTrails.map((trail) => (
          <tr key={trail.id}>
            <td className="app-cell-name">{trail.name}</td>
            <td>{trail.parkName}</td>
            <td>{`${formatNumber(trail.lengthKm, 1)} km`}</td>
            <td>{trail.elevationGainM === null ? '' : `${formatNumber(trail.elevationGainM, 0)} m`}</td>
            {showActions && (
              <td className="app-cell-actions">
                {onEdit && <button type="button" className="btn btn-ghost app-row-action" onClick={() => onEdit(trail)}>Modifier</button>}
                {onDelete && <button type="button" className="btn btn-ghost app-row-action app-row-action-muted" onClick={() => onDelete(trail)}>Supprimer</button>}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default TrailList
