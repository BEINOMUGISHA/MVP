# Known issues and blockers — 2026-12-18

- P0: callback provider, amount and currency integrity fixed and locally regression tested.
- Mobile and Convex typechecks pass; full workspace lint/typecheck run has not completed cleanly within this run.
- Mobile Babel configuration omitted a direct `babel-preset-expo` dependency. Added the locked compatible 58.0.28 version; Android export retry is still running without a completion result.
- Expo compatibility checker reports nine version mismatches.
- EAS linkage, credentials and device unavailable; APK/AAB and OTA blocked.
- Browser production build did not complete within this run.
- No staging accounts/provider sandbox; no live role or payment verification.
- Performance, push/email/SMS delivery, restore drills and linguistic review remain unverified.
