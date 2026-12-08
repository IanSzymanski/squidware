// Drill style profiles (editable JSON data): step-size bands by tempo, spacing, staging and phasing rules.
import type { SectionKind } from './cast';
import dci from './profiles/dci-world-class.json';
import hs from './profiles/high-school.json';
import indoor from './profiles/indoor.json';
import college from './profiles/college-band.json';

export interface LintProfile {
  name: string; title: string; notes?: string;
  stepSize: { kinds: SectionKind[]; direction: 'forward' | 'backward' | 'sideways' | 'any'; bands: [number, number][] }[];
  interval: { unevenRatio: number; crampedSteps: number }; frontSideline: { marchingClearanceYards: number };
  guard: { setMinimumYards: number; moveMinimumYards: number }; soloist: { laneYards: number; depthYards: number };
  hold: { maxStaticCounts: number; maxSectionStaticCounts?: number }; repeat: { meanYards: number; shapeTolerance?: number; outlineTolerance?: number; minCounts?: number }; sectionSplit: { gapYards: number }; edges: { marginYards: number };
  phasing?: { bands: [number, number][] }; interleave?: { impactCohesion: number; noteCohesion: number };
  /** Closest a pass may come, by what the marchers carry (yards). */
  passes?: { winds: number; battery: number; guard: number };
  /** Staging checks: what counts as the same place and shape, how much framing the guard may do, how centred the battery may stay, how far apart basses may stand. */
  staging?: { regionYards?: number; shapeYards?: number; guardFrameShare?: number; batteryCentreYards?: number; batteryCentreShare?: number; bassGapYards?: number };
  /** Strides past stepsPer5 above aboveTempo are legal but cost the winds' sound: an info note. */
  soundStride?: { aboveTempo: number; stepsPer5: number };
  downbeats: boolean; backfieldImpact: { keywords: string[]; brassBehindBackHash: number };
  exceptions: { rule: string; sets?: number[]; performers?: string[]; reason: string }[];
}
export const PROFILES: Record<string, LintProfile> = Object.fromEntries([dci, hs, indoor, college].map(p => [p.name, p as unknown as LintProfile]));
export function limitFor(profile: LintProfile, kind: SectionKind, direction: string, tempo: number): number | undefined {
  const rule = profile.stepSize.find(r => r.kinds.includes(kind) && (r.direction === direction || r.direction === 'any')) ?? profile.stepSize.find(r => r.kinds.includes(kind) && r.direction === 'forward');
  return rule?.bands.find(([max]) => tempo <= max)?.[1];
}
