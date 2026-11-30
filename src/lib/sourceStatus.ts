import { useEffect, useState } from 'react'

export interface SourceStatus {
  schema_version: 1
  last_successful_source_check: string
  sec: { checked_at: string; latest_periods: Record<string, string>; dataset_version: string }
  fred: { checked_at: string; latest_observation_date: string; dataset_version: string }
  nvidia_data_center: { manual_verified_at: string; latest_period: string }
}
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const timestamp = (v: unknown): v is string => typeof v === 'string' && /(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v)) && Date.parse(v) <= Date.now() + 300000
const day = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v
export function parseSourceStatus(v: unknown): SourceStatus {
  const invalid = () => new Error('Source status metadata is invalid; dataset dates remain available.')
  if (!object(v) || v.schema_version !== 1 || !timestamp(v.last_successful_source_check) || !object(v.sec) || !object(v.fred) || !object(v.nvidia_data_center)) throw invalid()
  const { sec, fred, nvidia_data_center: dc } = v
  if (!timestamp(sec.checked_at) || !timestamp(fred.checked_at) || !object(sec.latest_periods) || !['NVDA','MSFT','GOOGL','META'].every(k => object(sec.latest_periods) && day(sec.latest_periods[k])) || !day(fred.latest_observation_date) || typeof sec.dataset_version !== 'string' || !sec.dataset_version || typeof fred.dataset_version !== 'string' || !fred.dataset_version || !timestamp(dc.manual_verified_at) || !day(dc.latest_period)) throw invalid()
  return v as unknown as SourceStatus
}
export function publicationEndpoint(v: unknown): string | null {
  if (!object(v) || v.schema_version !== 1 || v.repository !== 'StarvingBaby/AI_Money_Flow' || typeof v.run_id !== 'string' || !/^\d+$/.test(v.run_id)) return null
  return `https://api.github.com/repos/StarvingBaby/AI_Money_Flow/actions/runs/${v.run_id}`
}
export function completedPublication(v: unknown): string | null {
  return object(v) && v.status === 'completed' && v.conclusion === 'success' && timestamp(v.updated_at) ? v.updated_at : null
}
export function useSourceStatus() {
  const [status, setStatus] = useState<SourceStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [published, setPublished] = useState<string | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    const get = async (url: string) => {
      const response = await fetch(url, { signal: controller.signal })
      if (!response.ok) throw new Error('Source status is unavailable; original dataset dates are retained.')
      return response.json() as Promise<unknown>
    }
    void get(`${import.meta.env.BASE_URL}data/status.json`).then(value => { if (!controller.signal.aborted) setStatus(parseSourceStatus(value)) }).catch((e: unknown) => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Source status unavailable.') })
    void get(`${import.meta.env.BASE_URL}data/publication.json`).then(publicationEndpoint).then(endpoint => endpoint ? get(endpoint) : null).then(completedPublication).then(value => { if (!controller.signal.aborted) setPublished(value) }).catch(() => { /* Never invent a successful publication when the public API is unavailable. */ })
    return () => controller.abort()
  }, [])
  return { status, error, published }
}
