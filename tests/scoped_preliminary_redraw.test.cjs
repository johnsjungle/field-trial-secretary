const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app/script.js', 'utf8');
const start = source.indexOf('function redrawPreliminaryDrawGroup(');
const end = source.indexOf('function updateDrawSeparationGroup(', start);
assert.ok(start >= 0 && end > start);

let trial;
let saved;
let nextId = 0;
const clean = (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]+/g, '');
const groupFor = (entry) => ({ breed: entry.className === 'Singles' ? 'Singles' : entry.breed, stake: entry.className });
const context = vm.createContext({
    readForm: () => structuredClone(trial),
    clean,
    enrichEntryForRollCall: (entry) => entry,
    groupEntriesByBreedAndStake: (entries) => {
        const groups = new Map();
        entries.forEach((entry) => {
            const { breed, stake } = groupFor(entry);
            const key = `${breed}|${stake}`;
            if (!groups.has(key)) groups.set(key, { breed, stake, entries: [] });
            groups.get(key).entries.push(entry);
        });
        return [...groups.values()];
    },
    buildDrawGroup: (group) => ({
        id: `new-${++nextId}`, breed: group.breed, stake: group.stake,
        courses: [{ id: `course-${nextId}`, hounds: group.entries.map((entry, index) => ({
            entryId: entry.id, blanketColor: ['Yellow', 'Pink', 'Blue'][index],
        })) }],
    }),
    isPreliminaryDrawGroupLocked: (_trial, group) => Boolean(group.scored),
    showPreliminaryDrawLockedMessage: () => {},
    showMessage: () => {}, rollCallMessage: {},
    auditDrawChange: (draw) => draw,
    trialEntrySyncIssues: (value) => value.entries.filter((entry) => entry.rollCallStatus === 'present'
        && !(value.preliminaryDraw.groups || []).some((group) => (group.courses || []).some((course) =>
            (course.hounds || []).some((hound) => hound.entryId === entry.id
                && clean(group.breed) === clean(groupFor(entry).breed)
                && clean(group.stake) === clean(groupFor(entry).stake))))),
    entryDrawFingerprint: (entries) => JSON.stringify(entries),
    entrySetupFingerprint: (entries) => JSON.stringify(entries),
    buildRunPlanRowsForTrial: () => [],
    upsertTrial: (value) => { saved = value; },
    saveTrials: () => {}, render: () => {},
});
vm.runInContext(source.slice(start, end), context);

const fixture = () => ({
    entries: [
        { id: 'rr-one', breed: 'RR', className: 'Open', rollCallStatus: 'present' },
        { id: 'rr-new', breed: 'RR', className: 'Open', rollCallStatus: 'present' },
        { id: 'single', breed: 'RR', className: 'Singles', rollCallStatus: 'present' },
        { id: 'wh-one', breed: 'WH', className: 'Open', rollCallStatus: 'present' },
    ],
    scorebook: {}, runPlan: [],
    preliminaryDraw: { groups: [
        { id: 'rr-open', breed: 'RR', stake: 'Open', courses: [{ hounds: [{ entryId: 'rr-one', blanketColor: 'Yellow' }] }] },
        { id: 'singles', breed: 'Singles', stake: 'Singles', courses: [{ hounds: [{ entryId: 'single', blanketColor: 'Yellow' }] }] },
        { id: 'wh-open', breed: 'WH', stake: 'Open', scored: true, courses: [{ hounds: [{ entryId: 'wh-one', blanketColor: 'Pink', prelimScore: '150' }] }] },
    ] },
});
const hounds = (value, breed, stake) => value.preliminaryDraw.groups
    .filter((group) => group.breed === breed && group.stake === stake)
    .flatMap((group) => group.courses.flatMap((course) => course.hounds.map((hound) => hound.entryId)));

trial = fixture(); saved = undefined;
const untouched = structuredClone(trial.preliminaryDraw.groups[2]);
context.redrawPreliminaryDrawGroup('rr-open');
assert.deepEqual(hounds(saved, 'RR', 'Open'), ['rr-one', 'rr-new']);
assert.deepEqual(saved.preliminaryDraw.groups.find((group) => group.id === 'wh-open'), untouched);

trial = fixture(); saved = undefined;
context.redrawPreliminaryDrawForEntry('rr-new');
assert.deepEqual(hounds(saved, 'RR', 'Open'), ['rr-one', 'rr-new']);

trial = fixture(); saved = undefined;
trial.entries.find((entry) => entry.id === 'single').className = 'Open';
context.redrawPreliminaryDrawForEntry('single');
assert.deepEqual(hounds(saved, 'RR', 'Open'), ['rr-one', 'rr-new', 'single']);
assert.equal(saved.preliminaryDraw.groups.some((group) => group.stake === 'Singles'), false);
assert.deepEqual(saved.preliminaryDraw.groups.find((group) => group.id === 'wh-open'), untouched);

trial = fixture(); saved = undefined;
trial.entries.find((entry) => entry.id === 'single').className = 'Veteran';
context.redrawPreliminaryDrawForEntry('single');
assert.deepEqual(hounds(saved, 'RR', 'Veteran'), ['single']);
assert.equal(saved.preliminaryDraw.groups.some((group) => group.stake === 'Singles'), false);
assert.deepEqual(saved.preliminaryDraw.groups.find((group) => group.id === 'wh-open'), untouched);

trial = fixture(); saved = undefined;
trial.preliminaryDraw.groups[0].scored = true;
context.redrawPreliminaryDrawForEntry('rr-new');
assert.equal(saved, undefined, 'scored affected stake must block redraw');

trial = fixture(); saved = undefined;
trial.preliminaryDraw.groups[0].finalDraw = { courses: [] };
context.redrawPreliminaryDrawForEntry('rr-new');
assert.equal(saved, undefined, 'affected finals work must block redraw');

trial = fixture(); saved = undefined;
trial.entries.push({ id: 'ib-new', breed: 'IB', className: 'Veteran', rollCallStatus: 'present' });
context.redrawPreliminaryDrawForEntry('ib-new');
assert.deepEqual(hounds(saved, 'IB', 'Veteran'), ['ib-new']);
assert.deepEqual(saved.preliminaryDraw.groups.find((group) => group.id === 'wh-open'), untouched);

console.log('Scoped preliminary redraw checks passed.');
