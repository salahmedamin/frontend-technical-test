import { fireEvent, render, screen } from '@testing-library/react'
import { Highlight } from '../Highlight'

function setup() {
  const { container } = render(
    <div data-testid="container">
      <Highlight items="li" />
      <ul>
        <li>
          <button type="button">First</button>
        </li>
        <li>Second</li>
      </ul>
      <p>Not an item</p>
    </div>
  )
  // jsdom has no layout: each row is 40px high
  const rows = Array.from(container.querySelectorAll('li'))
  rows.forEach((row, index) => {
    row.getBoundingClientRect = () => ({ left: 8, top: index * 40, width: 100, height: 40 }) as DOMRect
  })
  return container.querySelector<HTMLElement>('[aria-hidden]')!
}

describe('Highlight', () => {
  it('goes to the item under the mouse, and leaves with it', () => {
    const highlight = setup()
    expect(highlight).toHaveAttribute('data-visible', 'false')
    fireEvent.pointerOver(screen.getByRole('button', { name: 'First' }))
    expect(highlight).toHaveAttribute('data-visible', 'true')
    expect(highlight).toHaveStyle({ transform: 'translate(8px, 0px)', width: '100px' })

    fireEvent.pointerOver(screen.getByText('Second'))
    expect(highlight).toHaveStyle({ transform: 'translate(8px, 40px)' })

    fireEvent.pointerOver(screen.getByText('Not an item'))
    expect(highlight).toHaveAttribute('data-visible', 'false')
  })

  it('also follows the keyboard', () => {
    const highlight = setup()
    const button = screen.getByRole('button', { name: 'First' })
    button.focus()
    expect(highlight).toHaveAttribute('data-visible', 'true')
    button.blur()
    expect(highlight).toHaveAttribute('data-visible', 'false')
  })
})
