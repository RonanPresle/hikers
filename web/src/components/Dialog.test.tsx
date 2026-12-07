import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { expect, test, vi } from 'vitest'
import Dialog from './Dialog.tsx'

function Harness({ onClose = () => {}, withField = true }: { onClose?: () => void; withField?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Open</button>
      {open && (
        <Dialog title="Add park" onClose={() => { onClose(); setOpen(false) }}>
          {withField && <input aria-label="Name" />}
          <button type="button">Cancel</button>
          <button type="button">Save</button>
        </Dialog>
      )}
    </>
  )
}
const open = (props?: Parameters<typeof Harness>[0]) => {
  render(<Harness {...props} />)
  const opener = screen.getByRole('button', { name: 'Open' })
  opener.focus()
  fireEvent.click(opener)
  return { opener, dialog: screen.getByRole('dialog', { name: 'Add park' }) }
}

test('is a modal dialog labelled by its title', () => {
  const { dialog } = open()
  expect(dialog).toHaveAttribute('aria-modal', 'true')
  expect(screen.getByRole('heading', { name: 'Add park' })).toBeInTheDocument()
})
test('moves focus to the first field', () => {
  open()
  expect(screen.getByLabelText('Name')).toHaveFocus()
})
test('moves focus to the first button when there is no field', () => {
  open({ withField: false })
  expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
})
test('keeps Tab inside the dialog', () => {
  open()
  const save = screen.getByRole('button', { name: 'Save' })
  save.focus()
  fireEvent.keyDown(save, { key: 'Tab' })
  expect(screen.getByLabelText('Name')).toHaveFocus()
  fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Tab', shiftKey: true })
  expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus()
})
test('brings Tab back inside when focus has left the dialog', () => {
  open()
  screen.getByLabelText('Name').blur()
  fireEvent.keyDown(document.body, { key: 'Tab' })
  expect(screen.getByLabelText('Name')).toHaveFocus()
})
test('closes on Escape and returns focus to the opener', () => {
  const onClose = vi.fn()
  const { opener } = open({ onClose })
  fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Escape' })
  expect(onClose).toHaveBeenCalledOnce()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(opener).toHaveFocus()
})
test('ignores clicks on the backdrop', () => {
  const onClose = vi.fn()
  const { dialog } = open({ onClose })
  const backdrop = dialog.parentElement
  if (!backdrop) throw new Error('The dialog has no backdrop')
  fireEvent.click(backdrop)
  expect(onClose).not.toHaveBeenCalled()
  expect(screen.getByRole('dialog')).toBeInTheDocument()
})
