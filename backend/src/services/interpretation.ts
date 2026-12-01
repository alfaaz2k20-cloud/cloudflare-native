import { CORE_EVIDENCE_SCORING_VERSION, CRITICAL_QUALITY_FLAGS } from './evidence';

export const INTERPRETATION_VERSION = 'deterministic_interpretation_v1';

type Band = 'LOW' | 'MODERATE' | 'HIGH';
type Coverage = { usable_count: number; expected_count: number };

interface MethodProfile {
  status: 'AVAILABLE' | 'INCOMPLETE';
  ranks: Record<string, number>;
  top_two_margin: number | null;
  top_dimensions?: string[];
  summary: string;
}

export interface DimensionEvidenceInput {
  parameter: string;
  display_name: string;
  sjt_relative: number | null;
  sjt_band: Band | null;
  gba_relative: number | null;
  gba_band: Band | null;
  relationship: string;
  confidence: string;
  coverage: Coverage;
  data_quality_flags?: string[];
  scoring_version?: string | null;
  evidence_version?: number | null;
}

const DIMENSIONS: Record<string, { definition: string; games: string; sjt: string; prompt: string; caution: string }> = {
  empathy: {
    definition: 'recognizing, interpreting, and sensitively responding to others’ emotional and practical needs',
    games: 'The Frequency: F1 Cue Detection and F2 Ambiguous Cue, sampling cue recognition and inquiry in simulated interactions',
    sjt: 'judgement about another person’s needs, context, and appropriate follow-up',
    prompt: 'Describe a time you had to understand someone’s needs before responding. What did you notice, what did you ask, and how did you check your interpretation?',
    caution: 'Simulated cues do not establish real-world empathic concern.'
  },
  conscientiousness: {
    definition: 'being reliable and methodical, verifying information under uncertainty, and following through',
    games: 'The Archive: A1 Classification and A2 Exception Handling, sampling accuracy, checking, and rule-following in structured tasks',
    sjt: 'judgement about responsibility, process, and follow-through',
    prompt: 'Tell us about a task where accuracy mattered. How did you check your work and what did you do when something did not fit the expected pattern?',
    caution: 'Short task accuracy does not establish real-world reliability or integrity.'
  },
  collaborative_spirit: {
    definition: 'sharing space, synchronizing effort, and adapting toward an interdependent outcome',
    games: 'The Shared Canvas: C1 Resource Cooperation and C2 Coordination, sampling simulated resource-sharing and coordination decisions',
    sjt: 'judgement about collective work and reciprocal responsibility',
    prompt: 'Describe a shared task where people had competing priorities. How did you coordinate, communicate and reach an outcome?',
    caution: 'A single-user simulation does not establish communication, negotiation, or conflict-resolution capability.'
  },
  emotional_agility: {
    definition: 'maintaining composure and adapting constructively through ambiguity, setbacks, or changes',
    games: 'The Shifting Grid: E1 Rule Shift and E2 Setback Recovery, sampling adaptive task response under changing conditions',
    sjt: 'judgement about response under changing or difficult circumstances',
    prompt: 'Tell us about a time plans changed or a setback occurred. How did you respond, and what helped you adjust?',
    caution: 'The current tasks are more directly about adaptation than emotion itself; they do not establish emotional stability or clinical resilience.'
  },
  curiosity: {
    definition: 'seeking information and alternative perspectives without an immediate instrumental reward',
    games: 'The Hidden Gallery: Q1 Information Seeking and Q2 Investigation Under Uncertainty, sampling observable exploration and information seeking',
    sjt: 'judgement about inquiry, learning, and seeking context',
    prompt: 'Describe something unfamiliar you investigated because you wanted to understand it. What did you explore and what did you learn?',
    caution: 'Task exploration can be affected by time, interface familiarity, instructions, and the perceived value of optional information.'
  },
  creative_initiative: {
    definition: 'experimenting and applying unconventional solutions when standard procedures fail',
    games: 'The Broken Tool: CR1 Open Construction and CR3 Unspecified Tool Use, sampling experimentation and method adaptation within constraints',
    sjt: 'judgement about initiative and constructive problem solving',
    prompt: 'Tell us about a problem where the usual approach did not work. What alternative did you try, how did you test it and what happened?',
    caution: 'Task-specific combinations do not establish general creative talent.'
  },
  motivation: {
    definition: 'sustaining voluntary effort beyond minimum requirements for the collective',
    games: 'The Repetition: M1 Minimum Completed and M2 Optional Continuation, sampling voluntary continuation and additional task effort beyond mandatory completion',
    sjt: 'judgement about sustained contribution and responsibility',
    prompt: 'What helps you sustain a voluntary commitment over time? How do you balance contribution with your other responsibilities?',
    caution: 'These activities sample task-level persistence, not the full range of volunteer motivations or long-term commitment.'
  }
};

const BAND_COMBINATION_RULES: Record<string, { id: string; text: string }> = {
  'HIGH|HIGH': { id: 'BAND_HH', text: 'Convergent higher relative results: both methods placed this dimension in the HIGH band. This is a promising cross-method evidence pattern for the behaviours sampled; it is not proof of a stable trait.' },
  'HIGH|MODERATE': { id: 'BAND_HM', text: 'SJT band is one level higher. Judgement-scenario evidence is stronger than game-task evidence. Explore how the candidate translates judgement into action and whether task demands affected performance.' },
  'HIGH|LOW': { id: 'BAND_HL', text: 'SJT band is two levels higher. The methods provide sharply different band-level evidence. Check task records, comprehension, interface demands and behavioural examples before explaining the gap.' },
  'MODERATE|HIGH': { id: 'BAND_MH', text: 'GBA band is one level higher. Game-task evidence is stronger than judgement-scenario evidence. Explore practical examples and whether SJT wording or context obscured the intended response.' },
  'MODERATE|MODERATE': { id: 'BAND_MM', text: 'Convergent moderate relative results: both methods placed this dimension in the MODERATE band. The evidence is similar in band but may still vary in exact score and confidence.' },
  'MODERATE|LOW': { id: 'BAND_ML', text: 'SJT band is one level higher. Judgement evidence is stronger than game-task evidence. Explore task execution, time pressure, task mechanics and actual behavioural examples.' },
  'LOW|HIGH': { id: 'BAND_LH', text: 'GBA band is two levels higher. The methods provide sharply different band-level evidence. Explore task understanding, practical examples and whether the SJT scenario framing was appropriate.' },
  'LOW|MODERATE': { id: 'BAND_LM', text: 'GBA band is one level higher. Practical task evidence is stronger than SJT judgement evidence. Do not infer poor understanding or lack of interest; review scenario interpretation and context.' },
  'LOW|LOW': { id: 'BAND_LL', text: 'Convergent lower relative results: both methods placed this dimension in the LOW band. Treat as a potential development or exploration area, not a deficiency label.' }
};

function rounded(value: number): number {
  return Number(value.toFixed(6));
}

function isFullCoverage(coverage: Coverage): boolean {
  return coverage.expected_count === 2 && coverage.usable_count === 2;
}

function relationshipText(relationship: string): string {
  if (relationship === 'ALIGNED') return 'The two relative values fall within Alfaaz’s current alignment boundary. Both methods provide broadly similar numerical evidence for this dimension; this does not validate the construct or establish real-life consistency.';
  if (relationship === 'PARTLY_ALIGNED') return 'The values show a moderate difference under the current rule. The methods provide partially convergent evidence; review the task records and context rather than treating the candidate as unreliable.';
  if (relationship === 'DIFFERENT') return 'The values exceed the current difference boundary. The methods provide noticeably different evidence for this dimension; further human exploration is warranted, without inferring dishonesty, faking, or unsuitability.';
  return 'A cross-method relationship is not available from the current evidence.';
}

export function interpretDimension(input: DimensionEvidenceInput) {
  const descriptor = DIMENSIONS[input.parameter] || {
    definition: 'the operational behavior sampled by this assessment dimension',
    games: 'the active task games assigned to this dimension',
    sjt: 'the relevant situational trade-offs',
    prompt: 'Ask for a concrete example relevant to this dimension.',
    caution: 'The available task evidence is narrow and requires human review.'
  };
  const flags = input.data_quality_flags || [];
  const criticalFlags = flags.filter(flag => CRITICAL_QUALITY_FLAGS.has(flag));
  const completeCore = isFullCoverage(input.coverage);
  const hasSjt = input.sjt_relative !== null && input.sjt_band !== null;
  const hasGba = input.gba_relative !== null && input.gba_band !== null;
  const isLegacy = Boolean(input.scoring_version && input.scoring_version !== CORE_EVIDENCE_SCORING_VERSION);
  const warnings: string[] = [
    'GBA evidence is task-interaction telemetry submitted through the candidate assessment interface; it is not cryptographically verified behavioral observation.'
  ];
  if (input.coverage.usable_count === 0) warnings.push('No usable core-game evidence is available for this dimension.');
  else if (!completeCore) warnings.push(`Partial GBA evidence: ${input.coverage.usable_count} of ${input.coverage.expected_count} intended core games produced usable evidence.`);
  if (flags.length) warnings.push(`Data-quality flags require human review: ${flags.join(', ')}.`);
  if (isLegacy) warnings.push('Historical evidence used an earlier aggregation version; core-game eligibility cannot be newly verified without an explicit recomputation.');

  const result: any = {
    interpretation_version: INTERPRETATION_VERSION,
    parameter: input.parameter,
    operational_definition: descriptor.definition,
    sjt_evidence: hasSjt ? { relative: input.sjt_relative, band: input.sjt_band, sampled_behavior: descriptor.sjt } : null,
    gba_evidence: hasGba ? { relative: input.gba_relative, band: input.gba_band, sampled_behavior: descriptor.games } : null,
    coverage: input.coverage,
    confidence: input.confidence,
    confidence_note: 'Confidence is an evidence-sufficiency classification, not a reliability estimate, confidence interval, or probability of a trait.',
    data_quality_warnings: warnings,
    human_review_prompts: [descriptor.prompt],
    applied_rule_ids: [`DIM_${input.parameter.toUpperCase()}`, `COVERAGE_${input.coverage.usable_count}_OF_${input.coverage.expected_count}`],
    source_task_description: descriptor.games,
    dimension_interpretation: `Within Alfaaz, ${input.display_name} is operationalized as ${descriptor.definition}. The SJT contributes evidence from ${descriptor.sjt}; the active GBA records ${descriptor.games}. ${descriptor.caution}`,
    source_scoring_version: input.scoring_version ?? null,
    evidence_version: input.evidence_version ?? null
  };

  if (!hasSjt || !hasGba || !completeCore || criticalFlags.length > 0 || isLegacy || input.confidence === 'LIMITED') {
    result.cross_method_interpretation = null;
    result.cross_method_status = !hasSjt || !hasGba ? 'NOT_AVAILABLE' : (!completeCore ? 'PARTIAL_GBA_EVIDENCE' : (criticalFlags.length ? 'DATA_QUALITY_LIMITED' : (isLegacy ? 'HISTORICAL_LIMITATION' : 'LIMITED_EVIDENCE')));
    return result;
  }

  const signedGap = rounded(input.sjt_relative! - input.gba_relative!);
  const absoluteDelta = rounded(Math.abs(signedGap));
  const key = `${input.sjt_band}|${input.gba_band}`;
  const bandRule = BAND_COMBINATION_RULES[key];
  result.signed_gap = signedGap;
  result.absolute_delta = absoluteDelta;
  result.cross_method_status = 'AVAILABLE';
  const confidenceText = input.confidence === 'SUBSTANTIAL'
    ? 'The available session evidence supports this provisional pattern. It is not a psychometric reliability estimate or validated trait score.'
    : input.confidence === 'MODERATE'
      ? 'The available evidence tentatively suggests this pattern; verify it with an independent behavioural example in the interview.'
      : 'Interpretation is limited by the available evidence or quality context; prioritise human review over a substantive profile claim.';
  result.cross_method_interpretation = `${bandRule.text} ${relationshipText(input.relationship)} ${confidenceText}`;
  result.applied_rule_ids.push(bandRule.id, signedGap > 0 ? 'SIGNED_GAP_SJT_HIGHER' : (signedGap < 0 ? 'SIGNED_GAP_GBA_HIGHER' : 'SIGNED_GAP_EQUAL'));
  return result;
}

const PAIR_LIBRARY: Array<{ parameters: [string, string]; work_pattern: string; prompt: string }> = [
  { parameters: ['empathy', 'conscientiousness'], work_pattern: 'Considerate follow-through: noticing needs while checking details and completing agreed actions.', prompt: 'Ask how the candidate balanced a person’s immediate need with a process, deadline or safety requirement.' },
  { parameters: ['empathy', 'collaborative_spirit'], work_pattern: 'Person-aware coordination: considering others’ needs while working toward a shared outcome.', prompt: 'Ask how the candidate made space for a quieter teammate or resolved a misunderstanding.' },
  { parameters: ['empathy', 'motivation'], work_pattern: 'Prosocial concern alongside voluntary contribution.', prompt: 'Ask what kind of community contribution feels meaningful and what helps the candidate sustain it.' },
  { parameters: ['empathy', 'emotional_agility'], work_pattern: 'Sensitivity to others alongside adaptation during emotionally demanding or changing situations.', prompt: 'Ask how the candidate responds when another person is distressed and the situation changes.' },
  { parameters: ['empathy', 'curiosity'], work_pattern: 'Perspective-seeking: checking what another person needs rather than assuming.', prompt: 'Ask what questions the candidate uses to understand an unfamiliar community or beneficiary perspective.' },
  { parameters: ['empathy', 'creative_initiative'], work_pattern: 'Need-informed experimentation: developing alternatives with the affected person’s needs in mind.', prompt: 'Ask for an example of adapting an idea after listening to the people it was meant to serve.' },
  { parameters: ['conscientiousness', 'collaborative_spirit'], work_pattern: 'Dependable coordination: maintaining clear commitments, handovers and shared task progress.', prompt: 'Ask how the candidate communicates delays, tracks responsibilities and handles a missed handover.' },
  { parameters: ['conscientiousness', 'motivation'], work_pattern: 'Reliable follow-through alongside voluntary continuation. These are related but distinct: methodical completion is not the same as the reason for volunteering.', prompt: 'Ask what helps the candidate follow through when a task is repetitive or less immediately rewarding.' },
  { parameters: ['conscientiousness', 'emotional_agility'], work_pattern: 'Structured adaptation: maintaining task discipline while adjusting to changed rules or setbacks.', prompt: 'Ask how the candidate keeps track of commitments when priorities change unexpectedly.' },
  { parameters: ['conscientiousness', 'curiosity'], work_pattern: 'Systematic exploration: seeking information while recording, checking and organizing it.', prompt: 'Ask how the candidate checks the quality of information before using it.' },
  { parameters: ['conscientiousness', 'creative_initiative'], work_pattern: 'Disciplined experimentation: trying a new approach while checking constraints and consequences.', prompt: 'Ask how the candidate tests a new idea without losing track of quality or responsibilities.' },
  { parameters: ['collaborative_spirit', 'motivation'], work_pattern: 'Sustained contribution to shared work and collective goals.', prompt: 'Ask what the candidate does when a team project needs extra help or a contribution is not visible.' },
  { parameters: ['collaborative_spirit', 'emotional_agility'], work_pattern: 'Coordination through disagreement, changing conditions or setbacks.', prompt: 'Ask how the candidate handles disagreement while keeping a shared task moving.' },
  { parameters: ['collaborative_spirit', 'curiosity'], work_pattern: 'Collaborative learning: actively seeking and integrating other people’s viewpoints.', prompt: 'Ask how the candidate changes their view after receiving information from a teammate or community member.' },
  { parameters: ['collaborative_spirit', 'creative_initiative'], work_pattern: 'Co-creation: proposing or testing new approaches with others rather than acting unilaterally.', prompt: 'Ask for an example of developing an idea with a group and incorporating feedback.' },
  { parameters: ['motivation', 'emotional_agility'], work_pattern: 'Continued contribution while adapting to setbacks. Sustained effort should not be confused with ignoring limits or overwork.', prompt: 'Ask how the candidate decides whether to persist, seek support, renegotiate a task or pause.' },
  { parameters: ['motivation', 'curiosity'], work_pattern: 'Voluntary effort connected to learning, exploration or skill development.', prompt: 'Ask what the candidate wants to learn through volunteering and how they sustain that learning.' },
  { parameters: ['motivation', 'creative_initiative'], work_pattern: 'Self-started contribution and willingness to test improvements.', prompt: 'Ask what the candidate has initiated without being asked and how they secured agreement or support.' },
  { parameters: ['emotional_agility', 'curiosity'], work_pattern: 'Exploration under uncertainty: staying open to information when a familiar explanation no longer fits.', prompt: 'Ask how the candidate reacts when new information challenges an initial assumption.' },
  { parameters: ['emotional_agility', 'creative_initiative'], work_pattern: 'Adaptive experimentation: changing approach after an obstacle or failed attempt.', prompt: 'Ask for an example of a plan that failed and how the candidate revised it.' },
  { parameters: ['curiosity', 'creative_initiative'], work_pattern: 'Exploration translated into experimentation. Research finds a general association between curiosity and creativity, but this does not validate this pair as a candidate-specific scale.', prompt: 'Ask what the candidate discovered, what alternative they tested and what changed as a result.' }
];

export function standardCompetitionRanks(values: Array<{ parameter: string; value: number }>) {
  const sorted = [...values].sort((a, b) => b.value - a.value || a.parameter.localeCompare(b.parameter));
  const ranks = new Map<string, number>();
  let priorValue: number | null = null;
  let priorRank = 0;
  sorted.forEach((item, index) => {
    const rank = priorValue !== null && item.value === priorValue ? priorRank : index + 1;
    ranks.set(item.parameter, rank);
    priorValue = item.value;
    priorRank = rank;
  });
  return ranks;
}

function buildMethodProfile(dimensions: DimensionEvidenceInput[], method: 'sjt' | 'gba'): MethodProfile {
  const values = dimensions.flatMap(input => {
    const value = method === 'sjt' ? input.sjt_relative : input.gba_relative;
    const usable = method === 'sjt' || isFullCoverage(input.coverage);
    return value !== null && usable ? [{ parameter: input.parameter, value }] : [];
  });
  if (values.length !== 7) return { status: 'INCOMPLETE', ranks: {}, top_two_margin: null, summary: 'A complete seven-dimension profile is not available for this method.' };
  const ranks = standardCompetitionRanks(values);
  const sorted = [...values].sort((a, b) => b.value - a.value || a.parameter.localeCompare(b.parameter));
  const margin = rounded(sorted[0].value - sorted[1].value);
  return {
    status: 'AVAILABLE',
    ranks: Object.fromEntries(ranks),
    top_two_margin: margin,
    top_dimensions: sorted.filter(item => item.value === sorted[0].value).map(item => item.parameter),
    summary: margin === 0 ? 'The leading method-relative values are tied.' : 'The top-two numeric margin is displayed without a meaningful-separation threshold.'
  };
}

export function buildWithinPersonProfile(dimensions: DimensionEvidenceInput[]) {
  const sjt = buildMethodProfile(dimensions, 'sjt');
  const gba = buildMethodProfile(dimensions, 'gba');
  const rank_movement = sjt.status === 'AVAILABLE' && gba.status === 'AVAILABLE'
    ? Object.fromEntries(dimensions.map(input => [input.parameter, (gba.ranks[input.parameter] ?? 0) - (sjt.ranks[input.parameter] ?? 0)]))
    : {};
  return {
    status: sjt.status === 'AVAILABLE' && gba.status === 'AVAILABLE' ? 'AVAILABLE' : 'INCOMPLETE',
    sjt,
    gba,
    rank_movement,
    rank_movement_note: 'Positive movement means the dimension appears lower in the GBA ordering; negative movement means it appears higher. This is a descriptive ordering change, not a personality change.'
  };
}

export function buildCrossParameterObservations(inputs: DimensionEvidenceInput[]) {
  const byParameter = new Map(inputs.map(input => [input.parameter, input]));
  return PAIR_LIBRARY.map((entry, index) => {
    const [left, right] = entry.parameters;
    const a = byParameter.get(left);
    const b = byParameter.get(right);
    const aCritical = Boolean(a?.data_quality_flags?.some(flag => CRITICAL_QUALITY_FLAGS.has(flag)));
    const bCritical = Boolean(b?.data_quality_flags?.some(flag => CRITICAL_QUALITY_FLAGS.has(flag)));
    const isLegacy = Boolean(
      (a?.scoring_version && a.scoring_version !== CORE_EVIDENCE_SCORING_VERSION) ||
      (b?.scoring_version && b.scoring_version !== CORE_EVIDENCE_SCORING_VERSION)
    );
    const limited = !a || !b || a.confidence === 'LIMITED' || b.confidence === 'LIMITED' || aCritical || bCritical || isLegacy;
    const gbaAdequate = Boolean(a && b && isFullCoverage(a.coverage) && isFullCoverage(b.coverage) && a.gba_band && b.gba_band);
    const sjtAdequate = Boolean(a?.sjt_band && b?.sjt_band);
    const coElevatedSjt = Boolean(sjtAdequate && a!.sjt_band === 'HIGH' && b!.sjt_band === 'HIGH');
    const coElevatedGba = Boolean(gbaAdequate && a!.gba_band === 'HIGH' && b!.gba_band === 'HIGH');
    const status = isLegacy
      ? 'HISTORICAL_LIMITATION'
      : (limited ? 'SUPPRESSED_LIMITED_EVIDENCE' : (sjtAdequate && gbaAdequate ? 'AVAILABLE' : (sjtAdequate ? 'SJT_ONLY' : 'NOT_AVAILABLE')));
    return {
      parameters: entry.parameters,
      rule_id: `PAIR_${String(index + 1).padStart(2, '0')}_${left.toUpperCase()}_${right.toUpperCase()}`,
      status,
      work_pattern: entry.work_pattern,
      human_review_prompt: entry.prompt,
      method_bands: { sjt: [a?.sjt_band ?? null, b?.sjt_band ?? null], gba: [a?.gba_band ?? null, b?.gba_band ?? null] },
      co_elevated_in_sjt: coElevatedSjt,
      co_elevated_in_gba: coElevatedGba,
      limitation: isLegacy
        ? 'Pair narrative suppressed because at least one dimension uses a historical aggregation version.'
        : (limited
          ? 'Pair narrative suppressed because at least one dimension has LIMITED confidence or a data-quality concern. Review the underlying evidence and quality limitation.'
          : (!gbaAdequate ? 'GBA pair interpretation requires full intended core-game coverage for both dimensions.' : null)),
      caution: 'This is an interview lens for one candidate’s profile, not a statistical correlation, causal relationship, latent factor, personality type, or role-fit conclusion.'
    };
  });
}

export function buildInterpretation(dimensions: DimensionEvidenceInput[]) {
  const interpreted = dimensions.map(interpretDimension);
  return {
    interpretation_version: INTERPRETATION_VERSION,
    signed_gap_convention: 'SJT_relative - GBA_relative',
    dimensions: interpreted,
    within_person_profile: buildWithinPersonProfile(dimensions),
    cross_parameter_observations: buildCrossParameterObservations(dimensions),
    role_evaluation_note: 'These prompts support structured human review only. They do not assign roles, calculate suitability, or rank candidates.'
  };
}
