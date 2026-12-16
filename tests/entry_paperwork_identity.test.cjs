const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app/script.js', 'utf8');
const start = source.indexOf('function updateTrialEntriesForHound(');
const end = source.indexOf('function clearMasterHoundForm(', start);
assert.ok(start >= 0 && end > start);
const fingerprint = (entries) => JSON.stringify(entries.map((entry) => [entry.id, entry.houndId, entry.callName,
    entry.registeredName, entry.owner, entry.registrationNumber, entry.breed, entry.className]));
const drawFingerprint = (entries) => JSON.stringify(entries.map((entry) => [entry.id, entry.houndId, entry.breed, entry.className]));
const clean = (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]+/g, '');
const context = vm.createContext({ entrySetupFingerprint: fingerprint, entryDrawFingerprint: drawFingerprint,
    clean, trials: [], saveTrials: () => {}, window: { AkcTests: { houndSnapshot: (hound) => hound } } });
vm.runInContext(source.slice(start, end), context);

const oldEntry = { id: 'one', houndId: 'hound', callName: 'Old', registeredName: 'Old Registered',
    registrationNumber: 'OLD1', owner: 'Old Owner', breed: 'WH', className: 'Open' };
const newEntry = { ...oldEntry, callName: 'New', registeredName: 'New Registered',
    registrationNumber: 'NEW1', owner: 'New Owner' };
const hound = { entryId: 'one', callName: 'Old', registeredName: 'Old Registered',
    registrationNumber: 'OLD1', owner: 'Old Owner', blanketColor: 'Pink', prelimScore: 178 };
const previous = { entries: [oldEntry], runPlanEntriesFingerprint: fingerprint([oldEntry]) };
const updated = { ...previous, entries: [newEntry], preliminaryDraw: { groups: [{
    courses: [{ hounds: [structuredClone(hound)] }],
    finalDraw: { courses: [{ hounds: [{ ...hound, finalScore: 182 }] }] },
    runoffs: [{ courses: [{ hounds: [{ ...hound, tieBreakScore: 195 }] }] }],
}] }, bobRunoffs: [{ courses: [{ hounds: [{ ...hound, bobScore: 190 }] }] }] };
context.syncPaperworkIdentityAfterEntryEdit(previous, updated);
for (const copy of [
    updated.preliminaryDraw.groups[0].courses[0].hounds[0],
    updated.preliminaryDraw.groups[0].finalDraw.courses[0].hounds[0],
    updated.preliminaryDraw.groups[0].runoffs[0].courses[0].hounds[0],
    updated.bobRunoffs[0].courses[0].hounds[0],
]) {
    assert.equal(copy.callName, 'New');
    assert.equal(copy.registeredName, 'New Registered');
    assert.equal(copy.registrationNumber, 'NEW1');
    assert.equal(copy.owner, 'New Owner');
    assert.equal(copy.blanketColor, 'Pink');
}
assert.equal(updated.preliminaryDraw.groups[0].courses[0].hounds[0].prelimScore, 178);
assert.equal(updated.preliminaryDraw.groups[0].finalDraw.courses[0].hounds[0].finalScore, 182);
assert.equal(updated.runPlanEntriesFingerprint, fingerprint([newEntry]));

context.trials = [{ entries: [oldEntry], runPlanEntriesFingerprint: fingerprint([oldEntry]),
    preliminaryDraw: { groups: [{ courses: [{ hounds: [structuredClone(hound)] }] }] } }];
context.updateTrialEntriesForHound({ id: 'hound', callName: 'New', registeredName: 'New Registered',
    registrationNumber: 'NEW1', registry: 'AKC', owner: 'New Owner' },
{ id: 'hound', registrationNumber: 'OLD1', registry: 'AKC', owner: 'Old Owner' });
assert.equal(context.trials[0].entries[0].registrationNumber, 'NEW1');
assert.equal(context.trials[0].entries[0].owner, 'New Owner');
assert.equal(context.trials[0].preliminaryDraw.groups[0].courses[0].hounds[0].callName, 'New');
assert.equal(context.trials[0].preliminaryDraw.groups[0].courses[0].hounds[0].prelimScore, 178);
console.log('Entry paperwork identity checks passed.');
