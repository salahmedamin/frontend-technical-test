import "@testing-library/jest-dom";

// The tests of the mock API run without a browser
if (typeof document !== 'undefined') {
  beforeEach(() => {
    document.cookie.split('; ').forEach(cookie => {
      document.cookie = `${cookie.split('=')[0]}=; path=/; max-age=0`
    })
  })

  // jsdom has no layout: list rows are 50px high, and everything else 800px
  Object.defineProperties(HTMLElement.prototype, {
    offsetHeight: { get: () => 50 },
    clientHeight: { get: () => 800 },
    clientWidth: { get: () => 800 },
  })

  // jsdom doesn't implement modals
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    if (!this.open) return
    this.open = false
    this.dispatchEvent(new Event('close'))
  }

  // jsdom doesn't know this selector, and throws
  const { matches } = Element.prototype
  Element.prototype.matches = function (selector) {
    return matches.call(this, selector === ':focus-visible' ? ':focus' : selector)
  }
}
