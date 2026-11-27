import type { ReactNode } from 'react'

export function Intro({ section, title, subtitle, note, edition = 'Interface preview' }: { section: string; title: string; subtitle: string; note: string; edition?: string }) {
  return <section className="intro" aria-labelledby="page-title">
    <div className="intro-copy"><p className="eyebrow">AI Money Flow / {section}</p><h1 id="page-title" tabIndex={-1}>{title}</h1><p className="dek">{subtitle}</p></div>
    <aside className="editorial-note"><span className="eyebrow">The research lens</span><p>{note}</p><span className="small-label">Independent research · {edition}</span></aside>
  </section>
}

export function ResearchRail({ title, children, caveat }: { title: string; children: ReactNode; caveat: string }) {
  return <aside className="research-rail"><p className="eyebrow ruled">The research question</p><h2>{title}</h2><div className="rail-copy">{children}</div><div className="rail-caveat"><p className="eyebrow">Keep in perspective</p><p>{caveat}</p></div><div className="rail-caption">Evidence before narrative.<br />Clarity before certainty.</div></aside>
}

export function Takeaway({ children }: { children: ReactNode }) {
  return <aside className="takeaway"><span className="eyebrow">Research status</span><p>{children}</p></aside>
}

export function SourceLine({ market = false }: { market?: boolean }) {
  return <div className="source-line"><span>Source status: <strong>Not connected</strong></span><span>Data as of: —</span>
    <a href={market ? 'https://fred.stlouisfed.org/series/DGS3MO' : 'https://www.sec.gov/search-filings/edgar-application-programming-interfaces'} target="_blank" rel="noreferrer">{market ? 'Planned rate source: FRED' : 'Planned source: SEC EDGAR'}</a></div>
}
