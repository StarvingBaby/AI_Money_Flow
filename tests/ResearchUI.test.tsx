import { readFileSync } from 'node:fs'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { CapitalFlow } from '../src/pages/CapitalFlow'
import type { FinancialDataset } from '../src/types/financials'

const data: FinancialDataset = JSON.parse(readFileSync('public/data/financials.json','utf8'))
it('switches lenses, calculations and disclosures while preserving company/window and per-lens metric state', async () => {
  const user = userEvent.setup()
  render(<CapitalFlow financials={{status:'ready',data}} />)
  const lens = screen.getByRole('group',{name:'Research Lens'})
  await user.click(within(lens).getByRole('button',{name:'Cash Flow Coverage'}))
  await user.click(screen.getByRole('button',{name:'FCF Margin'}))
  expect(screen.getByTestId('research-observation')).toHaveTextContent('FCF Margin')
  await user.click(screen.getByRole('button',{name:'1Y'}))
  await user.click(within(screen.getByRole('group',{name:'Visible chart series'})).getByRole('button',{name:/Meta/}))
  await user.click(within(lens).getByRole('button',{name:'Growth Comparison'}))
  expect(screen.getByRole('group',{name:'Growth comparison view'})).toBeInTheDocument()
  expect(screen.getByText(/2 of 3 tracked funding companies selected/)).toHaveTextContent('Microsoft, Alphabet')
  expect(screen.getByTestId('growth-baseline')).toHaveTextContent('Earliest joint positive baseline')
  await user.click(screen.getByRole('button',{name:'Absolute Values'}))
  expect(screen.getByTestId('research-observation')).toHaveTextContent('cash CapEx was')
  const insight = screen.getByRole('region',{name:'Evidence-backed research interpretation'})
  expect(within(insight).getByRole('heading',{name:'What it cannot prove'})).toBeInTheDocument()
  expect(within(insight).getAllByRole('link').some(a => a.getAttribute('href')?.includes('sec.gov/Archives'))).toBe(true)
  await user.click(within(lens).getByRole('button',{name:'Cash Flow Coverage'}))
  expect(screen.getByRole('button',{name:'FCF Margin'})).toHaveAttribute('aria-pressed','true')
  expect(screen.getByRole('button',{name:'1Y'})).toHaveAttribute('aria-pressed','true')
  expect(within(screen.getByRole('group',{name:'Visible chart series'})).getByRole('button',{name:/Meta/})).toHaveAttribute('aria-pressed','false')
})
it('disables unavailable comparisons and never creates a synthetic fallback', async () => {
  const missing = structuredClone(data)
  missing.records.filter(r => r.metric==='data_center_revenue').forEach(r => { r.value=null; r.missing_reason='Unavailable test disclosure' })
  const user = userEvent.setup()
  render(<CapitalFlow financials={{status:'ready',data:missing}} />)
  await user.click(within(screen.getByRole('group',{name:'Research Lens'})).getByRole('button',{name:'Growth Comparison'}))
  const modes = within(screen.getByRole('group',{name:'Growth comparison view'})).getAllByRole('button')
  expect(modes.every(button => button.hasAttribute('disabled'))).toBe(true)
  expect(screen.getByText('Comparable growth unavailable')).toBeInTheDocument()
  expect(screen.getByTestId('research-observation')).toHaveTextContent('Data Center definitions are unavailable or incompatible')
  expect(screen.queryByText(/Illustrative Data/)).not.toBeInTheDocument()
})
it('recomputes insight text when the loaded dataset changes', () => {
  const {rerender} = render(<CapitalFlow financials={{status:'ready',data}} />)
  const before = screen.getByTestId('research-observation').textContent
  // Changed input is a test-only response, never a source-data edit.
  const changed = structuredClone(data)
  const latest = changed.coverage.MSFT.through
  changed.records.find(r => r.issuer==='MSFT' && r.metric==='cash_capex' && r.period_end===latest)!.value=200e9
  rerender(<CapitalFlow financials={{status:'ready',data:changed}} />)
  expect(screen.getByTestId('research-observation').textContent).not.toBe(before)
  expect(screen.getByTestId('research-observation')).toHaveTextContent('Microsoft')
})
