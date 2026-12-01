# Audit of New Interpretation Layer, `.docx` Manuals & Remediation Plan

> **Scope:** Evaluation of the three `.docx` design/research manuals, audit of all uncommitted local changes in the working tree compared against `HEAD`, and a prioritized remediation plan for the remaining defects and incoherences.

---

## 1. Evaluation of the `.docx` Research & Interpretation Documents

Three Word documents are currently untracked in the repository root:
1. `Alfaaz_Research_and_Interpretation_Framework_v1.docx` (1 Dec 2026 — technical/research design proposal)
2. `Alfaaz_Volunteer_Assessment_Human_Review_v1.docx` (1 Dec 2026 — human-facing overview & psychometric cautions)
3. `Alfaaz_Volunteer_Assessment_Research_Measurement_Interpretation_Manual_v2.docx` (2 Dec 2026 — consolidated V2 manual aligned to the core-14 + deterministic interpretation design)

### Do the `.docx` documents make sense?
**Yes — scientifically, ethically, and architecturally, they are sound and well-calibrated.** Specifically:
- **Appropriate scope & non-overclaiming:** They explicitly anchor to *AERA/APA/NCME Standards (2014)* and *Campbell & Fiske (1959)* MTMM logic, framing outputs as *provisional within-person task evidence for human review* rather than validated trait scores, percentiles, clinical labels, or cross-candidate rankings.
- **Honest construct boundaries:** They correctly flag narrow task operationalizations—for example, that *Motivation* (M1/M2) samples short-session task persistence rather than Clary et al.'s six VFI volunteer motives, *Emotional Agility* (E1/E2) samples rule-shift/setback task adaptation rather than emotion regulation, *Collaborative Spirit* (C1/C2) is a single-player simulation proxy, and *A2* measures positive-flag precision `TP/(TP+FP)` rather than recall.
- **Correct statistical restraint:** They prohibit turning within-person co-elevation across 21 dimension pairs into claims of trait correlation or latent factors, and require data-quality/coverage gates before displaying cross-method narratives.
- **Explicit identification of warm-up & 14-game boundaries:** `Human_Review_v1.docx` (§5.5) and `Framework_v1.docx` (§10) explicitly note that `warmup_baselines` is stored as context but not used in `features.ts` scoring, and `Manual_v2.docx` (§2.1, §6.1) specifies the 14 active core games vs. 7 dormant research-bank games and `X/14` coverage reporting.

### Minor Internal Discrepancies Across the `.docx` Files
- **Signed gap sign convention:** `Human_Review_v1.docx` §3.3 defines `Signed gap = GBA - SJT`, whereas `Framework_v1.docx` §4.2, `Manual_v2.docx` §4.4, and `backend/src/services/interpretation.ts` all use `SJT_relative - GBA_relative` (positive = SJT higher). Keep `SJT - GBA` as the canonical convention.
- **Repository placement:** `Framework_v1` and `Human_Review_v1` are largely superseded/consolidated by `Manual_v2`. Keeping `Manual_v2` (and optionally archiving the others) in `docs/` rather than the repo root avoids clutter.

---

## 2. Comparison: `HEAD` vs. Current Local Uncommitted Implementation

### What Was Added / Changed Locally & Works Well
1. **Strict 14-core-game isolation (while retaining 21-game definitions):**
   - `evidence.ts`: `CORE_EVIDENCE_SCORING_VERSION = 'game_sjt_scoring_v2_core14'`, `CANDIDATE_CORE_GAME_IDS`, `isCandidateCoreMiniGame`, `isKnownMiniGame`, `summarizeCoreGameCoverage`, and defense-in-depth core-14 filtering in `integrateSessionEvidence`.
   - `features.ts`: Scopes `DELETE` and extraction strictly to `isCandidateCoreMiniGame(mg)` while leaving any retained research-bank rows/definitions intact for future research.
   - `descriptive_task_record.ts`: Uses `isCandidateCoreMiniGame` to separate `candidate_core` (14) and `research_bank` (7) tables cleanly.
   - Verified by 10 new tests in [tests/core_game_integrity.test.ts](file:///c:/Users/saqrt/OneDrive/Desktop/alliswell/cloudflare-native/tests/core_game_integrity.test.ts).
2. **Legacy session preservation (`research.ts:172-181`, `428-430`):**
   - Dossier reads detect `hasLegacyEvidence` (`scoring_version !== CORE_EVIDENCE_SCORING_VERSION`), avoid silently overwriting historical records on view, and surface `historical_limitation` in `profile_summary` and the UI Safeguard Notice unless `?recompute=true` is explicitly requested.
3. **Deterministic interpretation layer (`interpretation.ts`, `research.ts`, `research.js`):**
   - Pure, versioned (`deterministic_interpretation_v1`) interpreter providing operational definitions, task descriptions, cautions, 9 SJT×GBA band combination templates, relationship & confidence framing, standard competition ranks (`1, 1, 3`), top-two margins, rank movements, and 21 cross-parameter interview lenses.
   - Verified by 15 unit tests in [tests/interpretation.test.ts](file:///c:/Users/saqrt/OneDrive/Desktop/alliswell/cloudflare-native/tests/interpretation.test.ts).
4. **Unexpected identifier flagging (`telemetry.ts:100-105`):**
   - Retains raw telemetry while flagging unrecognized `mini_game` IDs (`!isKnownMiniGame`) with `unsupported_mini_game`.

---

## 3. Defects & Incoherences Still Requiring Resolution

### Critical Issues
1. **`game_band` (and `game_consistency_spread`) not persisted to D1 `evidence` (`evidence.ts:282-317`)**
   - `integrateSessionEvidence()` computes `game_band` in memory on `evidenceRecord`, but the `INSERT INTO evidence (...)` statement omits `game_band` (and `game_consistency_spread`), leaving both `NULL` in D1 even though `0001_initial_schema.sql` defines both columns.
   - **Failure mode:** When a candidate finishes via `POST /recruit/complete` and a recruiter later opens the dossier normally (`GET /recruit/research/sessions/:session_id` without `?recompute=true`), `needsRecompute` is `false`, `ev.game_band` is `null`, `interpretDimension` sets `hasGba = false` (`cross_method_status = 'NOT_AVAILABLE'`, `gba_evidence = null`), and `buildCrossParameterObservations` downgrades all pairs to `SJT_ONLY`.
   - **Fix:** Add `game_band` and `game_consistency_spread` to the `INSERT INTO evidence` column list and bindings in `evidence.ts` (and compute/persist `game_consistency_spread` when `nUsable >= 2`). Add a route-level test in `tests/d1_routes.test.ts` that runs `POST /recruit/complete` with full 14-game telemetry and then fetches the dossier *without* `?recompute=true`.

2. **Q1 live browser telemetry vs. `features.ts` scoring mismatch (`the_hidden_gallery.js:128-208` vs. `features.ts:201, 401`)**
   - In live gameplay, Q1's "Open Research Tip" button (`#btnResearchNote`) emits `help_requested`, which `features.ts` ignores as a bookkeeping event, while `.opt-res-card` (`optional_resource_viewed`) is never rendered in Q1's DOM. Every real candidate scores `0` on Q1.
   - **Fix:** Have `#btnResearchNote` in `the_hidden_gallery.js` emit `optional_resource_viewed` (with `stimulus_id` and `resource_id`, preserving unique counting per decision/resource in `features.ts`—note `Q1_D1` and `Q1_D3` currently share `OPT_USEFUL_1` so `features.ts:403` or `resource_id` must distinguish per decision, e.g. `${d.stimulus_id}_${resId}` or unique IDs `OPT_USEFUL_3`). Keep `alcove_explored` / `alcove_inspected` support in `features.ts` so existing tests remain intact.

### High-Priority Coherence Issues (Warm-up & 14-Game vs. 21-Game Clarity)
3. **Warm-up baseline invisibility & incomplete capture (`recruit.js`, `research.ts`, `research.js`, `features.ts`)**
   - `warmup_baselines` is saved at Step 3 (`tap_latency_baseline_ms`, `reading_dwell_baseline_ms`, `pointer_type`, `viewport_class`), yet `research.ts` never queries `warmup_baselines` or `accessibility_profiles`, so reviewers cannot see whether a candidate completed warm-up, what device/pointer/latency baseline they had, or which accessibility modes were active (key context per `Manual_v2.docx` §11).
   - **Fix:** Query `warmup_baselines` and `accessibility_profiles` in `GET /recruit/research/sessions/:session_id`, expose `metadata.warmup` and `metadata.accessibility` in the dossier JSON, and display them cleanly in Section 1 (`Candidate & Session Overview`) of `research.js`. Keep GBA scoring formulas untouched (per `Manual_v2.docx` §4.5: warm-up is session context, not a score modifier), and record an explicit `warmup_status` (`RECORDED` vs `MISSING`) so any missing warm-up is visible.
   - Also check `recruit.js:1638`: update progress-bar denominator comment/logic cleanly (`7 SJT + 14 core games = 21` steps, or explicit `14`-game GBA indicator) so completion reaches 100% cleanly on `complete`.

4. **Session-level `profile_summary.completeness` uses `evidenceList[0]` (`research.ts:406`)**
   - `evidenceList[0]?.profile_completeness` reflects only the first row (e.g. `empathy`). If `empathy` has SJT + 2 games while other dimensions are missing, the whole session reports `COMPLETE`.
   - **Fix:** Derive overall `profile_summary.completeness` across all 7 dimensions: `'COMPLETE'` only when all 7 dimensions have SJT + full `2/2` core-game evidence (`usable_count === 14` and SJT complete), `'PARTIAL'` if some SJT or core-game evidence exists, otherwise `'INSUFFICIENT'`. (Per-dimension `profile_completeness` in `evidence` can remain as stored.)

### Medium Issues
5. **`unsupported_mini_game` duplicate flags & over-broad suppression (`telemetry.ts`, `research.ts`, `interpretation.ts`)**
   - In `telemetry.ts:100-120`, move the `unsupported_mini_game` check **after** `if (storedFp !== undefined) continue;` and deduplicate against existing `data_quality_flags` so batch retries do not create duplicate flags.
   - Clarify flag severity between `evidence.ts` and `interpretation.ts`: either track critical vs. informational flags separately or pass `critical_flags` vs `informational_flags` so a benign/non-critical notice doesn't silently behave identically to `seq_conflict` unless intended.
6. **`buildCrossParameterObservations` misses `isLegacy` check (`interpretation.ts:250-258`)**
   - Add `isLegacy` check (`a.scoring_version && a.scoring_version !== CORE_EVIDENCE_SCORING_VERSION`, same for `b`) so historical v1 sessions do not emit `AVAILABLE` pair narratives when `interpretDimension` flags `HISTORICAL_LIMITATION`.
7. **Version & battery metadata accuracy (`features.ts:519`, `research.ts:456`)**
   - Update `features.ts:519` `game_scores.scoring_version` to `CORE_EVIDENCE_SCORING_VERSION` (keeping `task_def_version = '2.0'`), and in `research.ts:456` reflect `'1.0'` when `legacyEvidence` is true (instead of hardcoding `'2.0'`).

### Low / Housekeeping Issues
8. **UI section numbering gap (`research.js`):** Change `4. Deterministic human-review guide` → `3. Deterministic human-review guide` and `5. Interactive Activity Behavioral Records` → `4. Interactive Activity Behavioral Records` (matching `1.` → `2.` → `3.` → `4.`).
9. **Dead code removal (`research.ts:319-335`):** Remove the unused `sortedBySjt` / `sortedByGame` loops that are immediately overwritten at lines 362–366.
10. **Pre-existing hardcoded past-date tests (`tests/d1_routes.test.ts:547-563`, `tests/error_paths.test.ts:121-145`):** Replace fixed `'2026-11-20'` / `'2026-11-25'` dates with dynamic future dates (e.g., `+5 days` UTC) so `npm test` does not fail as the calendar advances.
11. **Documentation placement:** Consolidated recruitment `.md` and `.docx` files into `docs/recruitment-docs/`.

---

## 4. Implementation History (Applied 2026-12-02)

All items from Section 3 have been implemented locally and verified:
- **D1 evidence persistence & traceability (`backend/src/services/evidence.ts`, `backend/src/routes/research.ts`):** Persisted `game_band` and `game_consistency_spread` to `evidence`, exported `CRITICAL_QUALITY_FLAGS` and `computeRelativeBand()`, and added `band_source` (`'stored'` vs `'derived_on_read'`) on `games` in dossier responses.
- **Q1 live telemetry alignment (`frontend/src/recruit_games/the_hidden_gallery.js`, `backend/src/services/features.ts`, `backend/src/services/evidence.ts`):** Updated `#btnResearchNote` to emit `optional_resource_viewed`, assigned unique `Q1_D3` IDs (`OPT_USEFUL_3`/`OPT_CONTROL_3`), keyed Q1 resources by `stimulus_id:resource_id`, and bumped `CORE_EVIDENCE_SCORING_VERSION` to `'game_sjt_scoring_v3_core14'` (written to both `evidence.scoring_version` and `game_scores.scoring_version`) so any earlier `'game_sjt_scoring_v1'` or `'game_sjt_scoring_v2_core14'` records are classified as `HISTORICAL_LIMITATION`. Historical `help_requested` events remain in `BOOKKEEPING_ACTIONS`.
- **Warm-up & accessibility visibility + completeness (`backend/src/routes/research.ts`, `frontend/src/research.js`):** Exposed `metadata.warmup` (`RECORDED`/`MISSING` + baseline metrics, `used_in_game_scoring: false`) and `metadata.accessibility.modes_enabled`; computed session-level `profile_summary.completeness` across all 7 dimensions; set `battery_version` dynamically for legacy sessions; removed dead positional `rank_sjt`/`rank_game` loops.
- **Flag deduplication & interpretation guards (`backend/src/services/telemetry.ts`, `backend/src/services/interpretation.ts`):** Moved `unsupported_mini_game` check after duplicate-`seq` handling with scope deduplication; restricted cross-method suppression to `CRITICAL_QUALITY_FLAGS` while keeping all flags in warnings; added `HISTORICAL_LIMITATION` suppression to `buildCrossParameterObservations`.
- **Self-contained responsive research UI (`frontend/research.html`, `frontend/src/research.css`, `frontend/src/research.js`):** Replaced runtime `cdn.tailwindcss.com` / `unpkg.com` dependencies with Vite-bundled `src/research.css`, added responsive mobile card tables (`.research-responsive-table`), fixed modal z-index (`1100` above fixed navbar) and mobile modal scrolling (`90dvh`), fixed `.md:grid-cols-2` and desktop sticky header `z-index: 35`, fixed section numbering (`1.`–`4.`), and fixed modal validation TDZ errors.
- **Regression tests (`tests/core_game_integrity.test.ts`, `tests/interpretation.test.ts`, `tests/d1_routes.test.ts`, `tests/error_paths.test.ts`, `tests/telemetry_evidence.test.ts`):** Added end-to-end dossier reload, Q1 scoring, `unsupported_mini_game` retry, and legacy-pair tests, and replaced expired hardcoded November/December 2026 booking test dates with dynamic `Date.now() + 7 days`.

