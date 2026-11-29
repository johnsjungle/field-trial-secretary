import unittest

import server


class DrawSheetSmokeTests(unittest.TestCase):
    def test_asfa_and_akc_draw_sheets_create_pdf(self):
        for association in ('ASFA', 'AKC'):
            with self.subTest(association=association):
                trial = {
                    'association': association,
                    'trialName': 'Draw sheet smoke test',
                    'preliminaryDraw': {
                        'groups': [{
                            'breed': 'WH',
                            'stake': 'Open',
                            'courses': [{
                                'number': 1,
                                'hounds': [{
                                    'entryId': 'hound-1',
                                    'drawPosition': 1,
                                    'callName': 'First Hound',
                                    'blanketColor': 'Yellow',
                                }],
                            }],
                        }],
                    },
                }
                pdf = server.generate_draw_sheet_pdf(trial, copies=2)
                self.assertTrue(pdf.startswith(b'%PDF-'))
                self.assertGreater(len(pdf), 1000)


if __name__ == '__main__':
    unittest.main()
