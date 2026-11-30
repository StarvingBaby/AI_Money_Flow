import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { completedPublication, parseSourceStatus, publicationEndpoint } from '../src/lib/sourceStatus'

const fixture = JSON.parse(readFileSync('public/data/status.json','utf8'))
it('validates distinct reporting, source-check and manual verification dates', () => {
  expect(parseSourceStatus(fixture).fred.latest_observation_date).toMatch(/^\d{4}-/)
  for (const change of [{ sec: null }, { fred: { checked_at: 'invalid' } }, { nvidia_data_center: {} }]) expect(() => parseSourceStatus({ ...fixture, ...change })).toThrow('metadata')
})
it('never infers a successful publication from a pending or failed workflow', () => {
  const time = '2026-11-27T12:00:00Z'
  expect(completedPublication({ status:'in_progress',conclusion:null,updated_at:time })).toBeNull()
  expect(completedPublication({ status:'completed',conclusion:'failure',updated_at:time })).toBeNull()
  expect(completedPublication({ status:'completed',conclusion:'success',updated_at:time })).toBe(time)
  expect(publicationEndpoint({ schema_version:1,repository:'attacker/repo',run_id:'123' })).toBeNull()
  expect(publicationEndpoint({ schema_version:1,repository:'StarvingBaby/AI_Money_Flow',run_id:'123' })).toContain('/actions/runs/123')
})
