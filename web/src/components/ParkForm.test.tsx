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

test('renders Add park dialog and labeled Name input in a noValidate form', () => {
  const { container } = renderForm()
  expect(container.querySelector('form')).toHaveAttribute('novalidate')
  expect(screen.getByRole('dialog', { name: 'Add park' })).toContainElement(container.querySelector('form'))
  expect(screen.getByLabelText('Name')).toHaveAttribute('type', 'text')
})
test('renders Edit park dialog and prefills Name from initialPark', () => {
  renderForm({ initialPark: existingPark })
  expect(screen.getByRole('dialog', { name: 'Edit park' })).toBeInTheDocument()
  expect(screen.getByLabelText('Name')).toHaveValue('Bic')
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
test('submits trimmed name when clicking Save', async () => {
  const { onSubmit } = renderForm()
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  Bic  ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: 'Bic' }))
})
test('shows inline error for blank name without calling onSubmit', () => {
  const { onSubmit } = renderForm()
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: '   ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(screen.getByText('Name is required.')).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})
test('disables Save button while onSubmit is pending', async () => {
  let resolveSubmit!: (v: FormErrors | null) => void
  renderForm({ initialPark: existingPark, onSubmit: () => new Promise((r) => { resolveSubmit = r }) })
  const save = screen.getByRole('button', { name: 'Save' })
  fireEvent.click(save)
  expect(save).toBeDisabled()
  resolveSubmit(null)
  await waitFor(() => expect(save).toBeEnabled())
})
test('displays form alert and inline field errors returned by onSubmit', async () => {
  renderForm({ initialPark: existingPark, onSubmit: async () => ({ form: 'Park already exists', fields: { name: 'Duplicate name' } }) })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Park already exists')
  expect(screen.getByText('Duplicate name')).toBeInTheDocument()
})
