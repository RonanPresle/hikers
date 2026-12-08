import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Park } from '../types/park.ts'
import type { FormErrors } from './formErrors.ts'
import ParkForm from './ParkForm.tsx'

const existingPark: Park = { id: 'bic', name: 'Bic' }
const renderForm = (opts?: { initialPark?: Park; onSubmit?: (i: unknown) => Promise<FormErrors | null> }) => {
  const onSubmit = opts?.onSubmit ?? vi.fn().mockResolvedValue(null)
  const onCancel = vi.fn()
  return { onSubmit, onCancel, ...render(<ParkForm initialPark={opts?.initialPark} onSubmit={onSubmit} onCancel={onCancel} />) }
}

test('renders Ajouter un parc dialog and labeled name input in a noValidate form', () => {
  const { container } = renderForm()
  expect(container.querySelector('form')).toHaveAttribute('novalidate')
  expect(screen.getByRole('dialog', { name: 'Ajouter un parc' })).toContainElement(container.querySelector('form'))
  expect(screen.getByLabelText('Nom')).toHaveAttribute('type', 'text')
})
test('renders Modifier le parc dialog and prefills the name from initialPark', () => {
  renderForm({ initialPark: existingPark })
  expect(screen.getByRole('dialog', { name: 'Modifier le parc' })).toBeInTheDocument()
  expect(screen.getByLabelText('Nom')).toHaveValue('Bic')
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
test('submits trimmed name when saving', async () => {
  const { onSubmit } = renderForm()
  fireEvent.change(screen.getByLabelText('Nom'), { target: { value: '  Bic  ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: 'Bic' }))
})
test('shows inline error for blank name without calling onSubmit', () => {
  const { onSubmit } = renderForm()
  fireEvent.change(screen.getByLabelText('Nom'), { target: { value: '   ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
  expect(screen.getByText('Le nom est obligatoire.')).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})
test('disables the save button while onSubmit is pending', async () => {
  let resolveSubmit!: (v: FormErrors | null) => void
  renderForm({ initialPark: existingPark, onSubmit: () => new Promise((r) => { resolveSubmit = r }) })
  const save = screen.getByRole('button', { name: 'Enregistrer' })
  fireEvent.click(save)
  expect(save).toBeDisabled()
  resolveSubmit(null)
  await waitFor(() => expect(save).toBeEnabled())
})
test('displays form alert and inline field errors returned by onSubmit', async () => {
  renderForm({ initialPark: existingPark, onSubmit: async () => ({ form: 'Park already exists', fields: { name: 'Duplicate name' } }) })
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Park already exists')
  expect(screen.getByText('Duplicate name')).toBeInTheDocument()
})
