import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { PortfolioSimulator } from '../src/components/PortfolioSimulator'
import { buildMarketAnalysis } from '../src/lib/riskData'
import { riskInput, riskTestNow } from './fixtures/riskInput'

it('connects allocation, calculations, chart point and reset with explicitly synthetic test data', async () => {
  const { prices, rates } = riskInput()
  const analysis = buildMarketAnalysis(prices,rates,'Max',riskTestNow,true)
  if (analysis.status !== 'ready') throw new Error(analysis.reason)
  const user = userEvent.setup()
  render(<PortfolioSimulator analysis={analysis} reason="" />)
  expect(screen.getByText('Illustrative Data — Numerical Test Fixture')).toBeInTheDocument()
  const mean = screen.getByLabelText('Annualized historical mean'), vol = screen.getByLabelText('Annualized volatility'), sharpe = screen.getByLabelText('Historical portfolio Sharpe')
  const initial = [mean.textContent, vol.textContent, sharpe.textContent]
  fireEvent.change(screen.getByRole('slider', { name: 'NVDA weight' }), { target: { value: '100' } })
  expect(screen.getByTestId('allocation-total')).toHaveTextContent('100%')
  expect(mean.textContent).not.toBe(initial[0]); expect(vol.textContent).not.toBe(initial[1]); expect(sharpe.textContent).not.toBe(initial[2])
  expect(screen.getByLabelText('Current portfolio risk and return')).toHaveTextContent(mean.textContent!)
  await user.click(screen.getByRole('button', { name: 'Reset allocation' }))
  expect([mean.textContent,vol.textContent,sharpe.textContent]).toEqual(initial)
})

it('keeps statistics and optimization unavailable in production while weights still work', () => {
  render(<PortfolioSimulator analysis={null} reason="Price licensing unverified." />)
  fireEvent.change(screen.getByRole('slider', { name: 'SOXX weight' }), { target: { value: '95' } })
  expect(screen.getByTestId('allocation-total')).toHaveTextContent('100%')
  expect(screen.getByLabelText('Annualized historical mean')).toHaveTextContent('Unavailable')
  expect(screen.getByLabelText('Historical portfolio Sharpe')).toHaveTextContent('Unavailable')
  expect(screen.getByText('Authorized data required')).toBeInTheDocument()
  expect(screen.queryByText('Illustrative Data — Numerical Test Fixture')).not.toBeInTheDocument()
})
