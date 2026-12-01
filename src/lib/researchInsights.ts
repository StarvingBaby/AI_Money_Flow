import type { FinancialDataset, FinancialRecord, Issuer } from '../types/financials'
import { capexIntensity, cashCoverage, cohortAt, comparisonYoY, fcfMargin, getRecord, growthComparison, indexedGrowth, issuerNames, metricUnit, metricValue, priorYear, selectedEnds, validQuarter, yearOverYear, type GrowthMode, type ResearchLens, type ResearchMetric } from './research'

export interface ResearchInsight { available: boolean; observation: string; relevance: string; limitation: string; evidence: FinancialRecord[] }
const number = (v: number, digits = 2) => v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const bn = (v: number) => `${v < 0 ? '−' : ''}$${number(Math.abs(v) / 1e9, 3)}bn`
const percent = (v: number) => `${number(v)}%`
const range = (r: FinancialRecord) => `${r.period_start}–${r.period_end}`
const sourceRows = (rows: (FinancialRecord | undefined | null)[]) => [...new Map(rows.filter((r): r is FinancialRecord => !!r).map(r => [r.record_id, r])).values()]
const unavailable = (reason: string): ResearchInsight => ({ available: false, observation: reason, relevance: 'A finding needs complete, compatible observations for the selected question and period.', limitation: 'Unavailable is not zero. No older period or different company is silently substituted.', evidence: [] })

export function researchInsight(data: FinancialDataset, selected: Issuer[], lens: ResearchLens, metric: ResearchMetric, mode: GrowthMode, count: number): ResearchInsight {
  if (!selected.length) return unavailable('Select a company to calculate an evidence-backed observation.')
  if (lens === 'Growth Comparison') {
    const comparison = growthComparison(data, selected, count), { latest, baseline } = comparison
    if (!comparison.availability[mode] || !latest?.cohort || !validQuarter(latest.dc)) return unavailable(`${comparison.reason} ${mode === 'Indexed Growth (Base = 100)' ? 'A joint positive baseline and a later comparable pair are required.' : mode === 'YoY Growth (%)' ? 'Both series need valid prior-year observations.' : 'At least two comparable period pairs are required.'}`)
    let observation = `For selected companies (${selected.map(i => issuerNames[i]).join(', ')}), cash CapEx was ${bn(latest.cohort.value)} over ${latest.cohort.start}–${latest.cohort.end}; NVIDIA Data Center revenue was ${bn(latest.dc.value)} over ${range(latest.dc)}.`
    const evidence: FinancialRecord[] = [...latest.cohort.records, latest.dc]
    if (mode === 'Indexed Growth (Base = 100)') {
      if (!baseline?.cohort || !validQuarter(baseline.dc)) return unavailable('A positive common baseline is unavailable; no indexed finding is calculated.')
      const capex = indexedGrowth(latest.cohort.value, baseline.cohort.value)! - 100, dc = indexedGrowth(latest.dc.value, baseline.dc.value)! - 100
      observation = `From the common baseline pair (CapEx ${baseline.cohort.end}; Data Center ${baseline.dc.period_end}) to the latest pair (CapEx ${latest.cohort.end}; Data Center ${latest.dc.period_end}), selected-company CapEx changed ${percent(capex)} and Data Center revenue changed ${percent(dc)}. Each series starts at its own baseline value = 100.`
      evidence.push(...baseline.cohort.records, baseline.dc)
    } else if (mode === 'YoY Growth (%)') {
      const yoy = comparisonYoY(data, latest, selected)
      if (yoy.cohort === null || yoy.dc === null) return unavailable(`The latest paired period (${latest.date}) lacks compatible prior-year inputs for both series; earlier growth is not substituted.`)
      observation += ` Versus their respective prior-year quarters, CapEx changed ${percent(yoy.cohort)} and Data Center revenue changed ${percent(yoy.dc)}.`
      evidence.push(...sourceRows([...latest.cohort.records.map(r => priorYear(data, r)), priorYear(data, latest.dc)]))
    }
    return { available: true, observation, relevance: mode === 'Absolute Values' ? 'These are distinct cash-spending and market-platform revenue measures. Their scales describe investment and supplier activity, not a dollar-for-dollar payment flow.' : 'Relative growth compares the pace of two distinct activities. It can motivate questions about demand and cash conversion, but it does not estimate AI investment returns.', limitation: `Selected cohort only (${selected.length} of 3 tracked funding companies); not industry totals or AI-only spending. NVIDIA ends ${Math.round((Date.parse(latest.dc.period_end) - Date.parse(latest.date)) / 86400000)} days later in the latest pair. Pairing allows 0–35 days of lag and majority-period overlap, not identical financial quarters. ${comparison.newerUnpaired.length ? `Newer unpaired anchors (${comparison.newerUnpaired.join(', ')}) are excluded; this finding uses older joint coverage. ` : ''}Parallel trends cannot establish causation, direct payments or future growth.`, evidence: sourceRows(evidence) }
  }
  const end = selectedEnds(data, selected, count).at(-1)
  if (!end) return unavailable('No reporting period is available for the selected companies.')
  if (!cohortAt(data, selected, end)) return unavailable(`The latest selected reporting period (${end}) has incomplete cash CapEx or mismatched company reporting intervals. No complete-company ranking is calculated.`)
  const rows = selected.map(issuer => {
    const capex = getRecord(data, issuer, 'cash_capex', end), revenue = getRecord(data, issuer, 'revenue', end), ocf = getRecord(data, issuer, 'operating_cash_flow', end), fcf = getRecord(data, issuer, 'free_cash_flow', end)
    return { issuer, capex, revenue, ocf, fcf, intensity: capexIntensity(capex, revenue), coverage: cashCoverage(ocf, capex), margin: fcfMargin(fcf, revenue), value: metricValue(data, issuer, end, metric) }
  })
  if (lens === 'Cash Flow Coverage' && rows.some(({capex,revenue,ocf,fcf}) => ![capex,revenue,ocf,fcf].every(validQuarter) || !validQuarter(capex) || !validQuarter(ocf) || !validQuarter(fcf) || [revenue,ocf,fcf].some(r => r!.period_start !== capex.period_start || r!.period_end !== capex.period_end || r!.fiscal_year !== capex.fiscal_year || r!.fiscal_quarter !== capex.fiscal_quarter) || fcf.value !== ocf.value - capex.value)) return unavailable(`The latest selected reporting period (${end}) lacks consistent matched OCF, cash CapEx, revenue and FCF inputs. No cash-coverage finding is calculated.`)
  if (rows.some(r => r.value === null || (lens === 'Cash Flow Coverage' ? r.coverage === null || r.margin === null : r.intensity === null))) return unavailable(`The latest selected reporting period (${end}) has a missing or incompatible input, or an invalid denominator, for ${metric}. A complete-company comparison is withheld.`)
  const focus = lens === 'Cash Flow Coverage' ? rows.reduce((a, b) => b.coverage! < a.coverage! ? b : a) : rows.reduce((a, b) => b.value! > a.value! ? b : a)
  const { issuer, capex, revenue, ocf, fcf, coverage, margin, intensity } = focus
  if (!validQuarter(capex) || !validQuarter(revenue)) return unavailable('Matched revenue and cash CapEx inputs are required.')
  const evidence = sourceRows(rows.flatMap(r => [r.capex, r.revenue, r.ocf, r.fcf, ...(metric === 'CapEx YoY' ? [priorYear(data, r.capex)] : [])]))
  const unit = metricUnit(metric)
  const metricText = `${metric}: ${unit === '$bn' ? bn(focus.value! * 1e9) : `${number(focus.value!)}${unit}`}`
  const prior = priorYear(data, capex), yoy = yearOverYear(capex, prior)
  if (yoy !== null && prior) evidence.push(prior)
  if (lens === 'Investment Intensity') return {
    available: true,
    observation: `${issuerNames[issuer]} has the highest ${metric} among the ${selected.length} selected ${selected.length === 1 ? 'company' : 'companies'} in ${capex.period_start}–${end} (${metricText}). Its cash CapEx was ${bn(capex.value)}, revenue ${bn(revenue.value)}, and investment intensity ${percent(intensity!)}.${yoy === null ? ' Comparable prior-year CapEx growth is unavailable.' : ` Cash CapEx changed ${percent(yoy)} from the same fiscal quarter a year earlier.`}`,
    relevance: 'CapEx intensity expresses cash investment relative to current revenue. A higher ratio indicates more cash investment per revenue dollar; it does not measure investment profitability.',
    limitation: 'Company-wide cash PPE is an infrastructure-investment proxy, not AI-specific spending or payments to NVIDIA. Company selection and reported-quarter availability determine this ranking; it is not a forecast or a measure of the whole industry.', evidence: sourceRows(evidence),
  }
  if (!validQuarter(ocf) || !validQuarter(fcf)) return unavailable('Matched OCF and free-cash-flow inputs are required.')
  const sequence = (r: FinancialRecord) => r.fiscal_year * 4 + Number(r.fiscal_quarter.slice(1))
  const earlier = data.records.filter(r => r.issuer === issuer && r.metric === 'cash_capex' && sequence(r) === sequence(capex) - 1)
  const previous = earlier.length === 1 && Date.parse(earlier[0].period_end) + 86400000 === Date.parse(capex.period_start!) ? earlier[0] : undefined
  const previousOCF = previous ? getRecord(data, issuer, 'operating_cash_flow', previous.period_end) : undefined
  const previousCoverage = cashCoverage(previousOCF, previous)
  let movement = ' A comparable consecutive-quarter coverage change is unavailable.'
  if (previousCoverage !== null && previous && previousOCF && previous.source_tag === capex.source_tag && previousOCF.source_tag === ocf.source_tag) {
    movement = ` Coverage ${coverage! < previousCoverage ? 'declined' : coverage! > previousCoverage ? 'increased' : 'was unchanged'} from ${number(previousCoverage)}x in ${range(previous)} to ${number(coverage!)}x.`
    evidence.push(previous, previousOCF)
  }
  return { available: true, observation: `${issuerNames[issuer]} has the lowest OCF / CapEx coverage among the ${selected.length} selected ${selected.length === 1 ? 'company' : 'companies'} in ${range(capex)}: ${bn(ocf.value)} OCF / ${bn(capex.value)} cash CapEx = ${number(coverage!)}x. FCF was ${bn(fcf.value)}, with FCF margin ${percent(margin!)} (${metricText}).${movement}`,
    relevance: coverage! < 1 ? 'Quarterly cash CapEx exceeded operating cash flow, so this simplified investment measure was not fully covered by same-quarter operating cash generation. Cash reserves or financing may bridge a gap; their use is not identified here.' : 'Operating cash generation covered this simplified cash-investment measure in this quarter. That is a cash-generation comparison, not proof that those exact receipts funded the assets.',
    limitation: 'Working-capital timing and quarter-to-quarter cash-flow seasonality affect coverage. Cash PPE excludes noncash additions and finance-lease principal. FCF is the project definition OCF minus cash CapEx; it is not cash freely available after every obligation or proof of AI-specific ROI.', evidence: sourceRows(evidence) }
}
