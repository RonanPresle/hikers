import type { Park } from '../types/park.ts'

type ParkListProps = {
  parks: readonly Park[]
  onEdit?: (park: Park) => void
  onDelete?: (park: Park) => void
}

function ParkList({ parks }: ParkListProps) {
  return (
    <table>
      <caption>Parks</caption>
      <thead>
        <tr>
          <th scope="col">Name</th>
        </tr>
      </thead>
      <tbody>
        {parks.map((park) => (
          <tr key={park.id}>
            <td>{park.name}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default ParkList
