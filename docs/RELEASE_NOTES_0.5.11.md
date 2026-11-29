# HALO v0.5.11

This release adds controlled stake corrections after the preliminary draw and improves tie and ribbon paperwork.

- Changing a drawn hound's stake in **Trial Entries** now offers to update the preliminary draw at the same time. **Preliminary Draw > Correct stake…** provides the same action. The destination can be another eligible stake, including a new breed/stake group when none was drawn yet.
- The correction moves only that hound into a new preliminary course. It clears scores and outcomes in the source course, keeps other courses and their blanket colors, records the change in the draw audit, and prompts the secretary to review the course, blankets, scores, and printed sheets. It stops when the affected stake already has finals or runoff work, or when BIF/BIE work would be affected.
- Drawn entries can no longer be deleted from Trial Entries. Correct the stake through Edit Entry, or mark an unavailable hound at roll call, so saved scoring does not lose its entry link.
- Manual course and blanket edits are blocked while that course has preliminary scores. Manual moves between different stakes use the stake correction instead.
- Five-way ties retain the complete placement range in results and paperwork. The ribbon report shows fifth place for AKC and NBQ for ASFA. Updated record-sheet printing selects completed tie or BOB results and skips unresolved or unchanged work.

After installing, reopen the trial and reprint any sheets affected by a correction. The release does not alter saved trials automatically. A completed trial with an already broken entry/draw link needs a reviewed data repair; changing its entry alone cannot safely move recorded finals or runoff results.

The repaired November 28 desktop SQLite database is separate from the installer and is not included in this release.
