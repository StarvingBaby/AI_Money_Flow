import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { FinancialDataset, FinancialRecord } from '../src/types/financials'
import { capexIntensity, cashCoverage, cohortAt, comparablePeriods, comparisonBucket, comparisonYoY, fcfMargin, growthComparison, growthModes, indexedGrowth, lensMetrics, metricValue, priorYear, yearOverYear } from '../src/lib/research'
import { researchInsight } from '../src/lib/researchInsights'

const snapshot: FinancialDataset = JSON.parse(readFileSync('public/data/financials.json','utf8'))
// Historical checks must not assume a future daily refresh has no new quarters.
const data = { ...snapshot, records: snapshot.records.filter(r => r.period_end <= '2026-10-25') }
const selected = ['MSFT','GOOGL','META'] as const
// Tiny accounting-only fixtures; never exported to production observations.
function row(metric: FinancialRecord['metric'], value: number | null, overrides: Partial<FinancialRecord> = {}): FinancialRecord {
  return { ...data.records[0], record_id:`test:${metric}`, issuer:'MSFT',metric,value,currency:'USD',scale:'raw_usd',period_type:'quarter',period_start:'2025-01-01',period_end:'2025-03-31',fiscal_year:2025,fiscal_quarter:'Q3',source_tag:`test:${metric}`, ...overrides }
}

describe('financial research calculations', () => {
  it('calculates matched-period ratios and preserves genuine zero and negative cash flow', () => {
    expect(capexIntensity(row('cash_capex',20),row('revenue',100))).toBe(20)
    expect(cashCoverage(row('operating_cash_flow',30),row('cash_capex',20))).toBe(1.5)
    expect(fcfMargin(row('free_cash_flow',-10),row('revenue',100))).toBe(-10)
    expect(capexIntensity(row('cash_capex',0),row('revenue',100))).toBe(0)
    expect(cashCoverage(row('operating_cash_flow',-10),row('cash_capex',20))).toBe(-.5)
    expect(capexIntensity(row('cash_capex',-1),row('revenue',100))).toBeNull()
  })
  it('withholds ratios for missing/zero denominators, mixed units, issuer or dates', () => {
    for (const revenue of [undefined,row('revenue',null),row('revenue',0),row('revenue',-1),row('revenue',NaN),row('revenue',100,{period_start:'2025-01-02'}),row('revenue',100,{issuer:'META'}),row('revenue',100,{scale:'millions' as 'raw_usd'}),row('revenue',100,{currency:'EUR' as 'USD'}),row('revenue',100,{fiscal_quarter:'Q2'})]) expect(capexIntensity(row('cash_capex',20),revenue)).toBeNull()
    expect(cashCoverage(row('operating_cash_flow',20),row('cash_capex',0))).toBeNull()
    expect(fcfMargin(row('cash_capex',20),row('revenue',100))).toBeNull()
  })
  it('matches YoY fiscal years, dates and definitions without requiring identical day-of-month', () => {
    const current = row('cash_capex',150), previous = row('cash_capex',100,{period_start:'2024-01-01',period_end:'2024-03-31',fiscal_year:2024})
    expect(yearOverYear(current,previous)).toBe(50)
    expect(yearOverYear({...current,value:0},previous)).toBe(-100)
    for (const prior of [{...previous,value:0},{...previous,value:-100},{...previous,value:null},{...previous,fiscal_quarter:'Q1'},{...previous,source_tag:'different-concept'},{...previous,period_start:'2023-01-01',period_end:'2023-03-31'}]) expect(yearOverYear(current,prior)).toBeNull()
    const dc = row('data_center_revenue',200,{issuer:'NVDA',period_start:'2025-01-27',period_end:'2025-04-27',definition_version:'same'})
    const older = {...dc,value:100,fiscal_year:2024,period_start:'2024-01-29',period_end:'2024-04-28'}
    expect(yearOverYear(dc,older)).toBe(100)
    expect(yearOverYear(dc,{...older,definition_version:'incompatible'})).toBeNull()
  })
  it('indexes each series to its own positive baseline and never emits nonfinite outputs', () => {
    expect(indexedGrowth(50,25)).toBe(200)
    expect(indexedGrowth(5,5)).toBe(100)
    expect(indexedGrowth(0,5)).toBe(0)
    for (const baseline of [null,0,-1,Infinity,NaN]) expect(indexedGrowth(100,baseline)).toBeNull()
    expect(indexedGrowth(null,5)).toBeNull()
    expect(indexedGrowth(Infinity,5)).toBeNull()
    expect(indexedGrowth(1e300,1e-300)).toBeNull()
  })
  it('does not present a missing company as a complete aggregate or sum duplicate selections', () => {
    expect(cohortAt(data,[...selected],'2026-09-30')?.value).toBe(124664e6)
    const missing = structuredClone(data)
    missing.records = missing.records.filter(r => !(r.issuer==='META' && r.metric==='cash_capex' && r.period_end==='2026-09-30'))
    expect(cohortAt(missing,[...selected],'2026-09-30')).toBeNull()
    expect(cohortAt(missing,['MSFT','GOOGL'],'2026-09-30')?.value).toBe(90722e6)
    expect(cohortAt(data,[],'2026-09-30')).toBeNull()
    expect(cohortAt(data,['MSFT','MSFT'],'2026-09-30')).toBeNull()
  })
})

describe('actual reporting-period comparison', () => {
  it('uses preceding calendar dates with an explicit 35-day maximum, including year boundaries', () => {
    expect(comparisonBucket('2024-04-28')).toBe('2024-03-31')
    expect(comparisonBucket('2026-01-25')).toBe('2025-12-31')
    expect(comparisonBucket('2026-09-30')).toBe('2026-09-30')
    expect(comparisonBucket('2026-05-06')).toBeNull()
    expect(comparisonBucket('2026-02-30')).toBeNull()
  })
  it('finds the common baseline from original dates and recomputes it when the window changes', () => {
    const full = growthComparison(data,[...selected],12)
    expect(full.commonCount).toBe(11)
    expect(full.baseline?.date).toBe('2024-03-31')
    expect(full.baseline?.dc?.period_end).toBe('2024-04-28')
    expect(full.baseline?.cohort?.value).toBe(29364e6)
    expect(full.latest?.date).toBe('2026-09-30')
    expect(full.latest?.dc?.period_end).toBe('2026-10-25')
    expect(full.availability).toEqual({'Absolute Values':true,'Indexed Growth (Base = 100)':true,'YoY Growth (%)':true})
    expect(growthComparison(data,[...selected],4).baseline?.date).toBe('2025-12-31')
  })
  it('retains interior missing quarters as gaps, including a wholly absent company cohort', () => {
    const missing = structuredClone(data)
    missing.records = missing.records.filter(r => !(r.metric==='cash_capex' && r.period_end==='2025-06-30' && r.issuer!=='NVDA'))
    const result = growthComparison(missing,[...selected],12)
    const gap = result.points.find(p => p.date==='2025-06-30')!
    expect(gap.cohort).toBeNull(); expect(gap.comparable).toBe(false)
    expect(result.commonCount).toBe(10)
    expect(result.points.some(p => p.date==='2025-03-31' && p.comparable)).toBe(true)
    expect(result.points.some(p => p.date==='2025-09-30' && p.comparable)).toBe(true)
  })
  it('rejects incompatible definitions and ambiguous or excessive-lag disclosures', () => {
    const bad = structuredClone(data)
    bad.records.find(r => r.metric==='data_center_revenue' && r.value!==null)!.definition_version='incompatible'
    expect(growthComparison(bad,[...selected],12).availability['Absolute Values']).toBe(false)
    const ambiguous = structuredClone(data)
    ambiguous.records.push({...ambiguous.records.find(r => r.metric==='data_center_revenue' && r.period_end==='2026-10-25')!,record_id:'test:duplicate-disclosure'})
    expect(comparablePeriods(ambiguous,[...selected],12).points.find(p => p.date==='2026-09-30')?.comparable).toBe(false)
    const tooLate = structuredClone(data)
    tooLate.records.find(r => r.metric==='data_center_revenue' && r.period_end==='2026-10-25')!.period_end='2026-11-06'
    expect(comparablePeriods(tooLate,[...selected],12).points.find(p => p.date==='2026-09-30')?.comparable).toBe(false)
  })
  it('does not index all-zero baselines or infer missing prior-year cohort growth', () => {
    const zeros = structuredClone(data)
    zeros.records.filter(r => r.metric==='cash_capex' && r.issuer!=='NVDA').forEach(r => { r.value=0 })
    const comparison = growthComparison(zeros,[...selected],12)
    expect(comparison.availability['Absolute Values']).toBe(true)
    expect(comparison.availability['Indexed Growth (Base = 100)']).toBe(false)
    expect(researchInsight(zeros,[...selected],'Growth Comparison','Cash CapEx','Absolute Values',12).available).toBe(true)
    const missing = structuredClone(data)
    missing.records.find(r => r.issuer==='META' && r.metric==='cash_capex' && r.period_end==='2025-09-30')!.value=null
    const result = growthComparison(missing,[...selected],12)
    expect(comparisonYoY(missing,result.latest!,[...selected]).cohort).toBeNull()
    expect(researchInsight(missing,[...selected],'Growth Comparison','Cash CapEx','YoY Growth (%)',12).available).toBe(false)
  })
  it('discloses newer unmatched observations instead of implying the joint window is current', () => {
    const newer = structuredClone(data)
    for (const issuer of selected) {
      const last = newer.records.find(r => r.issuer===issuer && r.metric==='cash_capex' && r.period_end==='2026-09-30')!
      newer.records.push({...last,record_id:`test:${issuer}:future`,period_start:'2026-10-01',period_end:'2026-12-31'})
      newer.coverage[issuer] = {...newer.coverage[issuer],through:'2026-12-31'}
    }
    expect(growthComparison(newer,[...selected],4).newerUnpaired).toEqual(['2026-12-31'])
    expect(researchInsight(newer,[...selected],'Growth Comparison','Cash CapEx','Absolute Values',4).limitation).toContain('older joint coverage')
  })
})

describe('deterministic evidence-backed narratives', () => {
  it('keeps the 252 selection/window/instrument narratives deterministic and source-traceable', () => {
    const audit = []
    for (let mask=1; mask<8; mask++) for (const count of [4,12,20]) {
      const cohort = selected.filter((_,i) => mask & (1<<i))
      const instruments = [
        ...lensMetrics['Investment Intensity'].map(metric => ({lens:'Investment Intensity' as const,metric,mode:'Absolute Values' as const})),
        ...lensMetrics['Cash Flow Coverage'].map(metric => ({lens:'Cash Flow Coverage' as const,metric,mode:'Absolute Values' as const})),
        ...growthModes.map(mode => ({lens:'Growth Comparison' as const,metric:'Cash CapEx' as const,mode})),
      ]
      for (const {lens,metric,mode} of instruments) {
        const insight=researchInsight(snapshot,cohort,lens,metric,mode,count)
        expect(insight).toEqual(researchInsight(snapshot,cohort,lens,metric,mode,count))
        expect(insight.observation).not.toMatch(/NaN|Infinity/)
        expect(insight.evidence.every(r => snapshot.records.includes(r))).toBe(true)
        audit.push({selected:cohort,count,lens,metric,mode,insight})
      }
    }
    expect(audit).toHaveLength(252)
    mkdirSync('artifacts',{recursive:true})
    writeFileSync('artifacts/research-insight-audit.json',JSON.stringify(audit))
  })
  it('rejects cross-company interval mismatches even if individual ratios are valid', () => {
    const mismatched = structuredClone(data)
    mismatched.records.filter(r => r.issuer==='META' && r.period_end==='2026-09-30').forEach(r => { r.period_start='2026-07-02' })
    for (const lens of ['Investment Intensity','Cash Flow Coverage'] as const) expect(researchInsight(mismatched,[...selected],lens,'Cash CapEx','Absolute Values',12).available).toBe(false)
  })
  it('invalidates inconsistent cash-flow arithmetic and absent latest coverage instead of falling back', () => {
    const broken = structuredClone(data)
    broken.records.find(r => r.issuer==='MSFT' && r.metric==='free_cash_flow' && r.period_end==='2026-09-30')!.value! += 1
    expect(researchInsight(broken,[...selected],'Cash Flow Coverage','FCF Margin','Absolute Values',12).available).toBe(false)
    const removed = structuredClone(data)
    removed.records = removed.records.filter(r => !(selected.includes(r.issuer as typeof selected[number]) && r.period_end==='2026-09-30'))
    const unavailable = researchInsight(removed,[...selected],'Investment Intensity','Cash CapEx','Absolute Values',12)
    expect(unavailable.available).toBe(false)
    expect(unavailable.observation).toContain('2026-09-30')
  })
  it('derives issuer ranking, cash-coverage decline, negative FCF and exact dates', () => {
    const a = researchInsight(data,[...selected],'Investment Intensity','CapEx / Revenue','Absolute Values',12)
    expect(a.observation).toContain('Meta'); expect(a.observation).toContain('52.54%')
    expect(a.evidence.some(r => r.issuer==='MSFT')).toBe(true)
    const b = researchInsight(data,[...selected],'Cash Flow Coverage','OCF / CapEx','Absolute Values',12)
    expect(b.observation).toContain('Alphabet'); expect(b.observation).toContain('0.82x')
    expect(b.observation).toContain('−$9.065bn'); expect(b.observation).toContain('declined from 0.87x')
    expect(b.observation).toContain('2026-07-01–2026-09-30')
  })
  it('updates or invalidates observations when dataset values or selections change', () => {
    const original = researchInsight(data,[...selected],'Investment Intensity','Cash CapEx','Absolute Values',12)
    const changed = structuredClone(data)
    changed.records.find(r => r.issuer==='MSFT' && r.metric==='cash_capex' && r.period_end==='2026-09-30')!.value=100e9
    expect(researchInsight(changed,[...selected],'Investment Intensity','Cash CapEx','Absolute Values',12).observation).not.toBe(original.observation)
    changed.records.find(r => r.issuer==='META' && r.metric==='revenue' && r.period_end==='2026-09-30')!.value=null
    expect(researchInsight(changed,[...selected],'Investment Intensity','CapEx / Revenue','Absolute Values',12).available).toBe(false)
    expect(researchInsight(data,[],'Investment Intensity','Cash CapEx','Absolute Values',12).available).toBe(false)
    const one = researchInsight(data,['MSFT'],'Investment Intensity','Cash CapEx','Absolute Values',12)
    expect(one.observation).toContain('Microsoft'); expect(one.evidence.every(r => r.issuer==='MSFT')).toBe(true)
  })
  it('computes growth from separate baselines and never mutates source records', () => {
    const before = JSON.stringify(data)
    const observation = researchInsight(data,[...selected],'Growth Comparison','Cash CapEx','Indexed Growth (Base = 100)',12)
    expect(observation.available).toBe(true)
    expect(observation.observation).toContain(((124664/29364-1)*100).toFixed(2))
    expect(observation.observation).toContain(((107610/22563-1)*100).toFixed(2))
    expect(observation.evidence.filter(r => r.metric==='data_center_revenue')).toHaveLength(2)
    expect(JSON.stringify(data)).toBe(before)
    const capex=data.records.find(r=>r.issuer==='MSFT' && r.metric==='cash_capex' && r.period_end==='2026-09-30')!
    expect(yearOverYear(capex,priorYear(data,capex))).not.toBeNull()
    expect(metricValue(data,'MSFT','2026-09-30','Cash CapEx')).toBe(39.367)
  })
})
