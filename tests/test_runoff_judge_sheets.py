import unittest
from unittest.mock import patch

import server


class RunoffJudgeSheetTests(unittest.TestCase):
    def test_attach_only_to_matching_stake_and_live_decision(self):
        hound = dict(entryId="hound", bobOutcome="dismissed")
        draw = dict(id="draw", courses=[dict(hounds=[hound])])
        group = dict(finalDraw=dict(courses=[dict(hounds=[dict(entryId="hound")])]))
        sheet = dict(id="signed", entryId="hound", drawId="draw", outcome="dismissed")
        trial = dict(bobRunoffs=[draw], runoffJudgeSheets=[sheet, sheet])
        with patch.object(server, "read_entry_document", return_value={"id": "signed"}) as read, \
                patch.object(server, "append_document_to_writer") as append:
            server.append_signed_judge_sheets_for_group(None, group, trial)
            read.assert_called_once_with("signed")
            append.assert_called_once()
        hound["bobOutcome"] = ""
        self.assertEqual(server.signed_judge_sheet_document_ids_for_group(group, trial), [])
        hound["tieBreakOutcome"] = "dismissed"
        sheet["tie"] = True
        trial["runoffJudgeSheets"] = [sheet]
        self.assertEqual(server.signed_judge_sheet_document_ids_for_group(group, trial), ["signed"])
        group["finalDraw"]["courses"][0]["hounds"][0]["entryId"] = "another"
        self.assertEqual(server.signed_judge_sheet_document_ids_for_group(group, trial), [])
