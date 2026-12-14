import unittest

import server


class LoneBreedSharedCourseTests(unittest.TestCase):
    def trial(self, association):
        return {
            "association": association,
            "trialName": "Shared course test",
            "startsOn": "2026-12-13",
            "runPlan": [
                {"breed": "S", "judge1": "Judge A", "judge2": "Judge B"},
                {"breed": "W", "judge1": "Judge A", "judge2": "Judge B"},
            ],
            "preliminaryDraw": {
                "sharedBreedCourses": [{
                    "soloGroupId": "saluki", "soloCourseId": "saluki-course",
                    "hostGroupId": "whippet", "hostCourseId": "whippet-course",
                    "agreedAt": "2026-12-13T12:00:00Z",
                }],
                "groups": [
                    {"id": "saluki", "breed": "S", "stake": "Open", "courses": [{
                        "id": "saluki-course", "number": 2,
                        "hounds": [{"entryId": "saluki-1", "callName": "Solo Saluki",
                                    "breed": "S", "stake": "Open", "blanketColor": "Blue"}],
                    }]},
                    {"id": "whippet", "breed": "W", "stake": "Open", "courses": [{
                        "id": "whippet-course", "number": 2,
                        "hounds": [{"entryId": "whippet-1", "callName": "Host Whippet",
                                    "breed": "W", "stake": "Open", "blanketColor": "Yellow"}],
                    }]},
                ],
            },
        }

    def test_both_associations_print_one_physical_course_and_keep_groups(self):
        for association in ("ASFA", "AKC"):
            with self.subTest(association=association):
                trial = self.trial(association)
                blocks = server.flatten_draw_courses(server.draw_groups_for_print(trial), trial)
                self.assertEqual(len(blocks), 1)
                self.assertEqual({hound["entryId"] for hound in blocks[0]["hounds"]},
                                 {"saluki-1", "whippet-1"})
                self.assertEqual(len(trial["preliminaryDraw"]["groups"]), 2)
                records = server.record_groups_for_print(trial)
                self.assertEqual({group["breed"] for group in records}, {"S", "W"})
                judge_courses = server.flatten_judge_courses(trial)
                self.assertEqual(len(judge_courses), 1)
                self.assertEqual(len(judge_courses[0]["hounds"]), 2)
                self.assertEqual(judge_courses[0]["sharedBreeds"], ["S"])
                self.assertTrue(server.generate_draw_sheet_pdf(trial).startswith(b"%PDF-"))
                self.assertTrue(server.generate_judge_sheets_pdf(trial).startswith(b"%PDF-"))


if __name__ == "__main__":
    unittest.main()
