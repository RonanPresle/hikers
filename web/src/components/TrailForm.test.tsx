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

test('renders Add trail dialog and labeled fields in a noValidate form', () => {
  const { container } = renderForm()
  expect(container.querySelector('form')).toHaveAttribute('novalidate')
  expect(screen.getByRole('dialog', { name: 'Add trail' })).toContainElement(container.querySelector('form'))
  expect(screen.getByLabelText('Name')).toHaveAttribute('type', 'text')
  expect(screen.getByLabelText('Park').tagName).toBe('SELECT')
  for (const label of ['Length (km)', 'Elevation gain (m)']) {
    expect(screen.getByLabelText(label)).toHaveAttribute('type', 'number')
    expect(screen.getByLabelText(label)).toHaveAttribute('step', 'any')
  }
})
test('lists Select a park followed by parks sorted in fr-CA locale', () => {
  renderForm()
  const select = screen.getByLabelText('Park') as HTMLSelectElement
  expect(Array.from(select.options).map((o) => [o.value, o.textContent])).toEqual([
    ['', 'Select a park'], ['bic', 'Bic'], ['etang', 'Étang-des-Caps'], ['forillon', 'Forillon'],
  ])
})
test('renders Edit trail dialog and prefills fields from initialTrail', () => {
  renderForm({ initialTrail: existingTrail })
  expect(screen.getByRole('dialog', { name: 'Edit trail' })).toBeInTheDocument()
  expect(screen.getByLabelText('Name')).toHaveValue('La Roche')
  expect(screen.getByLabelText('Park')).toHaveValue('bic')
  expect(screen.getByLabelText('Length (km)')).toHaveValue(5.4)
  expect(screen.getByLabelText('Elevation gain (m)')).toHaveValue(null)
})
test('calls onCancel on Escape', () => {
  const { onCancel } = renderForm()
  fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Escape' })
  expect(onCancel).toHaveBeenCalledTimes(1)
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
  set('Name', '  La Roche  '); set('Park', 'bic'); set('Length (km)', '5.4')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: 'La Roche', parkId: 'bic', lengthKm: 5.4, elevationGainM: null }))
})
test('shows inline errors for blank name and missing park without calling onSubmit', () => {
  const { onSubmit } = renderForm()
  set('Name', '   '); set('Length (km)', '5')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(screen.getByText(/name is required/i)).toBeInTheDocument()
  expect(screen.getByText(/park is required/i)).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})
test('shows inline errors for non-positive length and negative elevation gain', () => {
  const { onSubmit } = renderForm({ initialTrail: existingTrail })
  set('Length (km)', '0'); set('Elevation gain (m)', '-10')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(screen.getByText(/length must be greater than 0/i)).toBeInTheDocument()
  expect(screen.getByText(/elevation gain must be 0 or greater/i)).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})
test('disables Save button while onSubmit is pending', async () => {
  let resolveSubmit!: (v: FormErrors | null) => void
  renderForm({ initialTrail: existingTrail, onSubmit: () => new Promise((r) => { resolveSubmit = r }) })
  const save = screen.getByRole('button', { name: 'Save' })
  fireEvent.click(save)
  expect(save).toBeDisabled()
  resolveSubmit(null)
  await waitFor(() => expect(save).toBeEnabled())
})
test('displays form alert and inline field errors returned by onSubmit', async () => {
  renderForm({ initialTrail: existingTrail, onSubmit: async () => ({ form: 'Trail already exists', fields: { name: 'Duplicate name' } }) })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Trail already exists')
  expect(screen.getByText('Duplicate name')).toBeInTheDocument()
})
