import type { Park } from '../types/park.ts'

type ParkListProps = {
  parks: readonly Park[]
  onEdit?: (park: Park) => void
  onDelete?: (park: Park) => void
}

function ParkList({ parks, onEdit, onDelete }: ParkListProps) {
  const showActions = Boolean(onEdit || onDelete)
  const sortedParks = [...parks].sort((a, b) => a.name.localeCompare(b.name, 'fr-CA'))

  return (
    <table>
      <caption>Parks</caption>
      <thead>
        <tr>
          <th scope="col">Name</th>
          {showActions && <th scope="col">Actions</th>}
        </tr>
      </thead>
      <tbody>
        {sortedParks.map((park) => (
          <tr key={park.id}>
            <td>{park.name}</td>
            {showActions && (
              <td>
                {onEdit && <button type="button" onClick={() => onEdit(park)}>Edit</button>}
                {onDelete && <button type="button" onClick={() => onDelete(park)}>Delete</button>}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default ParkList
