export interface ChartRow { date: string; [key: string]: string | number | null }

// Keep source rows intact for the evidence table; suppress incomplete totals.
export function prepareStack(rows: ChartRow[], keys: string[]) {
  const incomplete = rows.filter(row => keys.some(key => typeof row[key] !== 'number'))
  const dates = new Set(incomplete.map(row => row.date))
  return {
    rows: rows.map(row => dates.has(row.date) ? { ...row, ...Object.fromEntries(keys.map(key => [key, null])) } : row),
    incomplete: incomplete.map(row => ({ date: row.date, missing: keys.filter(key => typeof row[key] !== 'number') })),
  }
}
