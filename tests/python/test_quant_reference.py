"""Independent exact-fraction/Decimal references; never exports market data."""
import json
import unittest
from decimal import Decimal, localcontext
from fractions import Fraction as F
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class QuantReferenceTests(unittest.TestCase):
    def test_sample_covariance_sharpe_and_capm_reference(self):
        g = json.loads((ROOT / "tests/fixtures/quant_golden.json").read_text())
        columns = [[F(str(v)) for v in c] for c in g["columns"]]
        rf = [F(str(v)) for v in g["risk_free"]]
        mean = lambda a: sum(a) / len(a)
        cov = lambda a, b: sum((x-mean(a))*(y-mean(b)) for x,y in zip(a,b))/(len(a)-1)
        with localcontext() as ctx:
            ctx.prec = 45
            dec = lambda value: Decimal(value.numerator) / Decimal(value.denominator)
            for i, a in enumerate(columns):
                self.assertLess(abs(dec(mean(a))-Decimal(g["sample_means"][i])), Decimal('1e-40'))
                for j, b in enumerate(columns):
                    self.assertLess(abs(dec(cov(a,b))-Decimal(g["sample_covariance"][i][j])), Decimal('1e-40'))
            excess = [[v-r for v,r in zip(a,rf)] for a in columns]
            sharpe = dec(mean(excess[0])) * 252 / (dec(cov(columns[0],columns[0]))*252).sqrt()
            self.assertLess(abs(sharpe-Decimal(g["asset0_sharpe"])),Decimal('1e-40'))
            beta = cov(excess[2],excess[1])/cov(excess[1],excess[1])
            alpha = mean(excess[2])-beta*mean(excess[1])
            self.assertLess(abs(dec(beta)-Decimal(g["capm_asset2_vs_asset1"]["beta"])),Decimal('1e-40'))
            self.assertLess(abs(dec(alpha)*252-Decimal(g["capm_asset2_vs_asset1"]["annual_alpha"])),Decimal('1e-40'))

    def test_diagonal_optimizer_reference_comes_from_analytic_weights(self):
        g = json.loads((ROOT / "tests/fixtures/quant_golden.json").read_text())["diagonal_optimizer"]
        variances = [F('0.04'),F('0.09'),F('0.16')]
        excess = [F('0.08'),F('0.18'),F('0.28')]
        inverse = [1/v for v in variances]
        tangent = [m/v for m,v in zip(excess,variances)]
        with localcontext() as ctx:
            ctx.prec = 45
            dec = lambda value: Decimal(value.numerator)/Decimal(value.denominator)
            for observed, expected in zip(g['gmv_weights'], [v/sum(inverse) for v in inverse]):
                self.assertLess(abs(Decimal(observed)-dec(expected)),Decimal('1e-40'))
            for observed, expected in zip(g['maximum_sharpe_weights'], [v/sum(tangent) for v in tangent]):
                self.assertLess(abs(Decimal(observed)-dec(expected)),Decimal('1e-40'))
            self.assertLess(abs(Decimal(g['maximum_sharpe'])-dec(sum(m*m/v for m,v in zip(excess,variances))).sqrt()),Decimal('1e-40'))


if __name__ == '__main__':
    unittest.main()
