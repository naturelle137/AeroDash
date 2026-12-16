### Added

- Aircraft exchange files can be signed by organization admins and fleet admins; imports check the signature against organization keys and refuse changed or untrusted files.
- Stored fleet records and the saved session carry an integrity seal; changed records are reset to Draft and a changed session is discarded.
