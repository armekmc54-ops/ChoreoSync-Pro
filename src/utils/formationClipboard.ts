import type { Formation } from '../types/choreo';

export function copyFormationSequence(formations: Formation[], selectedIds: string[]): Formation[] {
  const selected = new Set(selectedIds);
  const sequence = formations.filter(({ id }) => selected.has(id))
    .sort((a, b) => a.startTimeMs - b.startTimeMs);
  if (!sequence.length) return [];

  const start = sequence[0].startTimeMs;
  return structuredClone(sequence).map((formation) => ({
    ...formation,
    startTimeMs: formation.startTimeMs - start,
  }));
}

export function pasteFormationSequence(
  formations: Formation[], sequence: Formation[], cursorMs: number, dancerIds: string[],
  projectDurationMs: number, hasAudio: boolean,
): { formations: Formation[]; insertedIds: string[]; durationMs: number } | null {
  if (!sequence.length) return null;

  const start = Math.max(0, Math.round(cursorMs));
  const endOf = (formation: Formation) =>
    formation.startTimeMs + formation.holdDurationMs + formation.transitionDurationMs;
  const blockSize = Math.max(1, ...sequence.map((formation) => Math.max(formation.startTimeMs + 1, endOf(formation))));
  const nextStart = Math.min(Infinity, ...formations.filter((item) => item.startTimeMs >= start)
    .map((item) => item.startTimeMs));
  const shift = Math.max(0, start + blockSize - nextStart);
  const shifted = formations.map((item) => item.startTimeMs >= start && shift
    ? { ...item, startTimeMs: item.startTimeMs + shift }
    : item);
  const latestEnd = Math.max(start + blockSize, ...shifted.map(endOf));
  if (hasAudio && latestEnd > projectDurationMs) return null;

  const knownDancers = new Set(dancerIds);
  const inserted = structuredClone(sequence).map((formation) => ({
    ...formation,
    id: 'form_' + (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)),
    startTimeMs: start + formation.startTimeMs,
    positions: Object.fromEntries(Object.entries(formation.positions).filter(([id]) => knownDancers.has(id))),
  }));
  return {
    formations: [...shifted, ...inserted].sort((a, b) => a.startTimeMs - b.startTimeMs),
    insertedIds: inserted.map(({ id }) => id),
    durationMs: Math.max(projectDurationMs, latestEnd),
  };
}
