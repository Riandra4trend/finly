import { CorpusSample, type TCorpusSample, type TCorpusSampleInput } from './corpus.ts';

const SAMPLE_INPUTS: readonly TCorpusSampleInput[] = [];

export const VERIFIED_SAMPLES: readonly TCorpusSample[] = SAMPLE_INPUTS.map((s): TCorpusSample => CorpusSample.parse(s));
