# ClassKru AI phase one assessment

## Assessment

The existing assistant can choose only from registered navigation actions. Its API protects authenticated requests and validates action IDs, but it has no classroom read tools. The production brief was still V1 even though V2 and V3 were available for Developer testing. The browser panel kept only a short in-memory history, allowed its DOM to grow, and did not restore or manage explicit preferences.

ClassKru is local-first. `appState.classes` is the loaded browser snapshot and contains room metadata, memberships, score items, and marks. The relational synchronization code checks the signed-in teacher and loads all pages before replacing that snapshot. `window.CK` is not provided by this checkout, so this phase uses the existing `appState` and the account owner key established by the app. It waits for `syncBackgroundCloud` to settle; if that sync fails, it can report cached browser data with an explicit stale/offline source label.

## Phase-one boundary

- Classroom listing, room counts, room membership counts, academic-year overview, and aggregate score completeness are calculated locally from the loaded app state. No classroom IDs, student names/IDs, roster rows, or raw marks are sent to the model.
- The all-room student total counts memberships, so a student in two subjects can be counted twice. It defaults to the academic year currently shown by the classroom filter and states that year in the reply. A year in the question takes precedence.
- Named room resolution supports Thai and Arabic digits, `ป.`/`ม.` prefixes, and grade/section forms such as `ม.3/2` and `3/2`. With no explicit year, candidates are checked across years. Duplicate subject/year matches are presented as chat choices. An explicit room never falls back to the previously selected room.
- A room-specific navigation is considered successful only after the requested registered route and exact room are active. Information questions return an answer without navigating. Follow-up room context comes from the current route, not a remembered room ID.
- Simple commands for a registered screen are handled locally and verified after routing. When the model times out or is unavailable, the panel suggests direct navigation and Help rather than implying that an unsupported request succeeded.
- Score completeness counts numeric zero as recorded and empty/null as missing. No score items means “ยังไม่มีรายการคะแนน”; it does not imply zero grades or missing work.
- Recent conversational messages are stored in this browser per authenticated account, capped at 12 messages/4,200 characters with a seven-day TTL. Live data answers and their prompts are excluded. Explicit preferences are capped at three short items and are never inferred. “เริ่มใหม่” clears recent chat context; the separate “ความจำ” control lets the teacher inspect/edit preferences, inspect/delete recent messages, or delete all memory.
- This phase does not add a cloud memory service, database migration, write actions, or unique-student analytics across subjects. If sync readiness, account ownership, a requested field, or an unsupported intent cannot be verified, the assistant says so rather than returning zero or guessing.

## Verification targets

Focused checks cover owner mismatch and sync loading, empty data versus a verified zero, duplicate rooms across subjects/years, Thai-digit resolution, direct route verification, score zero/missing handling, rapid account or route changes, provider timeout/fallback behavior, and bounded/editable/clearable browser memory. The existing AI regression tests remain part of the handoff checks.
