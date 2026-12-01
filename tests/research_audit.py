"""Independent acceptance calculation; no imports from the TypeScript engine."""
import json
from decimal import Decimal as D, localcontext, ROUND_HALF_UP
from datetime import date
from pathlib import Path
from scripts.validate_data import validate_dataset

data=json.loads(Path('public/data/financials.json').read_text())
audit=json.loads(Path('artifacts/research-insight-audit.json').read_text())
validate_dataset(data,allow_stale=True)
records=data['records']; ids={r['record_id']:r for r in records}
sources={r['record_id']:r for r in data['source_observations']}
names={'MSFT':'Microsoft','GOOGL':'Alphabet','META':'Meta'}
def r(issuer,metric,end):
    rows=[x for x in records if (x['issuer'],x['metric'],x['period_end'])==(issuer,metric,end)]
    assert len(rows)==1
    return rows[0]
def value(issuer,metric,end): return D(r(issuer,metric,end)['value'])
def py(row):
    rows=[x for x in records if x['issuer']==row['issuer'] and x['metric']==row['metric'] and x['fiscal_year']==row['fiscal_year']-1 and x['fiscal_quarter']==row['fiscal_quarter']]
    assert len(rows)==1
    prior=rows[0]
    assert all(350<=(date.fromisoformat(row[k])-date.fromisoformat(prior[k])).days<=385 for k in ['period_start','period_end'])
    assert row.get('definition_version')==prior.get('definition_version') if row['metric']=='data_center_revenue' else row['source_tag']==prior['source_tag']
    return prior
def number(v,n=2): return format(D(v).quantize(D(1).scaleb(-n),rounding=ROUND_HALF_UP),f',.{n}f')
def bn(v): return ('−' if v<0 else '')+'$'+number(abs(v)/D(10)**9,3)+'bn'
def pct(v): return number(v)+'%'
def interval(row): return row['period_start']+'–'+row['period_end']
def metric(i,end,m):
    cap=value(i,'cash_capex',end); rev=value(i,'revenue',end); ocf=value(i,'operating_cash_flow',end); fcf=value(i,'free_cash_flow',end)
    return {'Cash CapEx':cap/D(10)**9,'Operating Cash Flow':ocf/D(10)**9,'Free Cash Flow':fcf/D(10)**9,'CapEx / Revenue':cap/rev*100,'OCF / CapEx':ocf/cap,'FCF Margin':fcf/rev*100,'CapEx YoY':(cap/D(py(r(i,'cash_capex',end))['value'])-1)*100}[m]

def lineage(row):
    if row['value'] is None: return
    if row['metric']=='free_cash_flow':
        computed=ids[row['component_ids'][0]]['value']-ids[row['component_ids'][1]]['value']
    elif row['metric']=='data_center_revenue': computed=row['original_reported_value']*1000000
    else:
        parents=[sources[k]['original']['val'] for k in row['component_ids']]
        assert len(parents) in [1,2]
        computed=parents[0] if len(parents)==1 else parents[0]-parents[1]
    assert computed==row['value'],row['record_id']

with localcontext() as ctx:
    ctx.prec=45
    for row in records: lineage(row)
    for case in audit:
        selected=case['selected']; end=max(data['coverage'][i]['through'] for i in selected)
        insight=case['insight']; text=insight['observation']; expected=[]; evidence=[]
        assert insight['available'],case
        if case['lens']!='Growth Comparison':
            if case['lens']=='Investment Intensity': focus=max(selected,key=lambda i:metric(i,end,case['metric']))
            else: focus=min(selected,key=lambda i:metric(i,end,'OCF / CapEx'))
            cap=value(focus,'cash_capex',end); rev=value(focus,'revenue',end); ocf=value(focus,'operating_cash_flow',end); fcf=value(focus,'free_cash_flow',end)
            m=case['metric']; v=metric(focus,end,m)
            display=bn(v*D(10)**9) if m in ['Cash CapEx','Operating Cash Flow','Free Cash Flow'] else number(v)+('x' if m=='OCF / CapEx' else '%')
            expected=[names[focus],interval(r(focus,'cash_capex',end)),m+': '+display]
            if case['lens']=='Investment Intensity':
                expected += [bn(cap),bn(rev),pct(cap/rev*100),pct((cap/D(py(r(focus,'cash_capex',end))['value'])-1)*100)]
            else:
                previous=max(x['period_end'] for x in records if x['issuer']==focus and x['metric']=='cash_capex' and x['period_end']<end)
                priorcoverage=value(focus,'operating_cash_flow',previous)/value(focus,'cash_capex',previous)
                coverage=ocf/cap
                expected += [bn(ocf),bn(cap),number(coverage)+'x',bn(fcf),pct(fcf/rev*100),number(priorcoverage)+'x',interval(r(focus,'cash_capex',previous)), 'declined' if coverage<priorcoverage else 'increased' if coverage>priorcoverage else 'was unchanged']
            evidence += [r(i,k,end)['record_id'] for i in selected for k in ['cash_capex','revenue','operating_cash_flow','free_cash_flow']]
        else:
            ends=sorted({x['period_end'] for x in records if x['issuer'] in selected and x['metric']=='cash_capex'})[-case['count']:]
            pairs=[]
            for e in ends:
                matches=[x for x in records if x['issuer']=='NVDA' and x['metric']=='data_center_revenue' and x['value'] is not None and 0<=(date.fromisoformat(x['period_end'])-date.fromisoformat(e)).days<=35]
                if not matches: continue
                assert len(matches)==1
                dc=matches[0]; company=[r(i,'cash_capex',e) for i in selected]
                assert len({(x['period_start'],x['period_end']) for x in company})==1
                overlap=(min(date.fromisoformat(dc['period_end']),date.fromisoformat(e))-max(date.fromisoformat(dc['period_start']),date.fromisoformat(company[0]['period_start']))).days+1
                short=min((date.fromisoformat(x['period_end'])-date.fromisoformat(x['period_start'])).days+1 for x in [company[0],dc])
                assert overlap*2>=short
                pairs.append((e,sum(D(x['value']) for x in company),dc,company))
            first,last=pairs[0],pairs[-1]; e,total,dc,company=last
            expected += [e,dc['period_end']]
            evidence += [x['record_id'] for x in [*company,dc]]
            if case['mode']=='Indexed Growth (Base = 100)':
                expected += [first[0],first[2]['period_end'],pct((total/first[1]-1)*100),pct((D(dc['value'])/D(first[2]['value'])-1)*100)]
                evidence += [x['record_id'] for x in [*first[3],first[2]]]
            else:
                expected += [bn(total),bn(D(dc['value'])),interval(company[0]),interval(dc)]
                if case['mode']=='YoY Growth (%)':
                    parents=[py(x) for x in company]; prior=sum(D(x['value']) for x in parents); previousdc=py(dc)
                    expected += [pct((total/prior-1)*100),pct((D(dc['value'])/D(previousdc['value'])-1)*100)]
                    evidence += [x['record_id'] for x in [*parents,previousdc]]
        for literal in expected: assert literal in text,(case['selected'],case['lens'],case['metric'],case['mode'],literal,text)
        supplied={x['record_id'] for x in insight['evidence']}
        assert set(evidence).issubset(supplied),(case,set(evidence)-supplied)
report={'dataset_version':data['dataset_version'],'normalized_lineage_records_checked':sum(x['value'] is not None for x in records),'narratives_independently_reconciled':len(audit),'arithmetic':'Decimal precision 45; ROUND_HALF_UP; raw source values independently reconstructed','result':'PASS'}
Path('artifacts/research-independent-audit.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))
