import type { Trail } from '../types/trail.ts'

type TrailListProps = {
  trails: readonly Trail[]
}

function TrailList({ trails }: TrailListProps) {
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Length</th>
          <th scope="col">Elevation gain</th>
        </tr>
      </thead>
      <tbody>
        {trails.map((trail) => (
          <tr key={trail.name}>
            <td>{trail.name}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default TrailList
