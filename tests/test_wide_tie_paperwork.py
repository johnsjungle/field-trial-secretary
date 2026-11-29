import io
import unittest
from pypdf import PdfReader
import server


class WideTiePaperworkTests(unittest.TestCase):
    def fixture(self, association):
        fifth = '5' if association == 'AKC' else 'NBQ'
        label = f'2-3-4-{fifth} Tie'
        entries = [dict(id=f'dog-{index}', breed='RR', className='Open', callName=f'Hound{index}',
                        registrationNumber=f'HP-TEST-{index}', rollCallStatus='present') for index in range(6)]
        hounds = [dict(entryId=entry['id'], callName=entry['callName'], stake='Open', blanketColor='Yellow',
                       prelimJudge1Score='75', prelimJudge2Score='75', prelimScore='150') for entry in entries]
        finals = [{**hound, 'finalJudge1Score': '75', 'finalJudge2Score': '75', 'finalScore': '150',
                   'combinedScore': '310' if index == 0 else '300', 'placement': '1' if index == 0 else label}
                  for index, hound in enumerate(hounds)]
        runoff_hounds = [{**hound, 'tieBreakBlanketColor': ['Yellow', 'Pink', 'Blue'][index % 3], 'drawPosition': index % 3 + 1}
                         for index, hound in enumerate(finals[1:])]
        group = dict(id='rr-open', breed='RR', stake='Open', courses=[dict(number=1, hounds=hounds)],
                     finalDraw=dict(courses=[dict(number=1, hounds=finals)]),
                     runoffs=[dict(key='tie', label=label, courses=[dict(number=1, hounds=runoff_hounds[:3]), dict(number=2, hounds=runoff_hounds[3:])])])
        return dict(association=association, clubName='Test Club', trialName='Five-way tie test', startsOn='2026-11-02',
                    entries=entries, preliminaryDraw=dict(groups=[group]), runPlan=[dict(breed='RR', judge1='Judge One', judge2='Judge Two')])

    def test_compact_labels_preserve_full_award_range(self):
        self.assertEqual(server.akc_scoresheet_placement('2-3-4-5 Tie'), 'T2-5')
        self.assertEqual(server.concise_tie_label('2-3-4-NBQ Tie'), '2-NBQ')
        self.assertEqual(server.concise_tie_label('2-3 Tie'), '2-3')
        self.assertEqual(server.concise_tie_label('NBQ Tie'), 'NBQ')

    def test_both_associations_keep_all_five_tied_hounds_and_correct_fifth_label(self):
        for association, expected in [('AKC', '2-5'), ('ASFA', '2-NBQ')]:
            with self.subTest(association=association):
                trial = self.fixture(association)
                group = trial['preliminaryDraw']['groups'][0]
                labels = server.original_stake_tie_labels_by_entry(group, association)
                self.assertEqual(len(labels), 5)
                self.assertEqual(set(labels.values()), {expected})
                boxes = server.stake_runoff_boxes_by_entry(trial, group)
                self.assertEqual(len(boxes), 5)
                self.assertEqual({box['label'] for box in boxes.values()}, {expected})
                pdf = server.generate_runoff_judge_sheets_pdf(trial, 'rr-open', 'tie')
                text = '\n'.join(page.extract_text() or '' for page in PdfReader(io.BytesIO(pdf)).pages)
                self.assertIn(expected, text)

    def test_actual_akc_record_sheet_does_not_truncate_to_second_third(self):
        reader = PdfReader(io.BytesIO(server.generate_akc_record_sheet_pdf(self.fixture('AKC'))))
        text = '\n'.join(page.extract_text() or '' for page in reader.pages)
        self.assertIn('T2-5', text)
        self.assertNotIn('T2-3', text)
        self.assertTrue(all(f'Hound{index}' in text for index in range(6)))


if __name__ == '__main__':
    unittest.main()
