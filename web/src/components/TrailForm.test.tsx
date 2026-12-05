import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Park } from '../types/park.ts'
import type { Trail } from '../types/trail.ts'
import TrailForm, { type TrailFormErrors } from './TrailForm.tsx'

const parks: readonly Park[] = [
  { id: 'forillon', name: 'Forillon' }, { id: 'etang', name: 'Étang-des-Caps' }, { id: 'bic', name: 'Bic' },
]
const existingTrail: Trail = {
  id: 't1', name: 'La Roche', parkId: 'bic', parkName: 'Bic', lengthKm: 5.4, elevationGainM: null,
}
const renderForm = (opts?: {
  initialTrail?: Trail
  onSubmit?: (input: unknown) => Promise<TrailFormErrors | null>
  onCancel?: () => void
}) => {
  const onSubmit = opts?.onSubmit ?? vi.fn().mockResolvedValue(null)
  const onCancel = opts?.onCancel ?? vi.fn()
  return { onSubmit, onCancel, ...render(<TrailForm parks={parks} initialTrail={opts?.initialTrail} onSubmit={onSubmit} onCancel={onCancel} />) }
}

test('renders Add trail heading and labeled fields in a noValidate form', () => {
  const { container } = renderForm()
  expect(container.querySelector('form')).toHaveAttribute('novalidate')
  expect(screen.getByRole('heading', { name: 'Add trail' })).toBeInTheDocument()
  expect(screen.getByLabelText('Name')).toHaveAttribute('type', 'text')
  expect(screen.getByLabelText('Park').tagName).toBe('SELECT')
  expect(screen.getByLabelText('Length (km)')).toHaveAttribute('type', 'number')
  expect(screen.getByLabelText('Length (km)')).toHaveAttribute('step', 'any')
  expect(screen.getByLabelText('Elevation gain (m)')).toHaveAttribute('type', 'number')
  expect(screen.getByLabelText('Elevation gain (m)')).toHaveAttribute('step', 'any')
})
test('lists Select a park followed by parks sorted in fr-CA locale', () => {
  renderForm()
  const select = screen.getByLabelText('Park') as HTMLSelectElement
  expect(Array.from(select.options).map((o) => [o.value, o.textContent])).toEqual([
    ['', 'Select a park'], ['bic', 'Bic'], ['etang', 'Étang-des-Caps'], ['forillon', 'Forillon'],
  ])
})
test('renders Edit trail heading and prefills fields from initialTrail', () => {
  renderForm({ initialTrail: existingTrail })
  expect(screen.getByRole('heading', { name: 'Edit trail' })).toBeInTheDocument()
  expect(screen.getByLabelText('Name')).toHaveValue('La Roche')
  expect(screen.getByLabelText('Park')).toHaveValue('bic')
  expect(screen.getByLabelText('Length (km)')).toHaveValue(5.4)
  expect(screen.getByLabelText('Elevation gain (m)')).toHaveValue(null)
})
test('calls onCancel when clicking the Cancel button', () => {
  const { onCancel } = renderForm()
  const cancel = screen.getByRole('button', { name: 'Cancel' })
  expect(cancel).toHaveAttribute('type', 'button')
  fireEvent.click(cancel)
  expect(onCancel).toHaveBeenCalledTimes(1)
})
test('submits trimmed input with null elevation gain when optional field is blank', async () => {
  const { onSubmit } = renderForm()
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  La Roche  ' } })
  fireEvent.change(screen.getByLabelText('Park'), { target: { value: 'bic' } })
  fireEvent.change(screen.getByLabelText('Length (km)'), { target: { value: '5.4' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
    name: 'La Roche', parkId: 'bic', lengthKm: 5.4, elevationGainM: null,
  }))
})
test('shows inline errors for blank name and missing park without calling onSubmit', () => {
  const { onSubmit } = renderForm()
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: '   ' } })
  fireEvent.change(screen.getByLabelText('Length (km)'), { target: { value: '5' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(screen.getByText(/name is required/i)).toBeInTheDocument()
  expect(screen.getByText(/park is required/i)).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})
test('shows inline errors for non-positive length and negative elevation gain', () => {
  const { onSubmit } = renderForm({ initialTrail: existingTrail })
  fireEvent.change(screen.getByLabelText('Length (km)'), { target: { value: '0' } })
  fireEvent.change(screen.getByLabelText('Elevation gain (m)'), { target: { value: '-10' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(screen.getByText(/length must be greater than 0/i)).toBeInTheDocument()
  expect(screen.getByText(/elevation gain must be 0 or greater/i)).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})
test('disables Save button while onSubmit is pending', async () => {
  let resolveSubmit!: (v: TrailFormErrors | null) => void
  renderForm({
    initialTrail: existingTrail,
    onSubmit: vi.fn().mockImplementation(() => new Promise<TrailFormErrors | null>((r) => { resolveSubmit = r })),
  })
  const save = screen.getByRole('button', { name: 'Save' })
  fireEvent.click(save)
  expect(save).toBeDisabled()
  resolveSubmit(null)
  await waitFor(() => expect(save).toBeEnabled())
})
