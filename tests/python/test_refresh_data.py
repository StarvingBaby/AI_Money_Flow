"""Offline refresh/rollback tests; modified snapshots are temporary test inputs."""
import copy
import json
import os
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

from scripts.normalize_financials import DataError
from scripts.refresh_data import ROOT, commit_files, encode, reconcile_financials, reconcile_rates, refresh, safe_error
from scripts.rates import version
from scripts.publication import commit, stamp

FINANCIALS = json.loads((ROOT / 'public/data/financials.json').read_text())
RATES = json.loads((ROOT / 'public/data/rates.json').read_text())
NOW = datetime.fromisoformat(max(FINANCIALS['generated_at'], RATES['generated_at'])) + timedelta(hours=1)


def candidates():
    f, r = copy.deepcopy(FINANCIALS), copy.deepcopy(RATES)
    checked = NOW.isoformat()
    f.update(as_of=NOW.date().isoformat(), generated_at=checked, last_successful_update=checked)
    for row in f['source_observations']:
        row['retrieved_at'] = checked
    for row in f['records']:
        if row['metric'] != 'data_center_revenue':
            row['retrieved_at'] = checked
    r.update(generated_at=checked, last_successful_update=checked)
    r['source']['retrieved_at'] = checked
    return f, r


class RefreshTests(unittest.TestCase):
    def run_refresh(self, *, failure=None, new_rate=False, invalid=False, regression=False):
        f, r = candidates()
        if new_rate:
            row = next(row for row in r['observations'] if row['yield_percent'] is None)
            row.update(yield_percent=4.0, original_value='4.00', status='reported', missing_reason=None)
            r['dataset_version'] = version(r)
        if invalid:
            f['records'][0]['currency'] = 'EUR'
        if regression:
            row = next(row for row in f['records'] if row['metric'] == 'revenue' and row['value'] is not None)
            row.update(value=None, missing_reason='Missing in candidate')
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder)
            (output/'financials.json').write_bytes(encode(FINANCIALS))
            (output/'rates.json').write_bytes(encode(RATES))
            before = {p.name: p.read_bytes() for p in output.iterdir()}
            with patch('scripts.refresh_data.download_json', side_effect=OSError('SEC network down') if failure == 'SEC' else None, return_value={'sha256':'a'*64}), patch('scripts.refresh_data.build_dataset', return_value=f), patch('scripts.refresh_data.fetch_rates', side_effect=OSError('FRED network down') if failure == 'FRED' else None, return_value={'sha256':'b'*64}), patch('scripts.refresh_data.build_rates', return_value=r):
                if failure or invalid or regression:
                    with self.assertRaises((OSError, DataError)):
                        refresh(output, now=NOW)
                    self.assertEqual(before, {p.name:p.read_bytes() for p in output.iterdir()})
                else:
                    result = refresh(output, now=NOW)
                    self.assertTrue((output/'status.json').exists())
                    self.assertEqual(json.loads((output/'financials.json').read_text()), FINANCIALS)
                    if not new_rate:
                        self.assertEqual((output/'rates.json').read_bytes(), before['rates.json'])
                        self.assertEqual(result['changed_datasets'], [])
                    else:
                        self.assertEqual(result['changed_datasets'], ['rates.json'])
                    status = json.loads((output/'status.json').read_text())
                    self.assertEqual(status['sec']['checked_at'], NOW.isoformat(timespec='seconds'))
                    self.assertNotIn('published_at', status)

    def test_success_new_valid_data(self):
        self.run_refresh(new_rate=True)

    def test_success_unchanged_preserves_dataset_bytes_and_retrieval_dates(self):
        self.run_refresh()

    def test_sec_failure_retains_both_datasets(self):
        self.run_refresh(failure='SEC')

    def test_fred_failure_retains_both_datasets(self):
        self.run_refresh(failure='FRED')

    def test_validation_failure_rolls_back(self):
        self.run_refresh(invalid=True)

    def test_historical_non_null_to_null_rejected(self):
        self.run_refresh(regression=True)

    def test_malformed_sec_response_is_not_a_success(self):
        from scripts.refresh_financials import build_dataset
        configs = json.loads((ROOT/'scripts/config/issuers.json').read_text())
        envelopes = {issuer: {'data':{},'retrieved_at':NOW.isoformat()} for issuer in configs}
        with self.assertRaises(DataError):
            build_dataset(envelopes, configs, ROOT/'data/manual/nvidia_data_center.csv', ROOT/'data/manual/reconciliations.json', '2021-01-01', NOW.date().isoformat())

    def test_compatible_later_revision_logs_old_and_new_evidence(self):
        candidate, _ = candidates()
        row = next(r for r in candidate['records'] if r['metric']=='revenue' and r['value'] is not None)
        old = copy.deepcopy(row)
        row['value'] += 100
        row['filed_at'] = NOW.date().isoformat()
        result, log = reconcile_financials(FINANCIALS, candidate, NOW.isoformat())
        self.assertEqual(log[0]['old_value'], old['value'])
        self.assertEqual(log[0]['new_value'], old['value']+100)
        self.assertTrue(set(s['record_id'] for s in FINANCIALS['source_observations']).issubset(s['record_id'] for s in result['source_observations']))
        row['filed_at'] = old['filed_at']
        with self.assertRaises(DataError):
            reconcile_financials(FINANCIALS, candidate, NOW.isoformat())

    def test_source_id_collision_and_manual_edits_rejected(self):
        candidate, _ = candidates()
        candidate['source_observations'][0]['value'] += 1
        with self.assertRaises(DataError):
            reconcile_financials(FINANCIALS, candidate, NOW.isoformat())
        candidate, _ = candidates()
        next(r for r in candidate['records'] if r['metric']=='data_center_revenue' and r['value'] is not None)['value'] += 1
        with self.assertRaises(DataError):
            reconcile_financials(FINANCIALS, candidate, NOW.isoformat())

    def test_new_filing_revision_is_a_valid_publishable_dataset(self):
        from scripts.validate_data import validate_dataset
        candidate, _ = candidates()
        reconciled = {(r['issuer'],r['period_end']) for r in candidate['reconciliations']}
        row = next(r for r in candidate['records'] if r['metric']=='revenue' and r['provenance']=='reported' and r['value'] is not None and (r['issuer'],r['period_end']) not in reconciled)
        source = copy.deepcopy(next(s for s in candidate['source_observations'] if s['record_id']==row['component_ids'][0]))
        source.update(record_id=source['record_id']+'-revision', value=source['value']+100, filed_at=NOW.date().isoformat(), accession='test-newer-filing')
        source['original'].update(val=source['value'],filed=source['filed_at'])
        candidate['source_observations'].append(source)
        row.update(value=source['value'],filed_at=source['filed_at'],component_ids=[source['record_id']])
        final, log = reconcile_financials(FINANCIALS,candidate,NOW.isoformat())
        validate_dataset(final,now=NOW,allow_stale=True)
        self.assertEqual(len(log),1)
        self.assertEqual(log[0]['previous_component_ids'][0] in {s['record_id'] for s in final['source_observations']},True)

    def test_fred_revision_logged_and_withdrawal_rejected(self):
        _, candidate = candidates()
        row = next(r for r in candidate['observations'] if r['yield_percent'] is not None)
        row.update(yield_percent=4.99,original_value='4.99')
        _, log = reconcile_rates(RATES, candidate, NOW.isoformat())
        self.assertEqual(log[0]['current']['original_value'], '4.99')
        row.update(yield_percent=None,original_value='.')
        with self.assertRaises(DataError):
            reconcile_rates(RATES, candidate, NOW.isoformat())

    def test_disk_error_restores_all_previous_files(self):
        with tempfile.TemporaryDirectory() as folder:
            a,b = Path(folder)/'a.json', Path(folder)/'b.json'
            a.write_bytes(b'old-a'); b.write_bytes(b'old-b')
            replace = os.replace
            def fail_second(source, target):
                if target == b:
                    raise OSError('disk unavailable')
                return replace(source, target)
            with patch('scripts.refresh_data.os.replace', side_effect=fail_second), self.assertRaises(OSError):
                commit_files({a:b'new-a',b:b'new-b'})
            self.assertEqual(a.read_bytes(),b'old-a'); self.assertEqual(b.read_bytes(),b'old-b')


class WorkflowTests(unittest.TestCase):
    def test_failure_diagnostics_redact_contact_and_credentials(self):
        with patch.dict(os.environ, {'SEC_USER_AGENT':'test contact@example.org','FRED_API_KEY':'synthetic-test-key'}):
            result = safe_error(ValueError('test contact@example.org api_key=synthetic-test-key token=other-secret'))
            for private in ('contact@example.org','synthetic-test-key','other-secret'):
                self.assertNotIn(private,result)
            self.assertIn('ValueError',result)

    def test_refresh_calls_serial_deploy_without_recursive_push_dependency(self):
        refresh_yaml = (ROOT/'.github/workflows/refresh-data.yml').read_text()
        deploy = (ROOT/'.github/workflows/deploy.yml').read_text()
        self.assertIn("cron: '15 20 * * *'", refresh_yaml)
        self.assertIn('timezone: America/New_York', refresh_yaml)
        self.assertIn('workflow_dispatch:', refresh_yaml)
        self.assertIn('uses: ./.github/workflows/deploy.yml', refresh_yaml)
        self.assertNotIn('workflow_run:', deploy+refresh_yaml)
        self.assertIn('workflow_call:', deploy)
        self.assertEqual((deploy+refresh_yaml).count('group: github-pages'),1)
        self.assertIn('cancel-in-progress: false', deploy)
        self.assertLess(deploy.index('npm run test:browser'), deploy.index('python -m scripts.publication commit'))
        self.assertLess(deploy.index('python -m scripts.publication commit'), deploy.index('actions/upload-pages-artifact@'))
        self.assertIn('needs: build', deploy)
        self.assertIn('pages: write', deploy)
        self.assertIn('id-token: write', deploy)
        self.assertNotIn('FRED_API_KEY', refresh_yaml+deploy)
        self.assertNotIn('loganye.work', refresh_yaml+deploy)

    def test_token_push_is_fast_forward_only_and_credentials_not_in_arguments(self):
        with tempfile.TemporaryDirectory() as folder:
            with patch.dict(os.environ, {'REFRESH_DATA':'false','GH_RELEASE_TOKEN':'synthetic-secret','GITHUB_OUTPUT':str(Path(folder)/'out')}), patch('scripts.publication.git', return_value='a'*40), patch('scripts.publication.subprocess.run') as run:
                commit()
                args = run.call_args.args[0]
                self.assertEqual(args, ['git','push','origin','HEAD:refs/heads/master'])
                self.assertNotIn('synthetic-secret', str(args))
                self.assertNotIn('GH_RELEASE_TOKEN',run.call_args.kwargs['env'])


if __name__ == '__main__':
    unittest.main()
