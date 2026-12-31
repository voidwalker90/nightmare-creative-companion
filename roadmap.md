# NIGHTMARE ∞ platform upgrade

- [x] Persist per-user browser bookmarks, history, and game progress.
- [x] Preserve the authenticated responsive workspace and existing account features.
- [x] Add Home shortcuts and route AI search prompts to the real AI chat.
- [x] Add private AI conversations with streaming, coding modes, file analysis, history, and memory controls.
- [x] Use DuckDuckGo search and retain browser tabs, bookmarks, history, and external-site fallback.
- [x] Add playable games with categories, favourites, recent plays, and best scores.
- [x] Add an administrator dashboard backed by server-side role checks.
- [ ] Add shared community and private staff chat, moderation, reports, and game catalog administration after the managed backend schema is extended.
- [x] Run typecheck, focused tests, and production build.

The current managed schema contains private AI conversations, browser data, game progress, profiles, roles, usage, and settings. It does not contain community rooms, membership, direct messages, reactions, staff channels, reports, or a managed game catalog. Those features need a Lovable-managed schema/backend update; they are intentionally not represented by client-only mock data.

## AI and game-creation stage

- [x] Add NIGHTMARE NEXUS as a separate authenticated route and conversation identity, reusing private conversation and memory storage.
- [x] Add optional two-pass NIGHTMARE/NEXUS collaboration through the existing server-side AI gateway.
- [x] Add a game-generation endpoint that validates AI output before returning a playable single-file web project.
- [x] Add a game-creator studio with templates, source editing, live sandbox preview, save/reopen/delete, and publish-to-My-Games.
- [x] Store projects as private document records and JSON files in the existing documents storage; no new table or migration was added.
- [ ] Verify live generation and persistence with a signed-in account and connected Supabase/AI gateway.
