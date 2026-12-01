import { describe, expect, it } from 'vitest';
import { buildInterpretation, buildWithinPersonProfile, interpretDimension, standardCompetitionRanks } from '../backend/src/services/interpretation';
import { CORE_EVIDENCE_SCORING_VERSION } from '../backend/src/services/evidence';

const bands = ['LOW', 'MODERATE', 'HIGH'] as const;
const base = (overrides: Record<string, unknown> = {}) => ({
  parameter: 'empathy', display_name: 'Empathy', sjt_relative: 0.5, sjt_band: 'MODERATE' as const,
  gba_relative: 0.5, gba_band: 'MODERATE' as const, relationship: 'ALIGNED', confidence: 'SUBSTANTIAL',
  coverage: { usable_count: 2, expected_count: 2 }, data_quality_flags: [], scoring_version: CORE_EVIDENCE_SCORING_VERSION,
  ...overrides
});

describe('deterministic interpretation', () => {
  it.each(bands.flatMap(sjt => bands.map(gba => [sjt, gba])))('handles %s / %s deterministically', (sjt, gba) => {
    const result = interpretDimension(base({ sjt_band: sjt, gba_band: gba }));
    expect(result.cross_method_status).toBe('AVAILABLE');
    expect(result.applied_rule_ids).toContain(`BAND_${sjt[0]}${gba[0]}`);
    expect(result.cross_method_interpretation).not.toMatch(/candidate is naturally|candidate should|should assign this candidate/i);
  });

  it('contains all seven distinct operational definitions, active-game descriptions, and prompts', () => {
    const expected = {
      empathy: ['F1 Cue Detection', 'F2 Ambiguous Cue'],
      conscientiousness: ['A1 Classification', 'A2 Exception Handling'],
      collaborative_spirit: ['C1 Resource Cooperation', 'C2 Coordination'],
      emotional_agility: ['E1 Rule Shift', 'E2 Setback Recovery'],
      curiosity: ['Q1 Information Seeking', 'Q2 Investigation Under Uncertainty'],
      creative_initiative: ['CR1 Open Construction', 'CR3 Unspecified Tool Use'],
      motivation: ['M1 Minimum Completed', 'M2 Optional Continuation']
    };
    for (const [parameter, gameLabels] of Object.entries(expected)) {
      const result = interpretDimension(base({ parameter, display_name: parameter }));
      expect(result.operational_definition).toBeTruthy();
      expect(result.source_task_description).toContain(gameLabels[0]);
      expect(result.source_task_description).toContain(gameLabels[1]);
      expect(result.human_review_prompts[0]).toBeTruthy();
      expect(result.dimension_interpretation).toContain('SJT contributes evidence');
    }
  });

  it('uses SJT minus GBA for signed gaps and preserves exact delta boundaries', () => {
    expect(interpretDimension(base({ sjt_relative: 0.65, gba_relative: 0.5 })).signed_gap).toBe(0.15);
    expect(interpretDimension(base({ sjt_relative: 0.5, gba_relative: 0.65 })).signed_gap).toBe(-0.15);
    expect(interpretDimension(base({ sjt_relative: 0.5, gba_relative: 0.5 })).signed_gap).toBe(0);
    expect(interpretDimension(base({ sjt_relative: 0.649999, gba_relative: 0.5 })).absolute_delta).toBe(0.149999);
    expect(interpretDimension(base({ sjt_relative: 0.650001, gba_relative: 0.5 })).absolute_delta).toBe(0.150001);
    expect(interpretDimension(base({ sjt_relative: 0.8, gba_relative: 0.5 })).absolute_delta).toBe(0.3);
    expect(interpretDimension(base({ sjt_relative: 0.799999, gba_relative: 0.5 })).absolute_delta).toBe(0.299999);
    expect(interpretDimension(base({ sjt_relative: 0.800001, gba_relative: 0.5 })).absolute_delta).toBe(0.300001);
  });

  it('keeps relationship labels separate and explains their current operational meaning', () => {
    expect(interpretDimension(base({ relationship: 'ALIGNED' })).cross_method_interpretation).toContain('current alignment boundary');
    expect(interpretDimension(base({ relationship: 'PARTLY_ALIGNED' })).cross_method_interpretation).toContain('partially convergent evidence');
    expect(interpretDimension(base({ relationship: 'DIFFERENT' })).cross_method_interpretation).toContain('further human exploration');
  });

  it('suppresses cross-method claims for missing, partial, flagged, and legacy evidence', () => {
    expect(interpretDimension(base({ sjt_relative: null, sjt_band: null })).cross_method_status).toBe('NOT_AVAILABLE');
    expect(interpretDimension(base({ gba_relative: null, gba_band: null })).cross_method_status).toBe('NOT_AVAILABLE');
    expect(interpretDimension(base({ coverage: { usable_count: 1, expected_count: 2 } })).cross_method_status).toBe('PARTIAL_GBA_EVIDENCE');
    expect(interpretDimension(base({ data_quality_flags: ['seq_conflict'] })).cross_method_status).toBe('DATA_QUALITY_LIMITED');
    expect(interpretDimension(base({ scoring_version: 'game_sjt_scoring_v1' })).cross_method_status).toBe('HISTORICAL_LIMITATION');
    expect(interpretDimension(base({ scoring_version: 'game_sjt_scoring_v2_core14' })).cross_method_status).toBe('HISTORICAL_LIMITATION');
    expect(interpretDimension(base({ confidence: 'LIMITED' })).cross_method_status).toBe('LIMITED_EVIDENCE');
    expect(interpretDimension(base({ confidence: 'MODERATE' })).cross_method_interpretation).toContain('tentatively suggests');
    const infoFlagged = interpretDimension(base({ data_quality_flags: ['unsupported_mini_game'] }));
    expect(infoFlagged.cross_method_status).toBe('AVAILABLE');
    expect(infoFlagged.data_quality_warnings.some((w: string) => w.includes('unsupported_mini_game'))).toBe(true);
  });

  it('is repeatable and produces all 21 specific cautious pair libraries', () => {
    const parameters = ['empathy', 'conscientiousness', 'collaborative_spirit', 'emotional_agility', 'curiosity', 'creative_initiative', 'motivation'];
    const input = parameters.map(parameter => base({ parameter, display_name: parameter.replace(/_/g, ' ') }));
    const first = buildInterpretation(input);
    const second = buildInterpretation(input);
    expect(first).toEqual(second);
    expect(first.cross_parameter_observations).toHaveLength(21);
    expect(first.cross_parameter_observations.every((item: any) => item.work_pattern && item.human_review_prompt && /not a statistical correlation/i.test(item.caution))).toBe(true);
    const partial = buildInterpretation([base({ coverage: { usable_count: 1, expected_count: 2 } }), ...input.slice(1)]);
    expect(partial.cross_parameter_observations.filter((item: any) => item.parameters.includes('empathy')).every((item: any) => item.status === 'SJT_ONLY')).toBe(true);
    const elevated = buildInterpretation(input.map(item => ({ ...item, sjt_band: 'HIGH' as const, gba_band: 'HIGH' as const })));
    expect(elevated.cross_parameter_observations.every((item: any) => item.co_elevated_in_sjt && item.co_elevated_in_gba)).toBe(true);
    const limited = buildInterpretation([base({ confidence: 'LIMITED' }), ...input.slice(1)]);
    expect(limited.cross_parameter_observations.filter((item: any) => item.parameters.includes('empathy')).every((item: any) => item.status === 'SUPPRESSED_LIMITED_EVIDENCE')).toBe(true);
    const legacy = buildInterpretation([base({ scoring_version: 'game_sjt_scoring_v1' }), ...input.slice(1)]);
    expect(legacy.cross_parameter_observations.filter((item: any) => item.parameters.includes('empathy')).every((item: any) => item.status === 'HISTORICAL_LIMITATION')).toBe(true);
  });

  it('uses standard competition ranking, rank movement, and complete-profile guards', () => {
    expect(Object.fromEntries(standardCompetitionRanks([
      { parameter: 'a', value: 0.8 }, { parameter: 'b', value: 0.8 }, { parameter: 'c', value: 0.6 }
    ]))).toEqual({ a: 1, b: 1, c: 3 });
    const parameters = ['empathy', 'conscientiousness', 'collaborative_spirit', 'emotional_agility', 'curiosity', 'creative_initiative', 'motivation'];
    const profile = buildWithinPersonProfile(parameters.map((parameter, index) => base({ parameter, sjt_relative: 0.9 - index * 0.1, gba_relative: 0.3 + index * 0.1 })));
    expect(profile.status).toBe('AVAILABLE');
    expect(profile.sjt.top_two_margin).toBe(0.1);
    expect(profile.rank_movement.empathy).toBe(6);
    expect(buildWithinPersonProfile(parameters.slice(0, 6).map(parameter => base({ parameter }))).status).toBe('INCOMPLETE');
  });
});
