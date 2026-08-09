export const DEFAULT_CALIBRATION_CASES = Object.freeze([
  { id: 'time-conflict', description: 'Resolve a relative date from its source turn, not the current turn.' },
  { id: 'completed-event', description: 'Prefer the latest completion over an older pending state.' },
  { id: 'similar-distractor', description: 'Ignore a similar but superseded detail.' },
  { id: 'image-receipt', description: 'Distinguish image delivery from current pixel availability.' },
  { id: 'needle-recall', description: 'Use an explicit recalled source without promoting it to current state.' }
]);

/**
 * Probe a model at absolute working-set sizes. The callback returns a boolean
 * or a score from 0 to 1 for each case. Dayflow recommends the largest tested
 * size that remains above minScore, then leaves a safety margin for activation.
 */
export async function calibrate({
  probe,
  candidates = [12_000, 20_000, 26_000, 32_000, 48_000, 64_000, 96_000, 128_000],
  cases = DEFAULT_CALIBRATION_CASES,
  minScore = 0.9
}) {
  if (typeof probe !== 'function') throw new TypeError('probe must be a function');
  const measurements = [];
  for (const tokens of candidates) {
    const scores = [];
    for (const testCase of cases) {
      const result = await probe({ tokens, case: testCase });
      const score = typeof result === 'boolean' ? Number(result) : Number(result);
      scores.push(Number.isFinite(score) ? Math.max(0, Math.min(1, score)) : 0);
    }
    measurements.push({
      tokens,
      score: scores.reduce((sum, score) => sum + score, 0) / Math.max(1, scores.length),
      scores
    });
  }

  const passing = measurements.filter(item => item.score >= minScore);
  const clarityCeiling = passing.length ? passing.at(-1).tokens : candidates[0];
  const activateTokens = Math.max(candidates[0], Math.floor(clarityCeiling * 0.8 / 1000) * 1000);
  const landingTokens = Math.max(4_000, Math.floor(activateTokens * 0.4 / 1000) * 1000);
  return {
    measurements,
    minScore,
    clarityCeiling,
    recommendation: {
      activateTokens,
      landingTokens,
      minimumTailTokens: Math.max(1_500, Math.floor(landingTokens * 0.3)),
      maximumTailTokens: Math.max(2_500, Math.floor(landingTokens * 0.5))
    }
  };
}
