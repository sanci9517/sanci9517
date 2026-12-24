"""Meaningful negative cases for the plan gate; never accesses network or D1."""
from pathlib import Path
import json
import shutil
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from plan_contract import cursor, validate, MASTER, TRACE, REFERENCE, ACCEPTANCE, validate_reference, validate_acceptance, catalog


class PlanContractTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        for name in [MASTER, TRACE, REFERENCE, ACCEPTANCE, *[f'docs/creator-master/part-{i:02d}-of-12.md' for i in range(1,13)]]:
            dest = self.root / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / name, dest)
        acceptance = json.loads((self.root / ACCEPTANCE).read_text())
        for row in acceptance['features']:
            if row['status'] == 'VERIFIED':
                for field in ('positive_test', 'negative_test', 'release_evidence'):
                    name = row['verification'][field]
                    dest = self.root / name
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(ROOT / name, dest)
        data = self.data()
        for row in data['features']:
            for name in row['implementation'] + row['test_candidates']:
                dest = self.root / name
                if not dest.exists():
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(ROOT / name, dest)

    def data(self):
        return json.loads((self.root / TRACE).read_text())

    def write_data(self, data):
        (self.root / TRACE).write_text(json.dumps(data))

    def current_next_block(self):
        return cursor(self.root)['next']

    def test_original_master_is_preserved_byte_for_byte(self):
        text = (self.root / MASTER).read_text(encoding='utf-8')
        validate_reference(self.root, text)
        self.assertIn('## AKTUÁLIS VÉGREHAJTÁSI ÁLLAPOT', text)
        self.assertIn('creator-master/part-12-of-12.md', text)
        self.assertIn('77.44.7.D', text)
        # The byte-for-byte reference hash is the integrity gate; this coarse
        # ceiling only guards against accidental unbounded expansion.
        # The maintained execution summary may grow as new release evidence
        # is indexed. Keep a generous finite ceiling without blocking a normal
        # dated evidence entry.
        self.assertLess((self.root / MASTER).stat().st_size, 64_000)

    def test_truncated_or_modified_reference_fails(self):
        p = self.root / REFERENCE
        original = p.read_bytes()
        for data in (original[:1000], b'X' + original[1:]):
            p.write_bytes(data)
            with self.assertRaisesRegex(ValueError, 'byte/hash mismatch'):
                validate_reference(self.root, (self.root / MASTER).read_text())

    def test_unlinked_reference_fails(self):
        with self.assertRaisesRegex(ValueError, 'unlinked'):
            validate_reference(self.root, 'no reference')

    def test_acceptance_register_rejects_missing_id_and_unproven_claim(self):
        p = self.root / ACCEPTANCE
        data = json.loads(p.read_text())
        data['features'][0]['status'] = 'VERIFIED'
        data['features'][0]['evidence'] = []
        p.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, 'requires evidence'):
            validate_acceptance(self.root, catalog(self.root))
        data['features'].pop()
        p.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, 'each of the 396'):
            validate_acceptance(self.root, catalog(self.root))

    def test_verified_claim_needs_exact_sha_and_real_evidence_files(self):
        p = self.root / ACCEPTANCE
        data = json.loads(p.read_text())
        row = data['features'][0]
        row.update(status='VERIFIED', evidence=['claimed'])
        p.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, 'exact source SHA'):
            validate_acceptance(self.root, catalog(self.root))
        row['verification'] = dict(source_sha='a'*40, positive_test='docs/evidence/test-positive.json',
                                   negative_test='docs/evidence/test-negative.json',
                                   release_evidence='docs/evidence/test-release.json', release_kind='PRODUCTION')
        p.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, 'existing independent'):
            validate_acceptance(self.root, catalog(self.root))
        for field in ('positive_test', 'negative_test', 'release_evidence'):
            (self.root / row['verification'][field]).write_text('{}')
        validate_acceptance(self.root, catalog(self.root))
        row['verification']['release_kind'] = 'NON_RUNTIME'
        p.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, 'justification'):
            validate_acceptance(self.root, catalog(self.root))
        row['verification']['release_kind'] = 'PRODUCTION'
        row['verification']['positive_test'] = ACCEPTANCE
        p.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, 'independent'):
            validate_acceptance(self.root, catalog(self.root))

    def test_external_blocker_needs_actionable_reason(self):
        p = self.root / ACCEPTANCE
        data = json.loads(p.read_text())
        row = data['features'][0]
        row.update(status='EXTERNAL_BLOCKER', evidence=['provider rejected operation'])
        p.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, 'unblock condition'):
            validate_acceptance(self.root, catalog(self.root))
        row.update(blocker_reason='Provider rejected required scope', unblock_condition='Provider approves required scope')
        p.write_text(json.dumps(data))
        validate_acceptance(self.root, catalog(self.root))

    def test_d_batches_reuse_hash_bound_evidence_before_repeating_audits(self):
        text = (self.root / MASTER).read_text(encoding='utf-8')
        marker = '**77.44.7.D ismétlésmentes batch-végrehajtása (2026-11-23):**'
        self.assertEqual(text.count(marker), 1)
        section = text.split(marker, 1)[1].split('\n- **Következő aktív munka:**', 1)[0]
        self.assertIn('feature-traceability.json', section)
        self.assertIn('hashével', section)
        self.assertIn('nem ismétlünk', section)
        self.assertIn('nem átfedő fájlmódosítási területeken', section)
        self.assertIn('nem öröklődik belőle', section)

    def test_parallel_editor_policy_is_one_extension_of_the_existing_batch_rule(self):
        text = (self.root / MASTER).read_text(encoding='utf-8')
        marker = '**77.44.7.D ismétlésmentes batch-végrehajtása (2026-11-23):**'
        self.assertEqual(text.count(marker), 1)
        section = text.split(marker, 1)[1].split('\n- **Következő aktív munka:**', 1)[0]
        for phrase in [
            '2026-11-26-tól ez a szabály az Editor teljes A–F és D-01–D-07 munkájára is érvényes',
            'a kizárólagos írási fájlkört és a bizonyíték útját',
            'nem átfedő fájlmódosítási területeken',
            'egyetlen integrált forrásállapotból, sorrendben',
            'nem indítunk redundáns teljes CI-rerunt',
            'a részbatch státusza nem öröklődik belőle',
        ]:
            self.assertIn(phrase, section)
        self.assertNotIn('77.44.7.D párhuzamos, ismétlésmentes Editor-végrehajtás', text)

    def test_valid_contract_does_not_certify_functionality(self):
        report = validate(self.root)
        self.assertEqual(report['feature_count'], 396)
        self.assertEqual(report['functional_acceptance'], 'NOT_CERTIFIED')

    def test_edt038_traceability_names_node_clipboard_runtime_and_browser_regression(self):
        feature = next(row for row in self.data()['features'] if row['id'] == 'EDT-038')
        self.assertIn('public/editor-v2/core/node-clipboard.js', feature['implementation'])
        self.assertIn('public/editor-v2/core/commands.js', feature['implementation'])
        self.assertIn('tests/browser/editor-node-clipboard.test.js', feature['test_candidates'])

    def test_missing_split_chapter_fails(self):
        (self.root / 'docs/creator-master/part-12-of-12.md').unlink()
        with self.assertRaisesRegex(ValueError, 'Missing or empty'): validate(self.root)

    def test_unlinked_split_chapter_fails(self):
        p=self.root/MASTER;p.write_text(p.read_text().replace('creator-master/part-12-of-12.md','missing.md'))
        with self.assertRaisesRegex(ValueError,'does not link'):validate(self.root)

    def test_two_current_states_fail(self):
        p=self.root/MASTER;p.write_text(p.read_text()+'\n## AKTUÁLIS VÉGREHAJTÁSI ÁLLAPOT — duplicate\n')
        with self.assertRaisesRegex(ValueError,'Multiple'):validate(self.root)

    def test_stale_historical_cursor_cannot_be_current(self):
        p=self.root/MASTER
        current=self.current_next_block()
        p.write_text(p.read_text().replace(
            f'**Egyetlen következő blokk:** `{current}`',
            '**Egyetlen következő blokk:** `63.50.92`',
            1,
        ))
        with self.assertRaisesRegex(ValueError,'outside'):validate(self.root)

    def test_nonexistent_next_block_fails(self):
        p=self.root/MASTER
        current=self.current_next_block()
        p.write_text(p.read_text().replace(
            f'**Egyetlen következő blokk:** `{current}`',
            '**Egyetlen következő blokk:** `' + self.current_next_block().rsplit('.',1)[0] + '.Z`',
            1,
        ))
        with self.assertRaisesRegex(ValueError,'declared OPEN'):validate(self.root)

    def test_duplicate_catalog_id_fails(self):
        p=self.root/'docs/creator-master/part-01-of-12.md';p.write_text(p.read_text().replace('- ADM-002:','- ADM-001:',1))
        with self.assertRaisesRegex(ValueError,'396 unique'):validate(self.root)

    def test_missing_or_duplicate_mapping_fails(self):
        for duplicate in (False,True):
            data=self.data()
            if duplicate:data['features'][-1]=data['features'][0]
            else:data['features'].pop()
            self.write_data(data)
            with self.assertRaisesRegex(ValueError,'each of the 396'):validate(self.root)
            shutil.copyfile(ROOT/TRACE,self.root/TRACE)

    def test_stale_title_fails(self):
        data=self.data();data['features'][0]['title']='stale';self.write_data(data)
        with self.assertRaisesRegex(ValueError,'Stale traceability'):validate(self.root)

    def test_missing_implementation_fails(self):
        data=self.data();name=data['features'][0]['implementation'][0];(self.root/name).unlink()
        with self.assertRaisesRegex(ValueError,'Missing implementation'):validate(self.root)

    def test_changed_source_requires_mapping_review(self):
        data=self.data();path=self.root/data['features'][0]['implementation'][0];path.write_text('changed source')
        with self.assertRaisesRegex(ValueError,'Stale source fingerprint'):validate(self.root)

    def test_wrong_contract_line_fails(self):
        data=self.data();data['features'][0]['contract_source']['line']=1;self.write_data(data)
        with self.assertRaisesRegex(ValueError,'Contract source mismatch'):validate(self.root)

    def test_inventory_must_not_forge_acceptance_or_completion(self):
        for field,value in [('acceptance','PASS'),('source_status','COMPLETE')]:
            data=self.data();data['features'][0][field]=value;self.write_data(data)
            with self.assertRaises(ValueError):validate(self.root)
            shutil.copyfile(ROOT/TRACE,self.root/TRACE)


if __name__ == '__main__': unittest.main()
