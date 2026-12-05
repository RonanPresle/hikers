import type { Trail } from '../types/trail.ts'

type TrailListProps = {
  trails: readonly Trail[]
}

function TrailList({ trails }: TrailListProps) {
  const sortedTrails = [...trails].sort((a, b) =>
    a.name.localeCompare(b.name, 'fr-CA'),
  )

  return (
    <table>
      <caption>Trails</caption>
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Park</th>
          <th scope="col">Length</th>
          <th scope="col">Elevation gain</th>
        </tr>
      </thead>
      <tbody>
        {sortedTrails.map((trail) => (
          <tr key={trail.name}>
            <td>{trail.name}</td>
            <td>{trail.parkName}</td>
            <td>{`${trail.lengthKm} km`}</td>
            <td>
              {trail.elevationGainM === null ? '' : `${trail.elevationGainM} m`}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default TrailList
