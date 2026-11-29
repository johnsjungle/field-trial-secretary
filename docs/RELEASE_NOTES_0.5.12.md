# HALO v0.5.12

This update fixes draw-sheet printing and the runoff schedule when two stakes in the same breed both have first-place ties.

- The Windows package now includes a supported PDF library version. Its build check creates a draw-sheet PDF from the packaged application, so a package that cannot print the sheet will fail before release.
- Open and Field Champion 1–2 ties in the same breed stay in separate tie runoffs. A Veteran stake winner is reserved for the later Best of Breed run with the two tie winners; Veteran is no longer placed into two combined tie/BOB runoffs.
- When an older, incorrect combined draw has no recorded runoff scores or outcomes, **Redraw All Runoffs** can replace it after confirmation. Review and reprint posted course and blanket assignments. If scores or outcomes were recorded, the app preserves them and asks for a placement reset and review before redrawing.

Installing preserves the local trial database. Existing scored runs are not changed automatically.
