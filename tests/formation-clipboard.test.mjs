import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copyFormationSequence, pasteFormationSequence } from '../src/utils/formationClipboard.ts';

const pose = { x: .5, y: .5, level: 'medio', curveOffset: { cx: 0, cy: 0 } };
const formations = [
  { id: 'a', name: 'Inicio', startTimeMs: 1000, holdDurationMs: 500, transitionDurationMs: 500, positions: { dancer: pose } },
  { id: 'b', name: 'Cierre', startTimeMs: 2500, holdDurationMs: 250, transitionDurationMs: 750, positions: { dancer: pose } },
  { id: 'c', name: 'Final', startTimeMs: 6000, holdDurationMs: 500, transitionDurationMs: 100, positions: {} },
];

test('copies the sequence in chronological order with independent positions and offsets', () => {
  const copy = copyFormationSequence(formations, ['b', 'a']);
  assert.deepEqual(copy.map(x => x.startTimeMs), [0, 1500]);
  copy[0].positions.dancer.x = .2;
  assert.equal(formations[0].positions.dancer.x, .5);
});

test('pastes at the cursor, preserves timing, and opens space before the next formation', () => {
  const copy = copyFormationSequence(formations, ['b', 'a']);
  const result = pasteFormationSequence(formations, copy, 5000, ['dancer'], 9000, false);
  assert.deepEqual(result.formations.map(x => x.startTimeMs), [1000, 2500, 5000, 6500, 7500]);
  const pasted = result.formations.filter(x => result.insertedIds.includes(x.id));
  assert.deepEqual(pasted.map(x => x.transitionDurationMs), [500, 750]);
  assert.notEqual(pasted[0].id, formations[0].id);
  assert.equal(pasted[0].positions.dancer.x, .5);
  assert.deepEqual(formations.map(x => x.startTimeMs), [1000, 2500, 6000]);
});

test('extends synthetic sessions and rejects a paste beyond recorded audio', () => {
  const copy = copyFormationSequence(formations, ['b']);
  assert.equal(pasteFormationSequence(formations, copy, 7000, ['dancer'], 7500, false).durationMs, 8000);
  assert.equal(pasteFormationSequence(formations, copy, 7000, ['dancer'], 7500, true), null);
  assert.equal(pasteFormationSequence(formations, copy, 4000, ['dancer'], 7500, true).formations.at(-1).startTimeMs, 6000);
});
