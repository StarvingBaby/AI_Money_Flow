import { useEffect, useState } from 'react'
import { parseFinancialDataset } from './financialData'
import type { FinancialState } from '../types/financials'

export function useFinancials(): FinancialState {
  const [state, setState] = useState<FinancialState>({ status: 'loading' })
  useEffect(() => {
    const controller = new AbortController()
    const load = async () => {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}data/financials.json`, { signal: controller.signal })
        if (!response.ok) throw new Error(`Financial dataset could not be loaded (HTTP ${response.status}).`)
        const data = parseFinancialDataset(await response.json())
        if (!controller.signal.aborted) setState({ status: 'ready', data })
      } catch (error) {
        if (!controller.signal.aborted) setState({ status: 'error', message: error instanceof Error ? error.message : 'Financial data is unavailable.' })
      }
    }
    void load()
    return () => controller.abort()
  }, [])
  return state
}
