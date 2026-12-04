# ClassKru AI conversation and routing

The authenticated ClassKru AI panel uses the active API model for each teacher message. Explicit UI controls such as opening/minimizing the panel, new chat, and memory editing remain local controls. A natural-language message is never answered by the old browser regex parser.

## Request flow

- Ordinary conversation uses one authenticated `/api/ai/navigation` request. The server resolves the configured OpenRouter model and returns its model reply.
- A supported classroom question uses one API interpretation request. The model returns a strict `readIntent` with an allowlisted metric, classroom scope, grade or attendance status, and date scope. The browser verifies authenticated data readiness and class identity, calculates the result from loaded state, then sends only the validated aggregate/status and safe class label to the same configured provider for final wording.
- A navigation request follows the same pattern. The model returns an allowlisted action; the browser resolves the class, navigates, verifies the exact screen/class, and highlights the existing add-student control when requested. Only the verified or blocked route result goes back to the model for its final response.
- Clarification keeps the original metric/filter in bounded in-memory context. Room choices remain local and do not expose class IDs to the model.

The two-step flow permits at most one interpretation and one composition request per turn. Ordinary conversation uses one request. This gives natural model-generated replies while adding one provider round trip for local reads/navigation. Timeouts, missing provider configuration, rate limits, malformed responses, and unavailable service produce an honest retry message; production has no mock-provider fallback.

Tool continuations are stateless signed tokens bound to the authenticated user, conversation ID, brief version, provider/model, and the exact expected tool. The server signs with `CLASSKRU_AI_NAV_CONTINUATION_SECRET`, falling back to the existing server-only OpenRouter key when unset. This lets separate serverless instances complete the same interpretation → browser tool → composition flow. Tokens expire after 30 minutes, contain no classroom or student data, stay in panel memory, and are cleared when the account or chat changes. Rotating the signing key invalidates pending turns; an in-flight response from an older chat cannot restore its token. The server validates aggregate shape, intent, and arithmetic, but the aggregate itself is computed in the teacher's browser from authenticated local app state. Its integrity is therefore trusted-client-only: a caller able to alter their own request could submit a consistent fabricated aggregate for their own answer. This does not grant access to another teacher's records; independent server recomputation would require a separate server-side data bridge and is outside this phase.

## Data and privacy boundaries

The endpoint requires a Supabase teacher session and `CLASSKRU_AI_NAV_ENABLED=true`. Production uses the configured server-side OpenRouter provider/model; keys remain server-only and OpenRouter data collection is denied. A request fails clearly when the provider or model is not configured.

The model receives the teacher's bounded query, short sanitized conversation history, explicit safe preferences, screen/date/year hints, and a minimal verified tool result. It does not receive classroom/student IDs, student names, roster records, individual marks, or executable code. Personal student-name/code/mark requests are reduced to a privacy-safe prompt before reaching the provider. The browser computes grade and attendance counts from the authenticated, loaded app state and rejects stale account/class/date/year results.

If the model answers a clear “how many” classroom question with an unverified number instead of a read intent, the API rejects the response. Final numeric claims must use placeholders backed by the validated browser result; digit or spelled-out count claims without that result are rejected.

Grade counts use the existing `scoreOrderedItems` and `effectiveGrade` rules, including grade overrides and custom grade cuts. Only students with every positive-max mark present and finite are eligible for a grade; incomplete students remain separate. Attendance is stored by day. A missing or empty date record is distinct from zero absences, and lesson-level attendance is reported as unsupported. Roster totals remain separate from grade/attendance metrics; year-wide totals count classroom memberships and may repeat a person across subjects.

Provider/model/token evidence is emitted in developer-only diagnostics, without prompt text, student data, auth tokens, or API keys. Automated protocol tests use an injected provider transport; the live browser evidence and limits are recorded below.

## Production failure correction — 2026-12-04

Firefox reproduced the reported grade-query failure on the live app. The request returned HTTP 502 `invalid_ai_response` after about five seconds and the composer restored the submitted question. The response body was sanitized by the server, so the provider's raw completion was not available in the browser. Source review found the matching protocol defect: when a valid `readIntent` was present, the server rejected every numeric character in the model's preliminary `reply`, including ordinary class/grade identifiers such as `ป.3/1` or `เกรด 3`. This preliminary text is never shown; only the structured intent is used for the local read.

The server now discards preliminary reply text whenever a valid read intent is returned; the browser accepts that intentionally blank interpretation reply only with a structured read intent and never renders it. For final composition it may convert a literal full classroom label, compact room code, grade, academic year, or count into a placeholder only when that literal matches the validated tool result. The compact room placeholder renders only the room code, so wording that already names the subject and year does not repeat those labels. A mismatched count or any other ungrounded numeric claim is still rejected, and the browser renders only the normalized placeholders. Regression tests cover the exact named-class grade question, Thai and Arabic numeral preambles, blank interpretation through local read and composition, final room-label rendering, grounded composition, and a mismatched count. The live upstream completion was not captured, so this establishes the confirmed server protocol defect and its safe correction without claiming the provider's exact wording. After release, Firefox must repeat the real-provider grade query and verify a correct room choice/read result and model-composed answer; injected-provider tests alone do not prove the live runtime.

## Production compose-contract correction — 2026-12-04

A later Firefox smoke of the same named-class grade question reached interpretation successfully and produced a valid local `grade_count` result, but the compose request returned HTTP 502 `invalid_ai_response`. The browser exposed only the sanitized error; the upstream model completion was not captured, so the particular missing or invalid token is unknown. The failure was therefore traced to the compose validation boundary, not attributed to a specific provider sentence.

Compose instructions now state the required result placeholders for each supported metric/status, including an explicit `{{count}}` even when the verified count is zero and the `{{class}}`/`{{room}}` choice. If the configured provider's first compose draft fails the existing schema or grounded-result validation, the server makes at most one repair request to that same provider and model with the same bounded query, history, and verified aggregate, plus a format-only repair instruction. It does not expose the rejected draft, calculate or insert an answer, switch to a template, or relax validation. If the repaired draft still fails, the API returns the existing honest `invalid_ai_response` error. Developer-only diagnostics record whether repair was attempted, the validation stage, and combined token usage without storing model text or student data.

Mocked-provider protocol regressions cover an incomplete first draft followed by a valid model repair, failure of both drafts without a canned response, mandatory zero-count tokens, and the repair instructions. These checks prove the bounded retry contract but do not substitute for the required post-release Firefox smoke with the real configured provider.

## Panel behavior

The existing ClassKru AI launcher is the only collapsed control. It toggles the full panel; the header minimize button, close button, Escape, and successful navigation all use the same hidden/open state. The panel preserves draft, history, and in-flight replies while collapsed. The launcher exposes `aria-expanded`/`aria-controls`; closing returns keyboard focus to it. There is no second minimized card.

## Bounded send lifecycle

Each send or room-choice continuation has one 45-second end-to-end deadline. It covers session lookup, identity/context rechecks, provider fetch and response parsing, local reads/navigation, and final composition; the stages and elapsed seconds appear in the status line. The Send control becomes a keyboard-accessible Cancel action while the turn runs. Cancel, timeout, new-chat reset, and account change release the control immediately. A timed-out request restores its submitted text only if the teacher has not edited the composer; a newer draft is preserved. Late completions from an expired or cancelled turn cannot update the conversation or navigate, and cannot unlock a newer send. The 45-second cap is shared across interpretation, optional repair, and composition rather than restarted for each provider call.

Deleting all saved memory first verifies that the current storage owner is the signed-in account, then cancels any active turn before clearing conversation state. A delayed provider or navigation registry result cannot continue after that reset.

## Local checks

Run the focused suites from the repository root:

```sh
node --test "classkru ai chat/tests/classkru-ai-navigation.test.cjs" "classkru ai chat/tests/classkru-ai-panel.test.cjs" "classkru ai chat/tests/classkru-ai-phase-one.test.cjs" "classkru ai chat/tests/classkru-ai-v2.test.cjs" "classkru ai chat/tests/classkru-ai-v3.test.cjs" "classkru ai chat/tests/classkru-ai-brief-v2.test.cjs" "classkru ai chat/tests/classkru-ai-data-bridge.test.cjs" "classkru ai chat/tests/classkru-ai-attendance.test.cjs"
```
