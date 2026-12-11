// Cut assignment: sticky per device, balanced per round. Pure: no npm or base44 imports.

export type ExistingSession = { deviceKey: string; cutId: string; round: number };

export function chooseCut(args: {
  round: 1 | 2;
  deviceKey: string;
  existing: ExistingSession[];
  round1CutIds: string[];
  originalCutId: string | null;
  thirdCutId: string | null;
  rand?: () => number;
}): { cutId: string; reused: boolean } | { error: string } {
  const { round, deviceKey, existing, rand = Math.random } = args;

  // One cut per person per study: a device seen in any round keeps its cut.
  const seen = existing.find((x) => x.deviceKey === deviceKey);
  if (seen) return { cutId: seen.cutId, reused: true };

  let candidates: string[];
  if (round === 1) {
    candidates = args.round1CutIds;
  } else {
    if (!args.thirdCutId) return { error: "no approved third cut yet" };
    if (!args.originalCutId) return { error: "study has no original cut" };
    candidates = [args.thirdCutId, args.originalCutId];
  }
  if (candidates.length === 0) return { error: "study has no cuts for this round" };

  const counts = candidates.map((id) => existing.filter((x) => x.round === round && x.cutId === id).length);
  const min = Math.min(...counts);
  const fewest = candidates.filter((_, i) => counts[i] === min);
  const pick = fewest[Math.min(fewest.length - 1, Math.floor(rand() * fewest.length))];
  return { cutId: pick, reused: false };
}
