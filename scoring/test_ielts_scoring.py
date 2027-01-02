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


def with_advice():
    data = raw()
    texts = {}
    for task, subject in zip(data['tasks'], ('shop', 'park')):
        first = f'The {subject} open late.'
        second = f'The {subject} is very good.'
        texts[str(task['task'])] = f'{first} {second}'
        task['advice'] = dict(
            weaknesses={k: dict(issue='Explain the impact.', quote=f'{subject} open') for k in scoring.CRITERIA},
            rewrites=[dict(original=first, improved=f'The {subject} opens late.', why='Singular subject.'),
                      dict(original=second, improved=f'The {subject} is excellent.', why='More precise adjective.')],
            vocabulary=[dict(original='open late', improved='opens late in the day'),
                        dict(original='very good', improved='excellent')],
            structure='Move the request into the first paragraph.',
            nextSteps=['Underline the main verb in each sentence.', 'Check subject agreement.'])
    data['advice'] = dict(priorities=['Explain the opening hours.', 'Check verbs.', 'Specify the benefits.'],
                          band7Gap='The vague descriptions need support and more precise vocabulary.')
    return data, texts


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
        self.assertEqual(result['model'], 'gpt-6.3-astra')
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

    def test_advice_is_optional_and_independent_of_bands(self):
        data, texts = with_advice()
        result = scoring.result_from(data, texts)
        legacy = scoring.result_from(raw(), texts)
        self.assertEqual(result.pop('advice'), data['advice'])
        for task, expected in zip(result['tasks'], data['tasks']):
            self.assertEqual(task.pop('advice'), expected['advice'])
        self.assertEqual(result['tasks'], legacy['tasks'])
        self.assertEqual(result['overall'], legacy['overall'])
        data['extra'] = False
        with self.assertRaises(ValueError):
            scoring.result_from(data, texts)

    def test_task_advice_requires_verbatim_evidence_from_the_correct_response(self):
        for mutate in [
            lambda a: a['weaknesses']['task'].update(quote='park open'),
            lambda a: a['weaknesses']['grammar'].update(quote='Shop open'),
            lambda a: a['weaknesses'].pop('coherence'),
            lambda a: a['rewrites'][0].update(original='The park open late.'),
            lambda a: a['rewrites'][0].update(improved='The shop open late.'),
            lambda a: a['rewrites'][0].update(why=' '),
            lambda a: a['vocabulary'][0].update(original='open  late'),
            lambda a: a['vocabulary'].pop(),
            lambda a: a.update(structure='x' * 501),
            lambda a: a.update(structure='\U0001f642' * 251),
            lambda a: a.update(structure='\ud800'),
            lambda a: a.update(nextSteps=[True, {}, 'Only one valid step.']),
            lambda a: a.update(nextSteps=['Repeated.', 'Repeated.']),
            lambda a: a.clear(),
        ]:
            data, texts = with_advice()
            mutate(data['tasks'][0]['advice'])
            result = scoring.result_from(data, texts)
            self.assertNotIn('advice', result['tasks'][0])
            self.assertEqual(result['tasks'][0]['band'], 6)
            self.assertEqual(result['tasks'][0]['reasons'], data['tasks'][0]['reasons'])
            self.assertEqual(result['tasks'][1]['advice'], data['tasks'][1]['advice'])
            self.assertEqual(result['advice'], data['advice'])

    def test_malformed_overall_advice_does_not_hide_task_advice(self):
        for bad in [None, False, [], {}, dict(band7Gap='Gap.', priorities=['Only one.']),
                    dict(band7Gap='x' * 501, priorities=['One', 'Two', 'Three'])]:
            data, texts = with_advice()
            data['advice'] = bad
            result = scoring.result_from(data, texts)
            self.assertNotIn('advice', result)
            self.assertEqual(result['overall'], 6)
            self.assertTrue(all('advice' in task for task in result['tasks']))

    def test_advice_projects_fields_limits_counts_and_drops_bad_entries(self):
        data, texts = with_advice()
        first = data['tasks'][0]['advice']
        first['rewrites'].insert(0, {'original': 'Made up.'})
        first['vocabulary'][0]['extra'] = 'Discard this'
        first['nextSteps'] += ['Third.', 'Fourth.']
        data['advice']['priorities'].append('Fourth.')
        data['advice']['band7Gap'] = '  Trim this.   '
        result = scoring.result_from(data, texts)
        cleaned = result['tasks'][0]['advice']
        self.assertEqual(len(cleaned['rewrites']), 2)
        self.assertNotIn('extra', cleaned['vocabulary'][0])
        self.assertEqual(cleaned['nextSteps'], first['nextSteps'][:3])
        self.assertEqual(result['advice']['priorities'], data['advice']['priorities'][:3])
        self.assertEqual(result['advice']['band7Gap'], 'Trim this.')

    def test_blank_bypasses_model(self):
        with patch.object(scoring.subprocess, 'Popen') as popen:
            result = scoring.score('c19-writing-1', {'1': '', '2': 'Few words'})
            popen.assert_not_called()
            self.assertEqual(result['overall'], 0)
            self.assertNotIn('advice', result)
            self.assertTrue(all('advice' not in task for task in result['tasks']))

    def test_ultra_model_invocation_and_timeout_kills_process_group(self):
        content = {'id': 'c19-writing-1', 'tasks': [dict(task=i, instructions=[], prompt=[], bullets=[], question=[], closing=[]) for i in (1, 2)]}
        proc = Mock(pid=123)
        proc.communicate.side_effect = [subprocess.TimeoutExpired('codex', scoring.MODEL_TIMEOUT_SECONDS), None]
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as directory, \
             patch.object(scoring, 'ROOT', Path(directory)), \
             patch.object(Path, 'read_text', return_value=json.dumps(content)), \
             patch.object(scoring.subprocess, 'Popen', return_value=proc) as popen, \
             patch.object(scoring.os, 'killpg') as kill:
            with self.assertRaises(TimeoutError):
                scoring.score('c19-writing-1', {'1': 'dummy ' * 15, '2': ''})
            args = popen.call_args.args[0]
            self.assertEqual(args[args.index('-m') + 1], 'gpt-6.3-astra')
            self.assertEqual(args[args.index('-c') + 1], 'model_reasoning_effort="ultra"')
            self.assertEqual(proc.communicate.call_args_list[0].kwargs['timeout'], 15 * 60)
            kill.assert_called_once_with(123, scoring.signal.SIGKILL)
            self.assertNotIn('SCORING_SECRET', popen.call_args.kwargs['env'])
            self.assertTrue(popen.call_args.kwargs['start_new_session'])

    def test_bind_only_loopback_and_private_bridges(self):
        interfaces = [dict(ifname=name, addr_info=[dict(local=ip)]) for name, ip in
                      [('docker0', '172.17.0.1'), ('br-one', '172.18.0.1'), ('eth0', '203.0.113.4'), ('vpn', '172.20.0.1')]]
        with patch.object(scoring.subprocess, 'check_output', return_value=json.dumps(interfaces)), \
             patch.object(Path, 'is_dir', lambda p: p.parts[-2] in ('docker0', 'br-one')):
            self.assertEqual(scoring.bind_addresses(), ['127.0.0.1', '172.17.0.1', '172.18.0.1'])

    def test_expiry_counts_from_completion_even_after_a_long_queue(self):
        jobs = {'old': dict(status='done', created=0, finished=400),
                'expired': dict(status='error', created=0, finished=300),
                'active': dict(status='running', created=0),
                'queued': dict(status='queued', created=0),
                'recent': dict(status='done', created=0, finished=3999)}
        with patch.object(scoring, 'JOBS', jobs), \
             patch.object(scoring.time, 'monotonic', return_value=4000):
            scoring.clean_jobs()
            self.assertEqual(set(scoring.JOBS), {'active', 'queued', 'recent'})


if __name__ == '__main__':
    unittest.main()
