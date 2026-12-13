import { fireEvent, render, screen } from '@testing-library/react'
import { ActionMenu } from '../ActionMenu'

const onPin = jest.fn()
const onDelete = jest.fn()

function openMenu() {
  render(
    <ActionMenu
      label="Options"
      actions={[
        { label: 'Pin', icon: 'pin', onSelect: onPin },
        { label: 'Delete', icon: 'trash', onSelect: onDelete, isDangerous: true },
      ]}
    />
  )
  const button = screen.getByRole('button', { name: 'Options' })
  fireEvent.click(button)
  return button
}

beforeEach(() => jest.clearAllMocks())

describe('ActionMenu', () => {
  it('moves between actions with the arrow keys', () => {
    const button = openMenu()
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const [pin, remove] = screen.getAllByRole('menuitem')
    expect(pin).toHaveFocus()
    fireEvent.keyDown(pin, { key: 'ArrowDown' })
    expect(remove).toHaveFocus()
    fireEvent.keyDown(remove, { key: 'ArrowDown' })
    expect(pin).toHaveFocus()
    fireEvent.keyDown(pin, { key: 'ArrowUp' })
    expect(remove).toHaveFocus()
  })

  it('runs the chosen action once and closes', () => {
    const button = openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalledTimes(1)
    expect(onPin).not.toHaveBeenCalled()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('closes with Escape, and gives the focus back', () => {
    const button = openMenu()
    fireEvent.keyDown(screen.getAllByRole('menuitem')[0], { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('closes when the focus goes elsewhere', () => {
    openMenu()
    fireEvent.blur(screen.getAllByRole('menuitem')[0], { relatedTarget: document.body })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('opens upwards near the bottom of the screen', () => {
    const rect = { bottom: window.innerHeight - 10 } as DOMRect
    const spy = jest.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect)
    openMenu()
    expect(screen.getByRole('menu')).toHaveAttribute('data-placement', 'above')
    spy.mockRestore()
  })
})
