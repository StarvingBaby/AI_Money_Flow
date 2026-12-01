import type { FinancialDataset, Issuer } from '../types/financials'
import { researchInsight } from '../lib/researchInsights'
import type { GrowthMode, ResearchLens, ResearchMetric } from '../lib/research'
import { FinancialEvidenceNote } from './FinancialEvidence'

export function ResearchInsight({ data, selected, lens, metric, mode, count }: { data: FinancialDataset; selected: Issuer[]; lens: ResearchLens; metric: ResearchMetric; mode: GrowthMode; count: number }) {
  const insight = researchInsight(data, selected, lens, metric, mode, count)
  return <section className="research-insight" aria-label="Evidence-backed research interpretation">
    <p className="eyebrow">Research interpretation · {lens}</p>
    <h2>What the data shows</h2><p data-testid="research-observation" aria-live="polite">{insight.observation}</p>
    <p className="small-copy">{insight.available ? 'Calculated observation from verified inputs' : 'Observation unavailable'} · snapshot {data.dataset_version}. Reporting dates, not retrieval dates, determine these comparisons.</p>
    <h3>Why it matters</h3><p>{insight.relevance}</p>
    <h3>What it cannot prove</h3><p>{insight.limitation}</p>
    {insight.evidence.length > 0 && <><p className="small-copy">Source references: {[...new Map(insight.evidence.map(r => [`${r.issuer}:${r.source_url}`, r])).values()].map((r, i) => <span key={`${r.issuer}:${r.source_url}`}>{i > 0 && ' · '}<a href={r.source_url} target="_blank" rel="noreferrer">{r.issuer} {r.metric === 'data_center_revenue' ? 'official disclosure' : 'SEC filing'}</a></span>)}</p><FinancialEvidenceNote title="Inspect the observations behind this finding" data={data} records={insight.evidence} /></>}
  </section>
}
