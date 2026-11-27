import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import App from '../src/App'

const snapshot = JSON.parse(readFileSync('public/data/financials.json', 'utf8'))
beforeEach(() => {
  window.history.replaceState(null, '', '#/capital')
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => structuredClone(snapshot) })))
})

describe('publication shell', () => {
  it('renders verified Capital Flow with source freshness and no preview fixtures', async () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Where does the AI money go?')
    await screen.findByText('Download source-traceable JSON')
    expect(screen.queryByText('Illustrative Data — UI Preview')).not.toBeInTheDocument()
    expect(screen.getByText(`Financial source check: ${snapshot.last_successful_update}`)).toBeInTheDocument()
  })
  it('navigates hash pages and reflects the active link', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('link', { name: 'Market Risk' }))
    await screen.findByRole('heading', { name: 'What is the price of exposure?' })
    expect(screen.getByRole('link', { name: 'Market Risk' })).toHaveAttribute('aria-current', 'page')
    await user.click(screen.getByRole('link', { name: 'Outlook' }))
    await screen.findByRole('heading', { name: 'What happens next?' })
    expect(window.location.hash).toBe('#/outlook')
  })
  it('switches real metric and period state with calculated-ratio disclosure', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText('Download source-traceable JSON')
    await user.click(screen.getByRole('button', { name: 'CapEx / Revenue' }))
    expect(screen.getByRole('button', { name: 'CapEx / Revenue' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Ratios are calculated from matched quarterly inputs')
    await user.click(screen.getByRole('button', { name: '1Y' }))
    expect(screen.getByRole('status')).toHaveTextContent('1Y window')
  })
  it('supports all-series-off and restores a series with real UI feedback', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText('Download source-traceable JSON')
    const controls = screen.getByRole('group', { name: 'Visible chart series' })
    for (const button of within(controls).getAllByRole('button')) await user.click(button)
    expect(screen.getByText('No series selected')).toBeInTheDocument()
    await user.click(within(controls).getByRole('button', { name: /Microsoft/ }))
    expect(screen.queryByText('No series selected')).not.toBeInTheDocument()
  })
  it('changes the conceptual relationship detail and opens methodology', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /AI Infrastructure/ }))
    expect(screen.getByText(/Cash purchases of property and equipment span/)).toBeInTheDocument()
    await user.click(screen.getByText('How to read this comparison'))
    expect(screen.getByText('How to read this comparison').closest('details')).toHaveAttribute('open')
  })
  it('opens the sources dialog, previews error state, and closes', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /Data & methodology/ }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('open')
    await user.click(within(dialog).getByText('Data-state presentation preview'))
    await user.click(within(dialog).getByRole('button', { name: 'Error' }))
    expect(within(dialog).getByRole('status')).toHaveTextContent('Error · simulated')
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  it('shows a loading state without invented observations', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    render(<App />)
    expect(screen.getByText('Loading validated financial statements…')).toBeInTheDocument()
    expect(screen.queryByText('Illustrative Data — UI Preview')).not.toBeInTheDocument()
  })
  it('shows an error without falling back to illustrative data', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })))
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('HTTP 404')
    expect(screen.queryByText('Illustrative Data — UI Preview')).not.toBeInTheDocument()
  })
  it('shows a useful error for malformed source metadata without losing navigation', async () => {
    const invalid = structuredClone(snapshot)
    invalid.source_observations[0].source_tag = { invalid: true }
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => invalid })))
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('source metadata is invalid')
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Market Risk' })).toBeInTheDocument()
  })
  it('derives disclosure definitions and verification dates from the dataset', async () => {
    const custom = structuredClone(snapshot)
    for (const row of custom.records) if (row.metric === 'data_center_revenue' && row.value !== null) {
      row.definition_version = 'verified-test-definition'
      row.manual_verified_at = '2026-11-20T00:00:00Z'
    }
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => custom })))
    render(<App />)
    expect(await screen.findByText(/Definition: verified-test-definition/)).toHaveTextContent('Manual verification: 2026-11-20T00:00:00Z')
    expect(screen.queryByText(/Definition: FY2027 recast market-platform revenue/)).not.toBeInTheDocument()
  })
  it('rejects an empty dataset and discloses a stale source check', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ ...snapshot, records: [] }) })))
    const first = render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('unsupported format')
    first.unmount()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ ...snapshot, last_successful_update: '2000-01-01T00:00:00Z' }) })))
    render(<App />)
    expect(await screen.findByText(/This financial snapshot was checked more than 72 hours/)).toBeInTheDocument()
  })
})

describe('allocation and scenario controls', () => {
  it('updates calculated outputs without another data fetch, and restores Base results', async () => {
    window.history.replaceState(null, '', '#/outlook')
    const user = userEvent.setup()
    render(<App />)
    const revenue = await screen.findByLabelText('Projected Revenue')
    const original = revenue.textContent
    const fetches = vi.mocked(fetch).mock.calls.length
    await user.click(screen.getByRole('button', { name: 'Bull' }))
    expect(revenue.textContent).not.toBe(original)
    const pv = screen.getByLabelText('Projected Present value of FCF').textContent
    fireEvent.change(screen.getByRole('slider', { name: 'Discount rate' }), { target: { value: '30' } })
    expect(screen.getByLabelText('Projected Present value of FCF').textContent).not.toBe(pv)
    await user.click(screen.getByRole('button', { name: 'Reset to Base case' }))
    expect(revenue.textContent).toBe(original)
    expect(vi.mocked(fetch).mock.calls.length).toBe(fetches)
    expect(screen.getByLabelText('Historical FCF margin')).toHaveTextContent('%')
  })
  it('withholds calculations when four valid quarters cannot be assembled', async () => {
    window.history.replaceState(null, '', '#/outlook')
    const invalid = structuredClone(snapshot)
    for (const row of invalid.records) if (row.issuer === 'NVDA' && row.metric === 'cash_capex') { row.value = null; row.missing_reason = 'Source unavailable' }
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => invalid })))
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No complete four-quarter NVIDIA baseline')
    expect(screen.getByLabelText('Present value of FCF unavailable')).toHaveTextContent('—')
    expect(screen.queryByLabelText('Projected Revenue')).not.toBeInTheDocument()
  })
  it('maintains 100% and resets the allocation', async () => {
    window.history.replaceState(null, '', '#/risk')
    const user = userEvent.setup()
    render(<App />)
    fireEvent.change(screen.getByRole('slider', { name: 'NVDA weight' }), { target: { value: '95' } })
    expect(screen.getByLabelText('SPY weight')).toHaveTextContent('0%')
    expect(screen.getByRole('spinbutton', { name: 'SOXX weight value' })).toHaveValue(5)
    expect(screen.getByTestId('allocation-total')).toHaveTextContent('100%')
    await user.click(screen.getByRole('button', { name: 'Reset allocation' }))
    expect(screen.getByRole('slider', { name: 'NVDA weight' })).toHaveValue('30')
    expect(screen.getByLabelText('SPY weight')).toHaveTextContent('40%')
  })
  it('updates scenario assumptions, marks custom state, and resets all inputs', async () => {
    window.history.replaceState(null, '', '#/outlook')
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Bull' }))
    expect(screen.getByRole('slider', { name: 'Annual revenue growth' })).toHaveValue('45')
    fireEvent.change(screen.getByRole('slider', { name: 'Discount rate' }), { target: { value: '18' } })
    expect(screen.getByRole('status')).toHaveTextContent('Custom assumptions')
    expect(screen.getByRole('status')).toHaveTextContent('Discount rate 18%')
    expect(await screen.findByLabelText('Projected Present value of FCF')).toHaveTextContent('$')
    await user.click(screen.getByRole('button', { name: 'Reset to Base case' }))
    expect(screen.getByRole('slider', { name: 'Annual revenue growth' })).toHaveValue('20')
    expect(screen.getByRole('slider', { name: 'Free cash flow margin' })).toHaveValue('40')
    expect(screen.getByRole('slider', { name: 'Discount rate' })).toHaveValue('10')
    expect(screen.getByRole('button', { name: 'Base', pressed: true })).toBeInTheDocument()
  })
  it('clamps numeric assumptions and keeps keyboard reachable inputs', () => {
    window.history.replaceState(null, '', '#/outlook')
    render(<App />)
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Annual revenue growth value' }), { target: { value: '500' } })
    fireEvent.blur(screen.getByRole('spinbutton', { name: 'Annual revenue growth value' }))
    expect(screen.getByRole('slider', { name: 'Annual revenue growth' })).toHaveValue('100')
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Discount rate value' }), { target: { value: '-5' } })
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Discount rate value' }), { key: 'Enter' })
    expect(screen.getByRole('slider', { name: 'Discount rate' })).toHaveValue('0')
  })
})
