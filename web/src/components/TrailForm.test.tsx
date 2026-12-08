import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Park } from '../types/park.ts'
import type { Trail } from '../types/trail.ts'
import type { FormErrors } from './formErrors.ts'
import TrailForm from './TrailForm.tsx'

const parks: readonly Park[] = [
  { id: 'forillon', name: 'Forillon' }, { id: 'etang', name: 'Étang-des-Caps' }, { id: 'bic', name: 'Bic' },
]
const existingTrail: Trail = { id: 't1', name: 'La Roche', parkId: 'bic', parkName: 'Bic', lengthKm: 5.4, elevationGainM: null }
const renderForm = (opts?: { initialTrail?: Trail; onSubmit?: (i: unknown) => Promise<FormErrors | null> }) => {
  const onSubmit = opts?.onSubmit ?? vi.fn().mockResolvedValue(null)
  const onCancel = vi.fn()
  return { onSubmit, onCancel, ...render(<TrailForm parks={parks} initialTrail={opts?.initialTrail} onSubmit={onSubmit} onCancel={onCancel} />) }
}
const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

test('renders Ajouter un sentier dialog and labeled fields in a noValidate form', () => {
  const { container } = renderForm()
  expect(container.querySelector('form')).toHaveAttribute('novalidate')
  expect(screen.getByRole('dialog', { name: 'Ajouter un sentier' })).toContainElement(container.querySelector('form'))
  expect(screen.getByLabelText('Nom')).toHaveAttribute('type', 'text')
  expect(screen.getByLabelText('Parc').tagName).toBe('SELECT')
  for (const label of ['Longueur (km)', 'Dénivelé positif (m)']) {
    expect(screen.getByLabelText(label)).toHaveAttribute('type', 'number')
    expect(screen.getByLabelText(label)).toHaveAttribute('step', 'any')
  }
})
test('lists Choisir un parc followed by parks sorted in fr-CA locale', () => {
  renderForm()
  const select = screen.getByLabelText('Parc') as HTMLSelectElement
  expect(Array.from(select.options).map((o) => [o.value, o.textContent])).toEqual([
    ['', 'Choisir un parc'], ['bic', 'Bic'], ['etang', 'Étang-des-Caps'], ['forillon', 'Forillon'],
  ])
})
test('renders Modifier le sentier dialog and prefills fields from initialTrail', () => {
  renderForm({ initialTrail: existingTrail })
  expect(screen.getByRole('dialog', { name: 'Modifier le sentier' })).toBeInTheDocument()
  expect(screen.getByLabelText('Nom')).toHaveValue('La Roche')
  expect(screen.getByLabelText('Parc')).toHaveValue('bic')
  expect(screen.getByLabelText('Longueur (km)')).toHaveValue(5.4)
  expect(screen.getByLabelText('Dénivelé positif (m)')).toHaveValue(null)
})
test('calls onCancel on Escape', () => {
  const { onCancel } = renderForm()
  fireEvent.keyDown(screen.getByLabelText('Nom'), { key: 'Escape' })
  expect(onCancel).toHaveBeenCalledTimes(1)
})
test('calls onCancel when clicking the Annuler button', () => {
  const { onCancel } = renderForm()
  const cancel = screen.getByRole('button', { name: 'Annuler' })
  expect(cancel).toHaveAttribute('type', 'button')
  fireEvent.click(cancel)
  expect(onCancel).toHaveBeenCalledTimes(1)
})
test('submits trimmed input with null elevation gain when optional field is blank', async () => {
  const { onSubmit } = renderForm()
  set('Nom', '  La Roche  '); set('Parc', 'bic'); set('Longueur (km)', '5.4')
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: 'La Roche', parkId: 'bic', lengthKm: 5.4, elevationGainM: null }))
})
test('shows inline errors for blank name and missing park without calling onSubmit', () => {
  const { onSubmit } = renderForm()
  set('Nom', '   '); set('Longueur (km)', '5')
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
  expect(screen.getByText('Le nom est obligatoire.')).toBeInTheDocument()
  expect(screen.getByText('Le parc est obligatoire.')).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})
test('shows inline errors for non-positive length and negative elevation gain', () => {
  const { onSubmit } = renderForm({ initialTrail: existingTrail })
  set('Longueur (km)', '0'); set('Dénivelé positif (m)', '-10')
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
  expect(screen.getByText('La longueur doit être supérieure à 0.')).toBeInTheDocument()
  expect(screen.getByText('Le dénivelé doit être de 0 ou plus.')).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})
test('disables the save button while onSubmit is pending', async () => {
  let resolveSubmit!: (v: FormErrors | null) => void
  renderForm({ initialTrail: existingTrail, onSubmit: () => new Promise((r) => { resolveSubmit = r }) })
  const save = screen.getByRole('button', { name: 'Enregistrer' })
  fireEvent.click(save)
  expect(save).toBeDisabled()
  resolveSubmit(null)
  await waitFor(() => expect(save).toBeEnabled())
})
test('displays form alert and inline field errors returned by onSubmit', async () => {
  renderForm({ initialTrail: existingTrail, onSubmit: async () => ({ form: 'Trail already exists', fields: { name: 'Duplicate name' } }) })
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Trail already exists')
  expect(screen.getByText('Duplicate name')).toBeInTheDocument()
})
