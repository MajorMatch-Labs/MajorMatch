# Partial CV acceptance — 2026-12-12

- Updated ingestion requirements to accept readable CV PDFs with different layouts and incomplete academic fields.
- Missing GPA stays `null`; missing courses/skills stay empty; count fields may show zero. The UI receives extraction warnings rather than an upload failure.
- Known unrelated documents and unreadable/corrupt files still fail validation. The upload format boundary remains PDF.
- Verification performed: `git diff --check` and Python AST parsing. Unit tests and browser verification were not run.
