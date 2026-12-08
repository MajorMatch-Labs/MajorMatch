---
name: majormatch-demo-video
description: Record MajorMatch Client's guest walkthrough for the README or CS2028 defense. Produces a captioned MP4 and real browser screenshots from the built-in sample report.
---

# Record the MajorMatch demo

Use the client root, which is `client/` in the monorepo or the checkout root in majormatch-client. Read its README and the [demo guide](../../../docs/demo/README.md).

1. Install dependencies from the lockfile and install Playwright Chromium. Confirm FFmpeg with the `subtitles` filter is on PATH.
2. Start the client on a loopback address. Run `node scripts/reporting/capture-demo.mjs http://127.0.0.1:3000` against that server.
3. Inspect the opening, survey and result frames, check that Vietnamese captions fit, and play the final MP4. The recording script intercepts the API and verifies that the report identifies its sample data.
4. Record the source commit and actual scope in the demo guide. If routes or labels change, update the walkthrough against the rendered UI. Use a clean browser session and synthetic data for any new scene.

The guest walkthrough needs no account or test database. A separate live demo requires a test account and backend, and its footage should identify the environment it actually used.
