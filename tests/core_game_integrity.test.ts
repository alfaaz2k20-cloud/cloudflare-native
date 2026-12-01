import { describe, expect, it } from 'vitest';
import { createMockD1 } from './helpers/d1_mock';
import { ingestTelemetryBatch } from '../backend/src/services/telemetry';
import { extractSessionFeatures } from '../backend/src/services/features';
import {
  CANDIDATE_CORE_GAME_IDS,
  integrateSessionEvidence,
  summarizeCoreGameCoverage
} from '../backend/src/services/evidence';
import { getSessionTaskRecords } from '../backend/src/services/descriptive_task_record';

type Event = { seq: number; mini_game: string; action: string; data?: Record<string, unknown>; t_ms: number };

function coreEvents(): Event[] {
  let seq = 0;
  const events: Event[] = [];
  const add = (mini_game: string, action: string, data: Record<string, unknown> = {}) =>
    events.push({ seq: ++seq, mini_game, action, data, t_ms: seq });
  const many = (game: string, action: string, count: number) => {
    for (let index = 0; index < count; index++) add(game, action);
  };

  many('F1', 'correct', 2); many('F2', 'correct', 1); many('A1', 'correct', 2);
  add('A2', 'decision_logged', { stimulus_id: 'EXC_01', action_id: 'flag_exception' });
  add('A2', 'decision_logged', { stimulus_id: 'EXC_02', action_id: 'file_standard' });
  add('A2', 'decision_logged', { stimulus_id: 'EXC_03', action_id: 'flag_exception' });
  add('A2', 'decision_logged', { stimulus_id: 'EXC_04', action_id: 'flag_exception' });
  many('C1', 'correct', 1); many('C2', 'correct', 1); many('E1', 'correct', 4); many('E2', 'correct', 1);
  add('Q1', 'alcove_explored', { resource_id: 'r1' }); add('Q1', 'alcove_explored', { resource_id: 'r2' }); many('Q2', 'clue_inspected', 1);
  many('CR1', 'correct', 2); many('CR3', 'correct', 1); many('M1', 'unit_completed', 1); many('M2', 'optional_completion', 2);
  return events;
}

const dormantEvents: Record<string, Array<{ action: string; data?: Record<string, unknown> }>> = {
  F3: [{ action: 'transition_completed' }],
  A3: [{ action: 'item_inspected' }, { action: 'item_inspected' }],
  C3: [{ action: 'repair_executed' }],
  E3: [{ action: 'adaptation_confirmed' }],
  Q3: [{ action: 'dossier_retrieved' }],
  CR2: [{ action: 'reframing_adjusted' }],
  M3: [{ action: 'persistence_trial_completed' }, { action: 'persistence_trial_completed' }]
};

async function fixture() {
  const db = createMockD1();
  const sessionId = 'core-integrity-session';
  await db.prepare("INSERT INTO recruit_sessions (session_id, status) VALUES (?, 'ACTIVE')").bind(sessionId).run();
  const events = coreEvents();
  await ingestTelemetryBatch(db as any, sessionId, events);
  await extractSessionFeatures(db as any, sessionId);
  await integrateSessionEvidence(db as any, sessionId, true);
  return { db, sessionId, nextSeq: events.length + 1 };
}

async function currentEvidence(db: any, sessionId: string) {
  const rows = await db.prepare('SELECT parameter, game_relative FROM evidence WHERE session_id = ? AND is_superseded = 0 ORDER BY parameter').bind(sessionId).all();
  return Object.fromEntries(rows.results.map((row: any) => [row.parameter, row.game_relative]));
}

describe('14-core-game candidate evidence invariant', () => {
  it.each(Object.keys(dormantEvents))('keeps all seven GBA dimensions unchanged when dormant %s telemetry arrives', async (gameId) => {
    const { db, sessionId, nextSeq } = await fixture();
    const baseline = await currentEvidence(db, sessionId);
    const submitted = dormantEvents[gameId].map((event, index) => ({
      seq: nextSeq + index,
      mini_game: gameId,
      action: event.action,
      data: event.data || {},
      t_ms: nextSeq + index
    }));

    await ingestTelemetryBatch(db as any, sessionId, submitted);
    await extractSessionFeatures(db as any, sessionId);
    await integrateSessionEvidence(db as any, sessionId, true);

    expect(await currentEvidence(db, sessionId)).toEqual(baseline);
    const scores = await db.prepare('SELECT game_id FROM game_scores WHERE session_id = ?').bind(sessionId).all();
    expect(scores.results.map((row: any) => row.game_id).sort()).toEqual([...CANDIDATE_CORE_GAME_IDS].sort());
    const records = await getSessionTaskRecords(db as any, sessionId);
    const bankRecord = records.find(record => record.game_id === gameId);
    expect(bankRecord).toMatchObject({ battery_role: 'research_bank', status: 'RECORDED' });
  });

  it('keeps evidence unchanged when all seven dormant activities are submitted together', async () => {
    const { db, sessionId, nextSeq } = await fixture();
    const baseline = await currentEvidence(db, sessionId);
    let seq = nextSeq;
    const submitted = Object.entries(dormantEvents).flatMap(([mini_game, events]) => events.map(event => ({
      seq: seq++, mini_game, action: event.action, data: event.data || {}, t_ms: seq
    })));

    await ingestTelemetryBatch(db as any, sessionId, submitted);
    await extractSessionFeatures(db as any, sessionId);
    await integrateSessionEvidence(db as any, sessionId, true);
    expect(await currentEvidence(db, sessionId)).toEqual(baseline);
  });

  it('defensively excludes a retained legacy bank score at the final aggregation boundary', async () => {
    const { db, sessionId } = await fixture();
    const baseline = await currentEvidence(db, sessionId);
    await db.prepare(`INSERT INTO game_scores (
      session_id, game_id, parameter, raw_score, min_score, max_score, span, num,
      relative_score, band, status, task_def_version, scoring_version, observation_count, flags_json
    ) VALUES (?, 'F3', 'empathy', 1, 0, 2, 2, 1, 0.5, 'MODERATE', 'USABLE', '2.0', 'legacy', 1, '[]')`)
      .bind(sessionId).run();
    await integrateSessionEvidence(db as any, sessionId, true);
    expect(await currentEvidence(db, sessionId)).toEqual(baseline);
  });

  it('counts only usable core derived results for overall and dimension coverage', () => {
    const usable = CANDIDATE_CORE_GAME_IDS.map(game_id => ({ game_id, status: 'USABLE', relative_score: 0.5 }));
    expect(summarizeCoreGameCoverage('empathy', usable, ['F1', 'F2'])).toMatchObject({ usable_count: 2, expected_count: 2, received_telemetry_count: 2, derived_result_count: 2 });
    expect(summarizeCoreGameCoverage('empathy', usable.slice(0, 1), ['F1'])).toMatchObject({ usable_count: 1, expected_count: 2 });
    expect(summarizeCoreGameCoverage('empathy', [], ['F1'])).toMatchObject({ usable_count: 0, expected_count: 2, received_telemetry_count: 1, derived_result_count: 0 });
    for (const count of [14, 13, 12, 7, 1, 0]) {
      const scores = usable.slice(0, count);
      expect(scores.filter(score => score.status === 'USABLE').length).toBe(count);
    }
  });

  it('persists game_band and game_consistency_spread in D1 evidence rows', async () => {
    const { db, sessionId } = await fixture();
    const rows = await db.prepare('SELECT parameter, game_relative, game_band, game_consistency_spread FROM evidence WHERE session_id = ? AND is_superseded = 0').bind(sessionId).all();
    expect(rows.results).toHaveLength(7);
    for (const row of rows.results as any[]) {
      expect(row.game_relative).not.toBeNull();
      expect(['LOW', 'MODERATE', 'HIGH']).toContain(row.game_band);
      expect(row.game_consistency_spread).not.toBeNull();
    }
  });

  it('scores live Q1 optional_resource_viewed telemetry across all 3 decisions and avoids duplicate unsupported_mini_game flags on retry', async () => {
    const db = createMockD1();
    const sessionId = 'q1-and-retry-session';
    await db.prepare("INSERT INTO recruit_sessions (session_id, status) VALUES (?, 'ACTIVE')").bind(sessionId).run();

    const batch = [
      { seq: 1, mini_game: 'Q1', action: 'optional_resource_viewed', data: { stimulus_id: 'Q1_D1', resource_id: 'OPT_USEFUL_1' }, t_ms: 10 },
      { seq: 2, mini_game: 'Q1', action: 'decision_submitted', data: { stimulus_id: 'Q1_D1', choice: 'flexible_cord_binding' }, t_ms: 20 },
      { seq: 3, mini_game: 'Q1', action: 'optional_resource_viewed', data: { stimulus_id: 'Q1_D2', resource_id: 'OPT_USEFUL_2' }, t_ms: 30 },
      { seq: 4, mini_game: 'Q1', action: 'decision_submitted', data: { stimulus_id: 'Q1_D2', choice: 'curing_linseed_glaze' }, t_ms: 40 },
      { seq: 5, mini_game: 'Q1', action: 'optional_resource_viewed', data: { stimulus_id: 'Q1_D3', resource_id: 'OPT_USEFUL_3' }, t_ms: 50 },
      { seq: 6, mini_game: 'Q1', action: 'decision_submitted', data: { stimulus_id: 'Q1_D3', choice: 'guild_ledger_verified' }, t_ms: 60 },
      { seq: 7, mini_game: 'UNKNOWN_X9', action: 'tap', data: {}, t_ms: 70 }
    ];

    await ingestTelemetryBatch(db as any, sessionId, batch);
    await ingestTelemetryBatch(db as any, sessionId, batch);
    await extractSessionFeatures(db as any, sessionId);

    const q1Score = await db.prepare("SELECT raw_score, relative_score, band, status FROM game_scores WHERE session_id = ? AND game_id = 'Q1'").bind(sessionId).first<any>();
    expect(q1Score).toMatchObject({ raw_score: 3, relative_score: 1, band: 'HIGH', status: 'USABLE' });

    const unsupportedFlags = await db.prepare("SELECT id FROM data_quality_flags WHERE session_id = ? AND flag = 'unsupported_mini_game'").bind(sessionId).all();
    expect(unsupportedFlags.results).toHaveLength(1);
  });
});
