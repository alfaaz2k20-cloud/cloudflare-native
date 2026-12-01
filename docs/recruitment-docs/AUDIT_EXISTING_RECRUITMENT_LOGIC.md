# Audit of Existing Recruitment & Assessment Logic (`HEAD` / `main`)

> **Scope:** Baseline audit of the committed recruitment & research assessment subsystem on `main` (`HEAD` prior to the uncommitted local changes).  
> **Guardrail:** This document describes code behavior and implementation gaps only; private SJT option-to-dimension scoring keys are intentionally omitted.

---

## 1. End-to-End Architecture & Data Flow

The recruitment/volunteer assessment subsystem is domain-isolated from the rest of the Alfaaz platform:

| Layer | Files | Responsibility |
| --- | --- | --- |
| **Candidate UI** | `frontend/recruit.html`, `frontend/src/recruit.js`, `frontend/src/recruit_games/*.js` | Consent & 18+ gate, identity, accessibility, warm-up, 7 SJT scenarios, 7 worlds (14 core games), completion, interview booking |
| **Candidate API** | `backend/src/routes/recruit.ts` | Session creation, Latin Square assignment, SJT public payload & scoring, telemetry ingestion, completion, interview slot reservation |
| **Scoring & Telemetry Services** | `backend/src/services/world_order.ts`, `sjt.ts`, `telemetry.ts`, `features.ts`, `evidence.ts`, `descriptive_task_record.ts`, `interview.ts` | Deterministic seeds, server-side SJT scoring, telemetry batching & quality checks, feature/game-score extraction, cross-method evidence integration |
| **Recruiter Dossier** | `frontend/research.html`, `frontend/src/research.js`, `backend/src/routes/research.ts` | Admin-only chronological candidate registry and single-candidate dossier view |
| **Database Schema** | `database/migrations/0001_initial_schema.sql` | `recruit_sessions`, `consent_records`, `applicant_identities`, `accessibility_profiles`, `warmup_baselines`, `task_assignments`, `sjt_responses`, `telemetry_events`, `features`, `game_scores`, `evidence`, `data_quality_flags`, `interview_bookings`, `interview_settings`, `recruiter_access_logs` |

### Candidate Screen Sequence (`frontend/src/recruit.js`)

```text
consent (Turnstile + 18+ + telemetry consent)
  -> identity (name, email, optional WhatsApp & LinkedIn)
  -> accessibility (saved to accessibility_profiles)
  -> warmup (3-tap rhythm check -> POST /recruit/warmup + warmup_completed event)
  -> sjt_briefing -> sjt (7 scenarios: S1..S7 -> POST /recruit/sjt/submit)
  -> gba_briefing -> games (7 counterbalanced worlds × 2 core games = 14 activities -> POST /recruit/telemetry)
  -> complete (flush telemetry -> POST /recruit/complete -> optional interview booking)
```

---

## 2. How the Existing (`HEAD`) Logic Works

### 2.1 Session Assignment & Counterbalancing (`world_order.ts`)
- `LATIN_SQUARE_14` defines 14 balanced 7-world permutations (`W1`–`W7`).
- `assignWorldOrder()` picks among the least-used `world_order_id` rows in `task_assignments` so sequences stay balanced across candidates.
- `generateMinigameSeeds()` derives deterministic per-game integer seeds via HMAC-SHA256 of `${sessionId}:${mg}` for all 21 identifiers in `ALL_MINIGAMES`.

### 2.2 Situational Judgment Test (`sjt.ts`, `recruit.ts`)
- `GET /recruit/sjt/public` strips private `keys` and returns scenarios `S1`–`S7` with 4 options each.
- `POST /recruit/sjt/submit` enforces consented session, validates all 7 scenarios and option IDs, rejects conflicting resubmissions with `409` + `sjt_conflict` flag, and accepts identical resubmissions idempotently.
- For each of the 7 dimensions (`empathy`, `conscientiousness`, `collaborative_spirit`, `emotional_agility`, `curiosity`, `creative_initiative`, `motivation`):
  - `span = max - min`, `num = raw - min`, `sjt_relative = round(num / span, 6)` (bounded `[0, 1]`).
  - Integer-thirds banding (`HIGH` if `3 * num >= 2 * span`, `MODERATE` if `3 * num >= span`, else `LOW`; `UNAVAILABLE` if `span === 0`).
- Submitting SJT also triggers `integrateSessionEvidence(db, sessionId, true)` for initial SJT-only evidence.

### 2.3 Telemetry Ingestion (`telemetry.ts`, `recruit.ts`)
- `POST /recruit/telemetry` filters out continuous drag/move actions (`mousemove`, `pointermove`, `touchmove`, `continuous_drag`), caps batch size at 100 discrete events, and enforces a 50,000-event session cap (`events_cap_reached`).
- Checks `seq` against stored rows and current batch using `fingerprint(action, miniGame, trial)`:
  - Identical `seq` + fingerprint = benign idempotent duplicate.
  - Same `seq` + different fingerprint = logs `seq_conflict` in `data_quality_flags` once per `scope`.
- Events larger than 4 KB (`state_json` + `data_json`) log `event_oversize`.
- Note: In `HEAD`, **any** `mini_game` string is accepted silently with no `unsupported_mini_game` flag.

### 2.4 Feature Extraction & Game Scoring (`features.ts`)
- `extractSessionFeatures()` reads all `telemetry_events` ordered by `seq`, groups by `mini_game`, clears previous `features` and `game_scores` for the session, and computes one `game_scores` row + one `features` row (`${mg.toLowerCase()}_performance_index`) per game.
- Decision observations (`obsCount`) exclude `BOOKKEEPING_ACTIONS` (`minigame_start`, `minigame_end`, `guide_viewed`, `tutorial_viewed`, `interrupted`, `help_requested`, `*_presented`).
- Each game compares `obsCount >= bounds.min_obs` (`USABLE` vs `INSUFFICIENT`), clamps `rawScore` to `[bounds.min, bounds.max]`, computes `relativeScore = round((rawScore - min) / (max - min), 6)`, and assigns `HIGH` / `MODERATE` / `LOW` via integer-thirds (`3 * num >= 2 * span - 1e-5`, etc.).
- **A2 (Exception Handling)** computes true precision `TP / (TP + FP)` across genuine exceptions (`EXC_01`, `EXC_03`, `EXC_04`) and clean control (`EXC_02`), requiring at least 2 genuine items evaluated and `EXC_02` evaluated (`rawScore = 0` if `TP + FP === 0`).

### 2.5 Evidence Integration (`evidence.ts`)
- `integrateSessionEvidence()` combines SJT results and `game_scores` per parameter:
  - `gameRelative = mean(usable game relative_score)` (`gameStatus`: `USABLE` if `>= 2` usable games, `PARTIAL` if `1`, `INSUFFICIENT` if `0`).
  - `consistency`: if `>= 2` usable games, `spread = max - min`; `CONSISTENT` if `spread <= 0.33`, else `VARIED`.
  - `cross_method_delta = |sjt_relative - game_relative|`.
  - `relationship`: `NOT_AVAILABLE` (missing SJT/delta), `NOT_ENOUGH_EVIDENCE` (`gameStatus === 'INSUFFICIENT'`), `ALIGNED` (`<= 0.15`), `PARTLY_ALIGNED` (`<= 0.30`), `DIFFERENT` (`> 0.30`).
  - `confidence`: `LIMITED` if critical flag (`seq_conflict`, `events_cap_reached`, `sjt_conflict`, `event_oversize`, `interrupted`), missing SJT, `nUsable < 2`, or `delta > 0.30`; otherwise starts at `SUBSTANTIAL` (if `CONSISTENT`) or `MODERATE` (`VARIED`) and steps down one tier if `0.15 < delta <= 0.30`.
  - Records are versioned via `version` and `is_superseded`.

### 2.6 Recruiter Research Dossier (`HEAD` in `research.ts`, `research.js`)
- Admin-only (`requireAdmin`), prohibits evidence-based sorting/filtering/searching on `GET /recruit/research/sessions` (`400` on `band`, `parameter`, `score`, `sort`, `search`, `rank`, etc.), logs every dossier view in `recruiter_access_logs`, and prohibits overall/composite scores (`single_score_status: 'PROHIBITED'`).
- On `HEAD`, dossier interpretations were generated purely client-side inside `research.js` (`getDossierInterpretation`) using ad-hoc string templates and hardcoded thresholds (`>= 0.60`, `>= 0.55`, `< 0.38`) without operational definitions, band-pair rules, confidence-calibrated cautions, or interview prompts.

---

## 3. Structural Incoherences & Bugs Identified in `HEAD`

| # | Area | Exact Finding in `HEAD` | Impact |
| --- | --- | --- | --- |
| **1** | **Warm-up registration vs. scoring/dossier disconnect** | `recruit.js:1168-1182` posts `tap_latency_baseline_ms`, `reading_dwell_baseline_ms`, `pointer_type`, `viewport_class` to `POST /recruit/warmup` (`warmup_baselines`) and logs `warmup_completed` telemetry (`screen: 'warmup'`, `mini_game: null`). `movement_speed_baseline` is never sent by the client. Meanwhile, `features.ts` never queries `warmup_baselines`, never adjusts for baseline latency (writing `value_adjusted = relativeScore`, `adjust_method = 'standard'`), never extracts the timing metrics listed in `FEATURE_METADATA` (`cue_response_latency_ms`, `verification_duration_ratio`), and `research.ts` never surfaces `warmup_baselines` in the dossier. | Warm-up appears to candidates as a calibration step and is stored in D1, yet has zero visibility in the dossier and zero effect on feature extraction. |
| **2** | **21-game vs. 14-game split incoherence** | `recruit.js` & `recruit_games/index.js` only run the 14 `CANDIDATE_CORE_GAMES` (2 per world; though `recruit.js:1638` computes progress width as `(7 + activity - 1) / 21`, leaving the last activity at 95%). On the backend in `HEAD`: (a) `features.ts` deletes and extracts **all 21** games (`PARAM_MINIGAMES`) with no core-14 guard; (b) `evidence.ts:185-190` aggregates **all** `game_scores` rows matching `PARAM_MINIGAMES`, allowing dormant bank games (`F3, A3, C3, E3, Q3, CR2, M3`) to enter candidate evidence; (c) `research.ts` in `HEAD` computes `usableCount` across 3 games (`PARAM_MINIGAMES`) against `total_count` of 2 (`CANDIDATE_CORE_MINIGAMES`), and iterates `measurementComparisons` over all 3 games per dimension; (d) `research.ts` silently auto-recomputes legacy sessions if `game_raw === null`. | Mixing 14-game candidate expectations with 21-game backend aggregation causes coverage mismatches and lets dormant bank telemetry pollute candidate scores. |
| **3** | **Q1 live telemetry vs. scoring mismatch** | In `frontend/src/recruit_games/the_hidden_gallery.js:128-208`, Q1 renders `#btnResearchNote` ("Open Research Tip"), whose click handler emits `help_requested`. The handler for `optional_resource_viewed` is bound to `.opt-res-card`, which is never rendered in Q1's DOM. In `features.ts:201, 401`, `help_requested` is in `BOOKKEEPING_ACTIONS` (ignored) and only `optional_resource_viewed` / `alcove_explored` / `alcove_inspected` are scored. | Every live browser candidate playing Q1 receives `rawScore = 0` (`LOW`) even if they open all research tips. |
| **4** | **`game_band` & `game_consistency_spread` not persisted to D1** | `0001_initial_schema.sql:324, 328` defines `game_consistency_spread` and `game_band` on `evidence`. `evidence.ts` computes `game_band` in memory on `evidenceRecord` (and never computes `game_consistency_spread`), and omits both columns from `INSERT INTO evidence`. | On subsequent dossier loads from D1 (`needsRecompute = false`), `ev.game_band` and `ev.game_consistency_spread` are `NULL`. |
| **5** | **`profile_summary.completeness` reflects only the first dimension** | `evidence.ts` computes `profileCompleteness` per parameter, and `research.ts` reads `evidenceList[0]?.profile_completeness`. | If `empathy` (`evidenceList[0]`) is `COMPLETE` while the remaining 6 dimensions are `INSUFFICIENT`, the dossier header reports `COMPLETE`. |
| **6** | **Hardcoded dates in interview-booking tests** | `tests/d1_routes.test.ts:547-563` (`2026-11-20`) and `tests/error_paths.test.ts:121-145` (`2026-11-25`) use fixed 2026 dates that fail `validateInterviewSlot` (`slot_date cannot be in the past`) once the system date passes late November 2026. | `npm test` fails 2 unrelated tests after November 2026. |
