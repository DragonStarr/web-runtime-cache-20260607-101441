# Current Delivery Notes

Latest verified local app URL before export: http://127.0.0.1:5188/

Recent verified checks:
- npm test: 39/39 test files passed
- npm run typecheck: passed
- npm run build: passed
- local HTTP check on 127.0.0.1:5188: 200 OK

Recent repair focus:
- Removed visible technical chat phrases and banner-like self-made UI.
- Kept chat status compact inside message bubbles.
- Fixed local/offline message preservation during empty server thread merges.
- Updated source notice for UI reference provenance.

Known production blockers still requiring real external services/configuration:
- production database and migrations;
- media storage and content moderation pipeline;
- payments/limits configuration;
- production realtime infrastructure;
- legal/privacy/moderation compliance review.
