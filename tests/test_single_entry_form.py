import io
import unittest

from pypdf import PdfReader

import server


class SingleEntryFormTests(unittest.TestCase):
    def test_record_sheet_uses_corrected_entry_identity_with_existing_scores(self):
        trial = {"association": "AKC", "entries": [{
            "id": "entry-one", "callName": "New Call", "registeredName": "New Registered Name",
            "registrationNumber": "NEW123",
        }]}
        group = {"breed": "WH", "stake": "Open", "courses": [{
            "number": 1, "hounds": [{
                "entryId": "entry-one", "callName": "Old Call",
                "registeredName": "Old Registered Name", "registrationNumber": "OLD123",
                "prelimScore": 178,
            }],
        }]}
        row = server.asfa_record_rows(trial, group)[0]
        self.assertEqual(row["callName"], "New Call")
        self.assertEqual(row["registeredName"], "New Registered Name")
        self.assertEqual(row["registrationNumber"], "NEW123")
        self.assertEqual(row["prelimScore"], "178")

    def test_one_entry_can_print_for_both_associations_without_first_time_flag(self):
        entry = {
            "id": "entry-one", "houndId": "hound-one", "callName": "New Call",
            "registeredName": "New Registered Name", "registrationNumber": "NEW123",
            "breed": "WH", "className": "Open", "owner": "New Owner",
            "ownerEmail": "new@example.com", "firstTime": False,
            "_draftEntryForm": True,
        }
        for association in ("AKC", "ASFA"):
            with self.subTest(association=association):
                trial = {
                    "association": association, "clubName": "Test Club",
                    "startsOn": "2026-12-15", "entries": [entry],
                    "masterHounds": [{
                        "id": "hound-one", "callName": "Old Call",
                        "registeredName": "Old Registered Name", "registrationNumber": "OLD123",
                        "owner": "Old Owner",
                    }],
                }
                pdf = server.generate_single_entry_form_pdf(trial, entry)
                self.assertTrue(pdf.startswith(b"%PDF-"))
                text = PdfReader(io.BytesIO(pdf)).pages[0].extract_text()
                self.assertIn("New Registered Name", text)
                self.assertIn("NEW123", text)
                self.assertIn("New Owner", text)
                self.assertNotIn("Old Registered Name", text)
                self.assertNotIn("OLD123", text)
                saved_entry = {key: value for key, value in entry.items() if key != "_draftEntryForm"}
                saved_text = PdfReader(io.BytesIO(server.generate_single_entry_form_pdf(trial, saved_entry))).pages[0].extract_text()
                self.assertIn("New Registered Name", saved_text)
                self.assertNotIn("Old Registered Name", saved_text)


if __name__ == "__main__":
    unittest.main()
