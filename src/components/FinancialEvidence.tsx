import { formatUsd, sourceInputs } from '../lib/financialData'
import type { FinancialDataset, FinancialRecord } from '../types/financials'

export function FinancialEvidence({ data, records }: { data: FinancialDataset; records: FinancialRecord[] }) {
  return <div className="table-scroll"><table className="evidence-table"><caption>Exact reporting periods, original observations and calculation lineage · raw USD</caption><thead><tr><th scope="col">Issuer / period</th><th scope="col">Metric</th><th scope="col">Value / provenance</th><th scope="col">Evidence</th></tr></thead><tbody>{records.map(row => <tr key={row.record_id}>
    <th scope="row">{row.issuer} FY{row.fiscal_year} {row.fiscal_quarter}<small>{row.period_start ?? 'Unknown start'} – {row.period_end}</small></th>
    <td>{row.metric.replaceAll('_', ' ')}</td><td>{formatUsd(row.value)}<small>{row.value === null ? 'Unavailable' : row.provenance}</small></td>
    <td><details><summary>Source & calculation</summary><p>{row.methodology_note}</p>{row.missing_reason && <p>{row.missing_reason}</p>}<a href={row.source_url} target="_blank" rel="noreferrer">{row.source_tag ?? row.source_document ?? 'Source'}</a><p>Filed/published: {row.filed_at ?? row.published_at ?? 'Official disclosure'} · Retrieved/verified: {row.manual_verified_at ?? row.retrieved_at}</p>{row.period_source_url && <p><a href={row.period_source_url} target="_blank" rel="noreferrer">Reporting-period evidence</a></p>}
      {sourceInputs(row, data).map(source => <p key={source.record_id}><a href={source.source_url} target="_blank" rel="noreferrer">{source.source_tag}</a>: {formatUsd(source.value)}<br />{source.period_start} – {source.period_end} · Filed {source.filed_at}<br />Accession {source.accession}</p>)}
    </details></td>
  </tr>)}</tbody></table></div>
}
