import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(cleanup)
vi.stubGlobal('ResizeObserver', class {
  observe() {}
  unobserve() {}
  disconnect() {}
})
window.scrollTo = vi.fn()
window.requestAnimationFrame = callback => { callback(0); return 0 }
// jsdom has no layout engine. Give ResponsiveContainer a stable test viewport.
vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
  x: 0, y: 0, top: 0, right: 800, bottom: 300, left: 0, width: 800, height: 300, toJSON: () => ({}),
})
HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
