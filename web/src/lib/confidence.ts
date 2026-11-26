import type { DefaultsResponse, RunResponse } from '../api/types';

export type DataConfidence = {
  aShare: number | null;
  referenceN: number | null;
  lowConfidence: boolean;
  smallSample: boolean;
  smallestSample: number | null;
};

export function computeDataConfidence(
  defaults: DefaultsResponse | null,
  result: RunResponse | null,
): DataConfidence {
  const aShare =
    result?.variance_by_tag.find((item) => item.tag === 'A')?.share ?? null;
  const referenceN = defaults?.preset.reference_sample_size ?? null;
  const inputs = result?.resolved.inputs ?? defaults?.inputs ?? [];
  const referenceSamples = inputs
    .filter((input) => input.tag === 'R' && input.sample_size !== null)
    .map((input) => input.sample_size as number);
  const candidates = [referenceN, ...referenceSamples].filter(
    (value): value is number => typeof value === 'number' && Number.isFinite(value),
  );
  const smallestSample = candidates.length > 0 ? Math.min(...candidates) : null;
  const smallSample = smallestSample !== null && smallestSample < 8;
  const lowConfidence = aShare !== null && aShare > 0.5;
  return { aShare, referenceN, lowConfidence, smallSample, smallestSample };
}
