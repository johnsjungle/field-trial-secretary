# HALO v0.5.13

This update improves Jotform entry imports for AKC trials.

- Email imports now show the same editable field mapping as CSV imports. Review or change each source label before importing, and save a mapping template for future emails.
- Trial dates are read from the Jotform event heading in the email body. Forwarded email subjects and sent dates are ignored.
- AKC “Special” entries are normalized to the Specials stake. JC and QC submissions go to the separate AKC test area.
- The importer stops before saving any entries if a mapped stake does not exist in a destination trial. The preview identifies the affected rows.
- Registered dog names containing a colon are preserved in full.

Existing trial databases are kept in place by the program update. Review the preview before importing; corrections to individual rows remain available.
