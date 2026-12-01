import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const snapshot = JSON.parse(readFileSync('public/data/financials.json', 'utf8'))

async function assertPublishedAssets(page: Page) {
  const assets = await page.locator('script[src], link[rel="stylesheet"][href]').evaluateAll(nodes => nodes.map(node => node.getAttribute(node.tagName === 'SCRIPT' ? 'src' : 'href')!))
  expect(assets.length).toBeGreaterThan(0)
  for (const asset of assets) {
    expect(asset, 'asset must use the Pages repository subpath').toMatch(/^\/AI_Money_Flow\/assets\//)
    const response = await page.request.get(asset)
    expect(response.ok(), `asset must load: ${asset}`).toBe(true)
    expect(response.headers()['content-type']).toMatch(asset.endsWith('.css') ? /text\/css/ : /javascript/)
  }
}

for (const width of [375, 768, 1440]) {
  for (const route of ['capital', 'risk', 'outlook']) {
    test(`${route} at ${width}px: readable and no overflow`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      await page.setViewportSize({ width, height: 1000 })
      await page.goto(`./#/${route}`)
      await expect(page.locator('h1')).toBeVisible()
      if (route === 'capital' && width === 375) await assertPublishedAssets(page)
      await page.evaluate(() => document.fonts.ready)
      await expect(page.locator('main')).toContainText(route === 'outlook' ? 'Four quarters, one starting point.' : route === 'risk' ? 'Licensed market data unavailable' : 'Download source-traceable JSON')
      if (route === 'capital') await expect(page.locator('main')).not.toContainText('Illustrative Data — UI Preview')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      expect(errors).toEqual([])
      if (route !== 'risk') {
        expect(await page.locator('.recharts-surface').count()).toBeGreaterThan(0)
        const svgWidth = await page.locator('.recharts-surface').first().evaluate(node => node.getBoundingClientRect().width)
        expect(svgWidth).toBeGreaterThan(150)
      }
      await page.screenshot({ path: `artifacts/${route}-${width}.png`, fullPage: true })
      await page.reload()
      await expect(page.locator('h1')).toBeVisible()
      expect(await page.locator('nav [aria-current="page"]').getAttribute('href')).toBe(`#/${route}`)
    })
  }
}

test('navigation, native modal, keyboard sliders and deterministic resets', async ({ page }) => {
  await page.goto('./#/capital')
  const sources = page.getByRole('button', { name: /Data & methodology/ })
  await sources.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(sources).toBeFocused()
  await page.getByRole('link', { name: 'Market Risk', exact: true }).click()
  const nvda = page.getByRole('slider', { name: 'NVDA weight', exact: true })
  await nvda.focus()
  await page.keyboard.press('End')
  await expect(nvda).toHaveValue('100')
  await expect(page.getByLabel('SPY weight', { exact: true })).toHaveText('0%')
  await expect(page.getByTestId('allocation-total')).toHaveText('100%')
  await page.getByRole('button', { name: 'Reset allocation' }).click()
  await expect(nvda).toHaveValue('30')
  await page.getByRole('link', { name: 'Outlook', exact: true }).click()
  await page.getByRole('button', { name: 'Bull', exact: true }).click()
  const growth = page.getByRole('slider', { name: 'Annual revenue growth', exact: true })
  await expect(growth).toHaveValue('45')
  await growth.focus()
  await page.keyboard.press('ArrowRight')
  await expect(growth).toHaveValue('46')
  await expect(page.locator('.scenario-context[role=status]')).toContainText('Custom assumptions')
  await page.getByRole('button', { name: 'Reset to Base case' }).click()
  await expect(growth).toHaveValue('20')
  await expect(page.getByRole('slider', { name: 'Free cash flow margin', exact: true })).toHaveValue('40')
  await expect(page.getByRole('slider', { name: 'Discount rate', exact: true })).toHaveValue('10')
  await expect(page.getByLabel('Projected Present value of FCF')).toContainText('$')
})

test('real financial data, company toggles, ratios, source evidence and reduced motion', async ({ page }) => {
  await page.goto('./#/capital')
  await page.getByRole('button', { name: 'Explain Cash-flow metrics' }).click()
  await expect(page.getByRole('note', { name: 'Cash-flow metrics' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('note', { name: 'Cash-flow metrics' })).not.toBeVisible()
  const microsoft = page.getByRole('group', { name: 'Visible chart series' }).getByRole('button', { name: /Microsoft/ })
  await microsoft.click()
  await expect(microsoft).toHaveAttribute('aria-pressed', 'false')
  await page.getByText('View chart values as a table').first().click()
  await expect(page.getByRole('table').first()).toBeVisible()
  await page.getByRole('button', { name: 'CapEx / Revenue', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Ratios are calculated from matched quarterly inputs')
  await page.getByText('Financial records & original source evidence').click()
  await expect(page.locator('.evidence-table')).toBeVisible()
  await page.locator('.evidence-table summary').first().click()
  await expect(page.locator('.evidence-table details').first()).toContainText('us-gaap:')
  expect(await page.getByRole('button', { name: '1Y', exact: true }).evaluate(node => getComputedStyle(node).transitionDuration)).toBe('0s')
})

test('Capital Flow reports unavailable data when JSON cannot be loaded', async ({ page }) => {
  await page.route('**/data/financials.json', route => route.fulfill({ status: 503, body: 'unavailable' }))
  await page.goto('./#/capital')
  await expect(page.getByRole('alert')).toContainText('HTTP 503')
  await expect(page.locator('main')).not.toContainText('Illustrative Data — UI Preview')
})

test('malformed HTTP 200 metadata shows an error and keeps the application usable', async ({ page }) => {
  const invalid = structuredClone(snapshot)
  invalid.source_observations[0].source_tag = { invalid: true }
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/data/financials.json', route => route.fulfill({ json: invalid }))
  await page.goto('./#/capital')
  await expect(page.getByRole('alert')).toContainText('source metadata is invalid')
  await expect(page.locator('main')).toBeVisible()
  await page.getByRole('link', { name: 'Outlook', exact: true }).click()
  await expect(page.locator('h1')).toHaveText('What happens next?')
  expect(errors).toEqual([])
})

test('numeric drafts support sequential negative entry, empty text, commit and reset', async ({ page }) => {
  await page.goto('./#/outlook')
  const input = page.getByRole('spinbutton', { name: 'Annual revenue growth value' })
  const range = page.getByRole('slider', { name: 'Annual revenue growth', exact: true })
  await input.focus()
  await input.press('Tab')
  await expect(page.locator('.scenario-context[role=status]')).toContainText('Base assumptions')
  await input.click()
  await input.press('ControlOrMeta+A')
  await input.pressSequentially('-')
  await expect(range).toHaveValue('20')
  await input.pressSequentially('15')
  await expect(input).toHaveValue('-15')
  await input.press('Enter')
  await expect(range).toHaveValue('-15')
  await input.fill('')
  await expect(input).toHaveValue('')
  await input.press('Tab')
  await expect(input).toHaveValue('-15')
  await input.fill('500')
  await input.press('Tab')
  await expect(input).toHaveValue('100')
  await input.fill('-20')
  await input.press('Escape')
  await expect(input).toHaveValue('100')
  await page.getByRole('button', { name: 'Bull', exact: true }).click()
  await expect(input).toHaveValue('45')
  await page.getByRole('button', { name: 'Reset to Base case' }).click()
  await expect(input).toHaveValue('20')
  await page.getByRole('link', { name: 'Market Risk', exact: true }).click()
  await page.getByRole('spinbutton', { name: 'NVDA weight value' }).fill('95')
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('allocation-total')).toHaveText('100%')
  await expect(page.getByRole('spinbutton', { name: 'SOXX weight value' })).toHaveValue('5')
})

test('incomplete stack is labeled and retains individual reported values', async ({ page }) => {
  const incomplete = structuredClone(snapshot)
  const end = incomplete.coverage.MSFT.through
  const capex = incomplete.records.find((r: { issuer: string; metric: string; period_end: string }) => r.issuer === 'MSFT' && r.metric === 'cash_capex' && r.period_end === end)
  capex.value = null
  capex.missing_reason = 'Unavailable in test response'
  const fcf = incomplete.records.find((r: { issuer: string; metric: string; period_end: string }) => r.issuer === 'MSFT' && r.metric === 'free_cash_flow' && r.period_end === end)
  fcf.value = null
  fcf.missing_reason = 'Cash CapEx unavailable in test response'
  await page.route('**/data/financials.json', route => route.fulfill({ json: incomplete }))
  await page.goto('./#/capital')
  const panel = page.locator('.chart-panel').first()
  await expect(panel.getByRole('note')).toContainText(`${end} (missing Microsoft)`)
  await panel.getByText('View chart values as a table').click()
  const row = panel.getByRole('row').filter({ has: page.getByRole('rowheader', { name: end }) })
  await expect(row.getByRole('cell').first()).toHaveText('N/A')
  await expect(row.getByRole('cell').nth(1)).not.toHaveText('N/A')
})

test('publication asset gate detects a broken repository base path', async ({ page }) => {
  await page.route('**/AI_Money_Flow/', async route => {
    const response = await route.fetch()
    const html = (await response.text()).replaceAll('/AI_Money_Flow/assets/', '/broken/assets/')
    await route.fulfill({ response, body: html })
  })
  await page.goto('./')
  await expect(assertPublishedAssets(page)).rejects.toThrow('asset must use the Pages repository subpath')
})

test('Outlook recalculates all controls, chart, sensitivity and reset without new requests', async ({ page }) => {
  let requests = 0
  page.on('request', req => { if (req.url().includes('/data/')) requests++ })
  await page.goto('./#/outlook')
  const revenue = page.getByLabel('Projected Revenue', { exact: true })
  const fcf = page.getByLabel('Projected Free cash flow', { exact: true })
  const pv = page.getByLabel('Projected Present value of FCF', { exact: true })
  await expect(revenue).toContainText('$')
  await expect(page.getByRole('region', { name: 'Derived historical baseline' }).getByText(/Cash CapEx includes certain intangible/)).toBeVisible()
  const original = [await revenue.textContent(), await fcf.textContent(), await pv.textContent()]
  const baselineRequests = requests
  await expect(page.locator('.scenario-visual .recharts-surface')).toBeVisible()
  const line = page.locator('.scenario-visual .recharts-line-curve').first()
  const initialPath = await line.getAttribute('d')
  await page.getByRole('button', { name: 'Bull', exact: true }).click()
  await expect(revenue).not.toHaveText(original[0]!)
  await expect(line).not.toHaveAttribute('d', initialPath!)
  await page.getByRole('button', { name: 'Bear', exact: true }).click()
  await expect(revenue).not.toHaveText(original[0]!)
  await page.getByRole('button', { name: 'Reset to Base case' }).click()
  await expect(revenue).toHaveText(original[0]!)
  const margin = page.getByRole('slider', { name: 'Free cash flow margin', exact: true })
  await margin.focus(); await page.keyboard.press('Home')
  await expect(margin).toHaveValue('-20')
  await expect(fcf).toContainText('−$')
  await expect(pv).toContainText('−$')
  const discount = page.getByRole('spinbutton', { name: 'Discount rate value' })
  await discount.fill('12'); await discount.press('Enter')
  await expect(page.getByText(/Quarterly discount rate: 2.874%/)).toBeVisible()
  await page.getByText('View projected quarters and discount factors').click()
  await expect(page.getByRole('table').first()).toBeVisible()
  await page.getByText('Sensitivity: vary one assumption at a time').click()
  await expect(page.getByRole('table', { name: /Calculated local sensitivity/ })).toBeVisible()
  await page.getByText('Present value: convert the annual discount rate').click()
  await expect(page.getByText('rq = (1 + r)^(1/4) − 1', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Reset to Base case' }).click()
  await expect(pv).toHaveText(original[2]!)
  expect(requests).toBe(baselineRequests)
})

test('Outlook fails gracefully with no complete baseline or failed data load', async ({ page }) => {
  const missing = structuredClone(snapshot)
  for (const row of missing.records) if (row.issuer === 'NVDA' && ['cash_capex', 'free_cash_flow'].includes(row.metric)) {
    row.value = null; row.missing_reason = 'Unavailable in test response'
  }
  await page.route('**/data/financials.json', route => route.fulfill({ json: missing }))
  await page.goto('./#/outlook')
  await expect(page.getByRole('alert')).toContainText('No complete four-quarter NVIDIA baseline')
  await expect(page.getByLabel('Present value of FCF unavailable')).toHaveText('—')
  await page.unroute('**/data/financials.json')
  await page.route('**/data/financials.json', route => route.fulfill({ status: 503, body: 'unavailable' }))
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('HTTP 503')
  await expect(page.getByLabel('Revenue unavailable', { exact: true })).toHaveText('—')
})

test('Market Risk keeps production statistics unavailable while allocation and windows work', async ({ page }) => {
  const equityRequests: string[] = []
  page.on('request', request => { if (/\/data\/(?:prices|market|equity)/.test(request.url())) equityRequests.push(request.url()) })
  await page.goto('./#/risk')
  await expect(page.getByLabel('Annualized historical mean')).toHaveText('Unavailable')
  await expect(page.getByLabel('Historical portfolio Sharpe')).toHaveText('Unavailable')
  await expect(page.locator('main')).not.toContainText('Illustrative Data — Numerical Test Fixture')
  await expect(page.locator('.frontier-panel')).toContainText('Authorized data required')
  await expect(page.locator('.recharts-surface')).toHaveCount(0)
  const input = page.getByRole('spinbutton', { name: 'SOXX weight value' })
  await input.fill('95'); await input.press('Enter')
  await expect(page.getByRole('slider', { name: 'SOXX weight', exact: true })).toHaveValue('95')
  await expect(page.getByTestId('allocation-total')).toHaveText('100%')
  await page.getByRole('button', { name: '1Y', exact: true }).click()
  await expect(page.getByText(/1Y requested/)).toBeVisible()
  await expect(page.getByLabel('Annualized volatility')).toHaveText('Unavailable')
  await page.getByText('Efficient frontier and maximum Sharpe').click()
  await expect(page.getByText(/exact three-asset solver checks vertices/)).toBeVisible()
  await page.getByRole('button', { name: 'Reset allocation' }).click()
  await expect(input).toHaveValue('30')
  await expect(page.getByLabel('SPY weight', { exact: true })).toHaveText('40%')
  expect(equityRequests).toEqual([])
})

test('source checks, reporting periods and successful publication stay distinct', async ({ page }) => {
  const status = JSON.parse(readFileSync('public/data/status.json','utf8'))
  await page.route('**/data/publication.json', route => route.fulfill({ json: { schema_version:1,repository:'StarvingBaby/AI_Money_Flow',run_id:'123' } }))
  await page.route('https://api.github.com/repos/StarvingBaby/AI_Money_Flow/actions/runs/123', route => route.fulfill({ json: { status:'completed',conclusion:'success',updated_at:'2026-11-27T12:00:00Z' } }))
  await page.goto('./#/capital')
  await page.getByRole('button', { name:'Data & methodology',exact:true }).click()
  await expect(page.getByRole('dialog')).toContainText(`Latest FRED observation${status.fred.latest_observation_date}`)
  await expect(page.getByRole('dialog')).toContainText('release completion): 2026-11-27T12:00:00Z')
  await expect(page.getByRole('dialog')).toContainText(status.nvidia_data_center.manual_verified_at)
  await page.route('https://api.github.com/repos/StarvingBaby/AI_Money_Flow/actions/runs/123', route => route.fulfill({ json: { status:'completed',conclusion:'failure',updated_at:'2026-11-27T12:00:00Z' } }))
  await page.reload()
  await page.getByRole('button', { name:'Data & methodology',exact:true }).click()
  await expect(page.getByRole('dialog')).toContainText('Not confirmed')
})

test('malformed source status cannot blank the financial application', async ({ page }) => {
  await page.route('**/data/status.json', route => route.fulfill({ json:{ schema_version:1,sec:null } }))
  await page.goto('./#/capital')
  await expect(page.locator('main')).toContainText('Download source-traceable JSON')
  await page.getByRole('button', { name:'Data & methodology',exact:true }).click()
  await expect(page.getByRole('dialog')).toContainText('Source status metadata is invalid')
})

for (const width of [375, 768, 1440]) {
  test(`Research lenses preserve selections and disclose comparison periods at ${width}px`, async ({ page }) => {
    await page.setViewportSize({width,height:1000})
    let financialRequests = 0
    page.on('request',request => { if (request.url().endsWith('/data/financials.json')) financialRequests++ })
    await page.goto('./#/capital')
    await expect(page.getByTestId('research-observation')).toContainText('cash CapEx was')
    const lens = page.getByRole('group',{name:'Research Lens',exact:true})
    const coverage = lens.getByRole('button',{name:'Cash Flow Coverage',exact:true})
    await coverage.focus(); await page.keyboard.press('Enter')
    await expect(coverage).toHaveAttribute('aria-pressed','true')
    await expect(page.getByTestId('research-observation')).toContainText('lowest OCF / CapEx coverage')
    await page.getByRole('button',{name:'FCF Margin',exact:true}).click()
    await page.getByRole('button',{name:'1Y',exact:true}).click()
    await page.getByRole('group',{name:'Visible chart series'}).getByRole('button',{name:/Meta/}).click()
    await lens.getByRole('button',{name:'Growth Comparison',exact:true}).click()
    await expect(page.getByTestId('growth-baseline')).toContainText('Each index uses its own baseline amount = 100')
    await expect(page.getByRole('region',{name:'Indexed growth comparison'})).toContainText('2 of 3 tracked funding companies selected')
    const modes = page.getByRole('group',{name:'Growth comparison view'})
    for (const mode of ['Absolute Values','Indexed Growth (Base = 100)','YoY Growth (%)']) {
      await modes.getByRole('button',{name:mode,exact:true}).click()
      await expect(modes.getByRole('button',{name:mode,exact:true})).toHaveAttribute('aria-pressed','true')
    }
    await page.getByText('Inspect calendar alignment & source periods',{exact:true}).click()
    await expect(page.getByRole('table',{name:/Actual reporting periods behind calendar anchors/})).toBeVisible()
    if (width === 375) {
      const scroll = page.getByRole('region',{name:'Reporting-period alignment table; scroll horizontally'})
      await scroll.focus(); await page.keyboard.press('ArrowRight')
      await expect.poll(() => scroll.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.evaluate(() => window.scrollTo(0,0))
    await page.screenshot({path:`artifacts/research-growth-${width}.png`,fullPage:true})
    await coverage.click()
    await expect(page.getByRole('button',{name:'FCF Margin',exact:true})).toHaveAttribute('aria-pressed','true')
    await expect(page.getByRole('button',{name:'1Y',exact:true})).toHaveAttribute('aria-pressed','true')
    expect(financialRequests).toBe(1)
  })
}

test('growth comparison marks missing cohort periods without filling them', async ({ page }) => {
  const missing = structuredClone(snapshot)
  for (const row of missing.records) if (row.issuer==='META' && row.period_end==='2025-06-30' && ['cash_capex','free_cash_flow'].includes(row.metric)) { row.value=null; row.missing_reason='Missing observation in browser test' }
  await page.route('**/data/financials.json', route => route.fulfill({json:missing}))
  await page.goto('./#/capital')
  await page.getByRole('group',{name:'Research Lens',exact:true}).getByRole('button',{name:'Growth Comparison',exact:true}).click()
  const comparison = page.getByRole('region',{name:'Indexed growth comparison'})
  await expect(comparison).toContainText('Incomplete or incompatible pairs — both plotted values withheld: 2025-06-30')
  await comparison.getByText('View chart values as a table',{exact:true}).click()
  const row = page.getByRole('table',{name:/Investment and supplier growth/}).getByRole('row').filter({hasText:'2025-06-30'})
  await expect(row).toContainText('N/A')
  await expect(row.getByRole('cell')).toHaveCount(2)
  await expect(row.getByRole('cell').first()).toHaveText('N/A')
  await expect(row.getByRole('cell').last()).toHaveText('N/A')
})

test('refreshing with missing revenue invalidates the dependent ranking', async ({ page }) => {
  await page.goto('./#/capital')
  await page.getByRole('button',{name:'CapEx / Revenue',exact:true}).click()
  await expect(page.getByTestId('research-observation')).toContainText('has the highest')
  const missing = structuredClone(snapshot)
  const latest = missing.coverage.META.through
  const row = missing.records.find((r: {issuer:string;metric:string;period_end:string}) => r.issuer==='META' && r.metric==='revenue' && r.period_end===latest)!
  row.value=null; row.missing_reason='Revenue unavailable in a refreshed test response'
  await page.route('**/data/financials.json', route => route.fulfill({json:missing}))
  await page.reload()
  await page.getByRole('button',{name:'CapEx / Revenue',exact:true}).click()
  await expect(page.getByTestId('research-observation')).toContainText('comparison is withheld')
  await expect(page.getByTestId('research-observation')).not.toContainText('has the highest')
})
