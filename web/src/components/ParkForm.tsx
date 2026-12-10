import type { Park, ParkInput } from '../types/park.ts'
import type { FormErrors } from './formErrors.ts'
import NameForm from './NameForm.tsx'

type ParkFormProps = {
  initialPark?: Park
  onSubmit: (input: ParkInput) => Promise<FormErrors | null>
  onCancel: () => void
}

function ParkForm({ initialPark, onSubmit, onCancel }: ParkFormProps) {
  return (
    <NameForm
      title={initialPark ? 'Modifier le parc' : 'Ajouter un parc'} fieldId="park-name" initialName={initialPark?.name ?? ''}
      onSubmit={onSubmit} onCancel={onCancel}
    />
  )
}

export default ParkForm
