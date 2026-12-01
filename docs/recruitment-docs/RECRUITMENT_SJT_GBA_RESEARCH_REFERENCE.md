# Recruitment, SJT, GBA, and Research Dossier Reference

## Purpose and scope

This is the current implementation reference for the domain-isolated recruitment subsystem. It explains what happens in `recruit.html`, how the Situational Judgment Test (SJT) and game-based activities (GBA) are scored, and how `research.html` presents the resulting evidence.

It is an engineering description, not a claim of psychological, clinical, or hiring validity. The product deliberately describes its output as a provisional, within-person relative profile for exploratory human review. It does not create a composite candidate score, a suitability score, or a cross-candidate ranking.

This document intentionally does **not** reproduce the private SJT option-to-dimension scoring keys. The public SJT payload excludes those keys, and they must remain server-side.

## System boundary

| Surface | Role | Main implementation |
| --- | --- | --- |
| `frontend/recruit.html` + `frontend/src/recruit.js` | Candidate journey and SJT interface | Candidate-facing |
| `frontend/src/recruit_games/**` | Seven worlds and their game interactions | Candidate-facing |
| `backend/src/routes/recruit.ts` | Consent, SJT submission, telemetry ingestion, completion | Server-side |
| `backend/src/services/sjt.ts` | SJT normalization and three-band calculation | Server-side |
| `backend/src/services/features.ts` | Telemetry-to-game-score extraction | Server-side |
| `backend/src/services/evidence.ts` | SJT/game evidence integration | Server-side |
| `frontend/research.html` + `frontend/src/research.js` | Admin-only dossier presentation | Recruiter-facing |
| `backend/src/routes/research.ts` | Admin-only dossier API and safeguards | Server-side |

## Candidate flow in `recruit.html`

The candidate-facing state flow is:

```text
Consent and 18+ confirmation
  -> identity
  -> accessibility preferences
  -> input warm-up baseline
  -> 7 SJT scenarios
  -> 7 counterbalanced worlds / 14 core games
  -> assessment completion and evidence integration
  -> optional interview-slot booking
```

The consent endpoint creates the anonymous assessment session and assigns one of 14 Latin-Square world orders. It also derives per-game deterministic seeds from a server-side HMAC key; the key itself is never placed in this document or exposed to the browser. The selected sequence and seeds are stored with the session assignment.

The consent and age gate are prerequisites: affirmative research/telemetry consent and an 18+ confirmation are required before SJT responses or behavioral telemetry may be accepted.

The warm-up screen records input-latency and movement-baseline data in `warmup_baselines`. It is retained as session context. The current implementation of `features.ts` does not query that table when calculating the game scores, so it is not presently a term in the formulas below.

## The seven dimensions

Both methods produce evidence for the same seven named dimensions.

| Key | Display name | Operational definition in `parameters.json` |
| --- | --- | --- |
| `empathy` | Empathy | Recognizing, interpreting, and sensitively responding to others' emotional and practical needs. |
| `conscientiousness` | Conscientiousness | Being reliable and methodical, verifying information under uncertainty, and following through. |
| `collaborative_spirit` | Collaborative Spirit | Sharing space, synchronizing effort, and adapting toward an interdependent outcome. |
| `emotional_agility` | Emotional Agility | Maintaining composure and adapting constructively through ambiguity, setbacks, or changes. |
| `curiosity` | Curiosity | Seeking information and alternative perspectives without an immediate instrumental reward. |
| `creative_initiative` | Creative Initiative | Experimenting and applying unconventional solutions when standard procedures fail. |
| `motivation` | Motivation | Sustaining voluntary effort beyond minimum requirements for the collective. |

## SJT: how it is played and calculated

### Candidate experience

The candidate receives seven scenarios, `S1` through `S7`. Each scenario has a short situation and four selectable responses. `GET /recruit/sjt/public` returns only the scenario identifiers, titles, prompts, option identifiers, and option text. The candidate must make one selection per scenario before submission.

The browser submits the seven selections to `POST /recruit/sjt/submit`. The service rejects missing scenarios, invalid option identifiers, and conflicting resubmissions. A repeat submission with exactly the same answers is accepted idempotently. The selected option and response time are stored one time per `(session_id, scenario_id)`.

### Server-side calculation

Every internal option has a configured contribution for each of the seven dimensions. For a dimension `p`:

```text
raw(p) = sum of the chosen option contributions for p
min(p) = sum of the lowest possible option contribution in each scenario for p
max(p) = sum of the highest possible option contribution in each scenario for p
span(p) = max(p) - min(p)
num(p) = raw(p) - min(p)
relative(p) = round(num(p) / span(p), 6)
```

If `span(p)` is zero, `relative(p)` is recorded as `0` and the band is `UNAVAILABLE`. Otherwise, integer arithmetic creates the three bands, avoiding a floating-point boundary decision:

| Condition | SJT band |
| --- | --- |
| `3 × num >= 2 × span` | `HIGH` |
| `3 × num >= span` | `MODERATE` |
| otherwise | `LOW` |

The normalized `relative` value is bounded to `[0, 1]`. It is an internally normalized result for this fixed instrument, not a population percentile or standardized trait score.

## GBA: seven worlds, 14 candidate games, and seven research-bank games

There are seven visual worlds. Each maps to one dimension and contains three named activities. A candidate completes the two **core** activities per world, for 14 games in total. The third activity in every world is retained as a **research-bank** activity: it is listed in the dossier but is not part of the normal candidate flow.

| World | Dimension | Candidate core games (played) | Research-bank game (not normally played) |
| --- | --- | --- | --- |
| W1 — The Frequency | Empathy | F1 Cue Detection / “Tuning the Hall”; F2 Ambiguous Cue / “The Gathering Voices” | F3 Context Change / “The Echo of the Room” |
| W2 — The Archive | Conscientiousness | A1 Classification / “The Manuscript Folios”; A2 Exception Handling / “The Fragile Leaf” | A3 Quality Control / “The Exhibition Ledger” |
| W3 — The Shared Canvas | Collaborative Spirit | C1 Resource Cooperation; C2 Coordination | C3 Collaboration Repair |
| W4 — The Shifting Grid | Emotional Agility | E1 Rule Shift; E2 Setback Recovery | E3 Changing Conditions |
| W5 — The Hidden Gallery | Curiosity | Q1 Information Seeking; Q2 Investigation Under Uncertainty | Q3 Knowledge Integration |
| W6 — The Broken Tool | Creative Initiative | CR1 Open Construction; CR3 Unspecified Tool Use | CR2 Constraint Shift |
| W7 — The Repetition | Motivation | M1 Minimum Completed; M2 Optional Continuation | M3 Persistence Under Reduced Feedback |

The Latin Square changes the order of the seven worlds between sessions to distribute order and fatigue effects. It changes order, not the games attached to a world.

### What the activities record

Game modules emit a sequence of telemetry events—such as a selection, placement, transfer, choice, completion, or end-of-game event. Telemetry is uploaded in batches. The server hard-caps the session at 50,000 events and records data-quality flags for invalid or interrupted conditions.

The extraction service ignores bookkeeping events (for example, “tutorial viewed” or “game started”) when it counts observations. It maps each game to its corresponding dimension, then calculates a raw game result from the recorded decision events. Important examples are:

| Game | Observed interaction used in scoring | Bound / minimum observations |
| --- | --- | --- |
| F1 | Correct response to cue/dialogue trials | 0–5 / 2 |
| F2 | Correct response to ambiguous-cue inquiry trials | 0–3 / 1 |
| A1 | Correct filing of archival documents | 0–4 / 2 |
| A2 | Exception-handling precision: `TP / (TP + FP)` across genuine exceptions and a clean control | 0–1 / 3, plus at least two genuine decisions and the clean control |
| C1 | Resource-transfer choices under deficit/surplus rounds | 0–2 / 1 |
| C2 | Coordinated placement choices | 0–2 / 1 |
| E1 | Correct choices before and after an unannounced rule shift | 0–8 / 4 |
| E2 | Constructive action choices in setback sequences | 0–3 / 1 |
| Q1 | Distinct optional resources explored | 0–3 / 2 |
| Q2 | Distinct relics for which clues were inspected | 0–3 / 1 |
| CR1 | Valid material combinations in construction stages | 0–2 / 2 |
| CR3 | Appropriate tool/method adaptation across trials | 0–2 / 1 |
| M1 | Distinct mandatory units completed | 0–2 / 1 |
| M2 | Optional units completed after the mandatory work | 0–2 / 2 |

Other bank activities use their configured decision-action counts and bounds. All 21 game identifiers have an explicit minimum/maximum range and observation gate in `evidence.ts`.

For every game, the extractor clamps the raw result to its configured bounds and calculates:

```text
game-relative = round((raw - min) / (max - min), 6)
```

It only marks a game `USABLE` when the number of decision observations reaches that game’s minimum. Otherwise the status is `INSUFFICIENT`. Game bands use the same integer-thirds thresholds as the SJT bands.

## Integrating SJT and game evidence

When the candidate completes the assessment, the system extracts game features and scores, then writes one evidence record per dimension.

For each dimension, the game component is the average of the usable game-relative values:

```text
game-relative(dimension) = average(relative values of usable games for that dimension)
delta = abs(SJT-relative - game-relative)
```

`delta` is a difference between the two methods. It is not a measure of honesty, reliability, validity, or candidate quality.

| Rule | Result |
| --- | --- |
| SJT missing | Relationship: `NOT_AVAILABLE`; confidence: `LIMITED` |
| No usable game evidence | Relationship: `NOT_ENOUGH_EVIDENCE` |
| `delta <= 0.15` | Relationship: `ALIGNED` |
| `0.15 < delta <= 0.30` | Relationship: `PARTLY_ALIGNED` |
| `delta > 0.30` | Relationship: `DIFFERENT` |

Confidence is `LIMITED` if the SJT is incomplete, fewer than two usable games exist for the dimension, or the session has a critical quality flag. With sufficient data, a pair of game scores is `CONSISTENT` if their spread is at most `0.33`; consistency starts confidence at `SUBSTANTIAL`, otherwise `MODERATE`. Increasing delta can reduce that confidence to `MODERATE` or `LIMITED`.

Critical flags include sequence conflict, telemetry-cap reached, SJT conflict, oversized telemetry event, and interruption. Evidence records are versioned so a forced recalculation supersedes, rather than overwrites, prior evidence.

## What `research.html` presents

### Access and list view

`research.html` is an administrator-only recruiter interface. Its session registry is chronological. The server prohibits query parameters intended to sort, filter, rank, or search candidates by psychometric evidence; it also prohibits a single overall score.

### Individual dossier

Opening one candidate produces a dossier with:

1. Candidate/session overview, consent state, interview booking, duration, and telemetry-event total.
2. An explicit safeguard notice: the profile is provisional, within-person, and not a selection or automated-hiring output.
3. A seven-row “Evidence by parameter” table showing SJT relative value, game relative value, delta, relationship, confidence, and a descriptive observed-behavior summary.
4. A “Key observations & method triangulation” panel for the largest method difference, confidence distribution, and completeness.
5. Separate activity-record tables for the 14 candidate-core games and the seven research-bank games. These tables describe recorded activity counts; bank games normally appear as not derived.

The dossier can sort the **seven dimensions within the one selected candidate** by SJT relative value, game relative value, or delta. This is not a ranking of candidates against each other. The API labels the profile `WITHIN_PERSON_RELATIVE_PROFILE`, declares calibration, reliability, and validity as not estimated, and explicitly prohibits a single score.

## Data lineage

```text
candidate choices/actions
  -> sjt_responses and telemetry_events
  -> features and game_scores
  -> evidence (one versioned record per dimension)
  -> admin-only research dossier
```

Relevant D1 records are `recruit_sessions`, `consent_records`, `task_assignments`, `warmup_baselines`, `sjt_responses`, `telemetry_events`, `features`, `game_scores`, `evidence`, `data_quality_flags`, `interview_bookings`, and `recruiter_access_logs`.

## Verification and maintenance checks

When changing this isolated domain, preserve these checks:

- `tests/sjt_scoring.test.ts` verifies public-key redaction, SJT scoring bounds, and banding.
- `tests/telemetry_evidence.test.ts` verifies evidence relationships, confidence, and telemetry behavior.
- `npm run test:hardening` runs the exhaustive SJT combinatorial harness; it verifies all 16,384 possible seven-scenario/four-option response profiles remain bounded and banded correctly.
- `npm test` and `npm run typecheck` must remain green.

The recruitment/research domain is intentionally isolated. A visual or general frontend refactor must not change its client flow, scoring, telemetry, Latin-Square allocation, or dossier safeguards unless that is the explicit task.

## Historical-note

The repository history contains removed audit reports under `docs/audits/`, including `final-system-audit-qoder-2026-10-29.md`. They contain useful historical analysis, but this document is the focused reference for the current files listed above. The current battery is seven worlds, 14 candidate-core games, and seven research-bank games—not 14 separately rendered worlds.
