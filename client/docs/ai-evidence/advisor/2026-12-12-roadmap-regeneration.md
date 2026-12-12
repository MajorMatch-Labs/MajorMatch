# Roadmap regeneration action — 2026-12-12

- Replaced the stale “Chọn học kỳ để tạo lại” action with “Tạo lại lộ trình”.
- The button now directly calls the existing live roadmap-generation action for the selected major; it no longer redirects to the result page to choose a semester.
- Added an in-page error message and a generation-in-progress label. No model label or curriculum inputs were changed.
- Verification performed: `git diff --check`. Browser verification was not run.
