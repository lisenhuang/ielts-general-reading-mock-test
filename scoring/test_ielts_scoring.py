"""Synthetic tests only; no model calls or private file reads."""
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch, Mock
import ielts_scoring as scoring


def raw():
    return {'tasks': [dict(task=i, criteria={k: 6 for k in scoring.CRITERIA},
        reasons={k: 'Synthetic feedback.' for k in scoring.CRITERIA},
        topFixes=['Add one detail.', 'Check grammar.', 'Clarify the position.'],
        underlength=False) for i in (1, 2)]}


class ScoringTests(unittest.TestCase):
    def test_rounding_counts_and_weighting(self):
        for value, expected in [(6.25, 6.5), (6.75, 7), (-2, 0), (12, 9)]:
            self.assertEqual(scoring.round_band(value), expected)
        for text, count in [('', 0), ('word ... 123 well-known', 3),
                            ('a\ufeffb', 2), ('a\x85b', 1), ('a\x1cb', 1), ('naïve café ٢', 3)]:
            self.assertEqual(scoring.word_count(text), count)
        data = raw()
        data['tasks'][1]['criteria'] = {k: 7 for k in scoring.CRITERIA}
        result = scoring.result_from(data, {'1': 'word ' * 150, '2': 'word ' * 249})
        self.assertEqual(result['overall'], 6.5)
        self.assertFalse(result['tasks'][0]['underlength'])
        self.assertTrue(result['tasks'][1]['underlength'])
        data['tasks'][0]['criteria'] = dict(task=20, coherence=-1, lexical=6.25, grammar=6.75)
        self.assertEqual(scoring.result_from(data, {'1': '', '2': ''})['tasks'][0]['criteria'],
                         dict(task=9, coherence=0, lexical=6.5, grammar=7))

    def test_strict_feedback_validation(self):
        for value in [True, None, float('nan'), float('inf'), '7']:
            data = raw()
            data['tasks'][0]['criteria']['task'] = value
            with self.assertRaises(ValueError):
                scoring.result_from(data, {'1': '', '2': ''})
        for key, value in [('topFixes', ['One']), ('underlength', 'false'), ('extra', True)]:
            data = raw()
            data['tasks'][0][key] = value
            with self.assertRaises(ValueError):
                scoring.result_from(data, {'1': '', '2': ''})

    def test_blank_bypasses_model(self):
        with patch.object(scoring.subprocess, 'Popen') as popen:
            result = scoring.score('c19-writing-1', {'1': '', '2': 'Few words'})
            popen.assert_not_called()
            self.assertEqual(result['overall'], 0)

    def test_model_timeout_kills_process_group(self):
        content = {'id': 'c19-writing-1', 'tasks': [dict(task=i, instructions=[], prompt=[], bullets=[], question=[], closing=[]) for i in (1, 2)]}
        proc = Mock(pid=123)
        proc.communicate.side_effect = [subprocess.TimeoutExpired('codex', 240), None]
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as directory, \
             patch.object(scoring, 'ROOT', Path(directory)), \
             patch.object(Path, 'read_text', return_value=json.dumps(content)), \
             patch.object(scoring.subprocess, 'Popen', return_value=proc) as popen, \
             patch.object(scoring.os, 'killpg') as kill:
            with self.assertRaises(TimeoutError):
                scoring.score('c19-writing-1', {'1': 'dummy ' * 15, '2': ''})
            kill.assert_called_once_with(123, scoring.signal.SIGKILL)
            self.assertNotIn('SCORING_SECRET', popen.call_args.kwargs['env'])
            self.assertTrue(popen.call_args.kwargs['start_new_session'])

    def test_bind_only_loopback_and_private_bridges(self):
        interfaces = [dict(ifname=name, addr_info=[dict(local=ip)]) for name, ip in
                      [('docker0', '172.17.0.1'), ('br-one', '172.18.0.1'), ('eth0', '203.0.113.4'), ('vpn', '172.20.0.1')]]
        with patch.object(scoring.subprocess, 'check_output', return_value=json.dumps(interfaces)), \
             patch.object(Path, 'is_dir', lambda p: p.parts[-2] in ('docker0', 'br-one')):
            self.assertEqual(scoring.bind_addresses(), ['127.0.0.1', '172.17.0.1', '172.18.0.1'])

    def test_job_expiry_keeps_running_work(self):
        with patch.object(scoring, 'JOBS', {'old': dict(status='done', created=0), 'active': dict(status='running', created=0), 'recent': dict(status='done', created=3999)}), \
             patch.object(scoring.time, 'monotonic', return_value=4000):
            scoring.clean_jobs()
            self.assertEqual(set(scoring.JOBS), {'active', 'recent'})


if __name__ == '__main__':
    unittest.main()
