import type { Park } from '../types/park.ts'

type ParkListProps = {
  parks: readonly Park[]
  onEdit?: (park: Park) => void
  onDelete?: (park: Park) => void
}

function ParkList({ parks }: ParkListProps) {
  const sortedParks = [...parks].sort((a, b) => a.name.localeCompare(b.name, 'fr-CA'))

  return (
    <table>
      <caption>Parks</caption>
      <thead>
        <tr>
          <th scope="col">Name</th>
        </tr>
      </thead>
      <tbody>
        {sortedParks.map((park) => (
          <tr key={park.id}>
            <td>{park.name}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default ParkList
