// SYNTHETIC DRAWING FIXTURES ONLY. Not observations, financial estimates, or models.
// Deliberately use fictional period labels and arbitrary preview units.
// Never move these values into public/data or feed them to research commentary.
export const previewRows = [
  [12, 8, 6, 10], [16, 11, 8, 14], [14, 13, 10, 12], [20, 12, 11, 18],
  [19, 16, 12, 16], [23, 18, 14, 22], [27, 16, 17, 24], [25, 21, 16, 20],
  [30, 23, 20, 29], [28, 25, 18, 26], [34, 22, 22, 33], [32, 28, 25, 30],
].map(([Microsoft, Alphabet, Meta, NVIDIA], i) => ({
  period: `P${i + 1}`, Microsoft, Alphabet, Meta, NVIDIA,
  NVDA: NVIDIA + 20, SOXX: Alphabet + 18, SPY: Meta + 15,
}))

export { companyColors } from '../lib/companyColors'
