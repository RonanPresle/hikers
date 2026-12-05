import { useState } from 'react'
import type { Trail } from '../types/trail.ts'

type TrailListProps = {
  trails: readonly Trail[]
  onEdit?: (trail: Trail) => void
  onDelete?: (trail: Trail) => void
}

function TrailList({ trails, onEdit, onDelete }: TrailListProps) {
  const showActions = Boolean(onEdit || onDelete)
  const [selectedParkId, setSelectedParkId] = useState('')
  const parks = Array.from(
    new Map(trails.map((trail) => [trail.parkId, trail.parkName])),
    ([id, name]) => ({ id, name }),
  ).sort((a, b) => a.name.localeCompare(b.name, 'fr-CA'))

  const activeParkId = parks.some((park) => park.id === selectedParkId)
    ? selectedParkId
    : ''
  const sortedTrails = [...trails].sort((a, b) =>
    a.name.localeCompare(b.name, 'fr-CA'),
  )
  const visibleTrails = activeParkId
    ? sortedTrails.filter((trail) => trail.parkId === activeParkId)
    : sortedTrails

  return (
    <>
      <div>
        <label htmlFor="park-filter">Park</label>
        <select
          id="park-filter"
          value={activeParkId}
          onChange={(e) => setSelectedParkId(e.target.value)}
        >
          <option value="">All parks</option>
          {parks.map((park) => (
            <option key={park.id} value={park.id}>
              {park.name}
            </option>
          ))}
        </select>
      </div>
      <table>
        <caption>Trails</caption>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Park</th>
            <th scope="col">Length</th>
            <th scope="col">Elevation gain</th>
            {showActions && <th scope="col">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {visibleTrails.map((trail) => (
            <tr key={trail.id}>
              <td>{trail.name}</td>
              <td>{trail.parkName}</td>
              <td>{`${trail.lengthKm} km`}</td>
              <td>
                {trail.elevationGainM === null ? '' : `${trail.elevationGainM} m`}
              </td>
              {showActions && (
                <td>
                  {onEdit && <button type="button" onClick={() => onEdit(trail)}>Edit</button>}
                  {onDelete && <button type="button" onClick={() => onDelete(trail)}>Delete</button>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

export default TrailList
