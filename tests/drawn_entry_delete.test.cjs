const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync('app/script.js', 'utf8');
const start = source.indexOf('function removeTrialEntry(');
const end = source.indexOf('function addMasterJudgeFromForm(', start);
assert.ok(start >= 0 && end > start);

let trial = { id: 'trial', entries: [{ id: 'dog' }], preliminaryDraw: {
    groups: [{ courses: [{ hounds: [{ entryId: 'dog' }] }] }],
} };
let saved = false;
let message = '';
const context = vm.createContext({
    getSelectedTrial: () => trial,
    preliminaryDrawContainsEntry: (value, id) => value.preliminaryDraw.groups.some((group) =>
        group.courses.some((course) => course.hounds.some((hound) => hound.entryId === id))),
    entryHasDownstreamDraw: () => false,
    showMessage: (_element, value) => { message = value; },
    entryMessage: {},
    trials: [trial], saveTrials: () => { saved = true; },
    editingEntryId: '', clearEntryForm: () => {}, render: () => {},
});
vm.runInContext(source.slice(start, end), context);
context.removeTrialEntry('dog');
assert.equal(saved, false);
assert.equal(trial.entries.length, 1);
assert.match(message, /cannot be deleted/);
console.log('Drawn entry deletion is blocked before it can orphan scores.');
