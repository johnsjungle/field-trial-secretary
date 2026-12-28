const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app/script.js', 'utf8');
const block = (startText, endText) => {
  const first = source.indexOf(startText);
  const last = source.indexOf(endText, first);
  assert.ok(first >= 0 && last > first);
  return source.slice(first, last);
};
const start = source.indexOf('function combinedTieBobRunoffItems(');
const end = source.indexOf('function existingCombinedTieBobRunoffItems(', start);
assert.ok(start >= 0 && end > start);

const context = {
  clean: value => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''),
  isFirstPlaceTie: tie => tie.label === '1-2 Tie',
  runoffKeyForTie: tie => `${tie.label}-${tie.combinedScore}`,
  bobStakeCandidatesByBreed: () => new Map([['WH', [{ group: { id: 'vet', breed: 'WH', stake: 'Veteran' }, hound: { entryId: 'v', callName: 'Veteran' } }]]]),
};
vm.createContext(context);
vm.runInContext(source.slice(start, end), context);

const open = { id: 'open', breed: 'WH', stake: 'Open' };
const fch = { id: 'fch', breed: 'WH', stake: 'Field Champion' };
const tieItem = (group, prefix) => ({
  id: `tie:${group.id}`,
  groupId: group.id,
  group,
  tie: {
    label: '1-2 Tie',
    combinedScore: '300',
    rows: [1, 2].map(n => ({ hound: { entryId: `${prefix}${n}`, callName: `${prefix}${n}` } })),
  },
});

const openTie = tieItem(open, 'o');
const fchTie = tieItem(fch, 'f');
assert.equal(context.combinedTieBobRunoffItems({}, [open, fch], [openTie, fchTie]).length, 0,
  'two first-place ties in one breed must run separately before BOB');
const single = context.combinedTieBobRunoffItems({}, [open], [openTie]);
assert.equal(single.length, 1, 'a sole first-place tie may still share a course with a known stake winner');
assert.equal(single[0].rows.length, 3);

// A Veteran tie forfeit settles the stake. The winner must separately forfeit BOB.
const vet = { id: 'vet', breed: 'WH', stake: 'Veteran' };
const vetTie = tieItem(vet, 'v');
const [winner, withdrawn] = vetTie.tie.rows;
Object.assign(winner.hound, { placement: '1', combinedScore: '300' });
Object.assign(withdrawn.hound, { placement: '2', tieBreakLabel: '1-2 Tie', tieBreakCombinedScore: '300', tieBreakOutcome: 'forfeit' });
const savedCandidates = context.bobStakeCandidatesByBreed;
context.bobStakeCandidatesByBreed = () => new Map([['WH', [
  { group: vet, hound: winner.hound }, { group: fch, hound: { entryId: 'champion' } },
]]]);
context.finalsRowsForGroup = () => vetTie.tie.rows;
vm.runInContext(block('function resolvedTieWinnerForPlaceholder(', 'function bobHoundFromTieWinner('), context);
assert.equal(context.resolvedTieWinnerForPlaceholder(vet, null, '1-2 Tie'), winner.hound);
const schedule = data => context.combinedTieBobRunoffItems(data, [open, vet, fch], [openTie, vetTie]);
assert.equal(schedule({}).length, 0, 'four eligible hounds cannot combine');
const forfeited = { bobRunoffOutcomes: { 'bob:WH': { v1: { value: 'forfeit' } } } };
assert.equal(schedule(forfeited)[0].rows.map(r => r.hound.entryId).join(), 'o1,o2,champion');
assert.equal(schedule({ ...forfeited, separateBobByBreed: { WH: true } }).length, 0);
openTie.tie.rows[0].hound.tieBreakJudge1Score = '75';
assert.equal(schedule(forfeited).length, 0, 'never repurpose a partially scored tie');
delete openTie.tie.rows[0].hound.tieBreakJudge1Score;
context.bobStakeCandidatesByBreed = savedCandidates;

Object.assign(context, {
  sortDrawGroupsForPrint: groups => groups,
  tieBreakGroups: group => [group.id === 'open' ? openTie.tie : fchTie.tie],
  tiePlacementRange: () => ({ start: 1 }),
  tieNeedsAnotherRunoff: () => false,
  groupTitle: group => group.stake,
  displayTieLabel: label => label,
  resolvedTieBreakGroups: () => [],
  existingCombinedTieBobRunoffItems: () => [],
  asfaSplitStakeOverallItems: () => [],
  bobTieRunoffItems: () => [],
  runoffTieAlias: item => `${item.groupId}|${item.tie.label}`,
  isQuasiBreedGroup: () => false,
  resolvedTieWinnerForPlaceholder: () => null,
  orderRunoffItems: (_trial, items) => items,
});
vm.runInContext(block('function collectRunoffItems(', 'function runoffTieAlias('), context);
vm.runInContext(block('function bobRunoffItems(', 'function orderRunoffItems('), context);
const planned = context.collectRunoffItems({ preliminaryDraw: { groups: [open, fch] }, bobRunoffs: [] });
assert.equal(JSON.stringify(planned.map(item => item.type)), JSON.stringify(['tie', 'tie', 'bob']));
assert.equal(planned[2].rows.length, 3, 'BOB should wait for the Open and Field Champion tie winners plus Veteran');

const oldContext = {
  clean: context.clean,
  tieBreakGroups: () => [{ label: '1-2 Tie' }],
  isFirstPlaceTie: context.isFirstPlaceTie,
  runoffRows: runoff => (runoff.courses || []).flatMap(course => (course.hounds || []).map(hound => ({ hound }))),
  hasScoreValue: value => value !== undefined && value !== null && String(value).trim() !== '',
};
vm.createContext(oldContext);
vm.runInContext(block('function obsoleteCombinedTieBobRunoffs(', 'function existingCombinedTieBobRunoffItems('), oldContext);
vm.runInContext(block('function existingCombinedTieBobRunoffItems(', 'function isFirstPlaceTie('), oldContext);
const oldDraw = {
  key: 'combined:WH:1-2TIE-300', breed: 'WH',
  courses: [{ hounds: [{ entryId: 'o1' }, { entryId: 'o2' }, { entryId: 'v' }] }],
};
const trial = { bobRunoffs: [oldDraw] };
assert.equal(oldContext.obsoleteCombinedTieBobRunoffs(trial, [open, fch]).length, 1);
assert.equal(oldContext.runoffHasRecordedScoresOrOutcomes(oldDraw), false);
assert.equal(oldContext.existingCombinedTieBobRunoffItems(trial, [open, fch]).length, 0,
  'the incorrect old draw must not hide the separate tie courses');
oldDraw.courses[0].hounds[0].tieBreakScore = '80';
assert.equal(oldContext.runoffHasRecordedScoresOrOutcomes(oldDraw), true,
  'a previously scored incorrect draw must be preserved for manual review');

const items = [openTie, fchTie].map(item => ({
  id: item.id, type: 'tie', groupId: item.groupId, tie: item.tie,
})).concat([{ id: 'bob:WH', type: 'bob', breed: 'WH' }]);
const corrected = { preliminaryDraw: { groups: [{ ...open, runoffs: [] }, { ...fch, runoffs: [] }] }, bobRunoffs: [{ ...oldDraw, courses: [{ hounds: [{ entryId: 'o1' }] }] }], runoffOrder: [] };
let saved = null;
let confirmedOld = false;
const redrawContext = {
  readForm: () => structuredClone(corrected),
  obsoleteCombinedTieBobRunoffs: trial => trial.bobRunoffs,
  runoffHasRecordedScoresOrOutcomes: () => false,
  collectRunoffItems: () => items,
  runoffItemAlreadyDrawn: (_trial, item) => item.id === oldDraw.key,
  confirmRunoffReplacement: async (_trial, candidates) => { confirmedOld = candidates.some(item => item.id === oldDraw.key); return true; },
  createRunoffDrawFromRows: (_rows, tie) => ({ key: `${tie.label}-${tie.combinedScore}`, courses: [{ hounds: [] }] }),
  createBobRunoffDraw: () => ({ key: 'bob:WH', courses: [{ hounds: [] }] }),
  runoffKeyForTie: tie => `${tie.label}-${tie.combinedScore}`,
  clean: context.clean,
  upsertTrial: trial => { saved = trial; },
  saveTrials: () => {},
  render: () => {},
  showMessage: () => {},
  runoffMessage: {},
};
vm.createContext(redrawContext);
vm.runInContext(block('async function redrawAllRunoffs(', 'async function drawRunoffsForBreed('), redrawContext);
(async () => {
  await redrawContext.redrawAllRunoffs();
  assert.equal(confirmedOld, true, 'replacement must require confirmation for an existing posted draw');
  assert.ok(saved);
  assert.equal(JSON.stringify(saved.bobRunoffs.map(runoff => runoff.key)), JSON.stringify(['bob:WH']));
  assert.equal(saved.preliminaryDraw.groups[0].runoffs.length, 1);
  assert.equal(saved.preliminaryDraw.groups[1].runoffs.length, 1);
  console.log('Multiple first-place ties stay separate; redraw removes an unscored old combined course after confirmation.');
})().catch(error => { console.error(error); process.exitCode = 1; });
