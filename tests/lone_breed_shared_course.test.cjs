const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app/script.js', 'utf8');
const start = source.indexOf('function loneBreedCourseOptions(');
const end = source.indexOf('function auditDrawChange(', start);
assert.ok(start >= 0 && end > start);
const clean = (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]+/g, '');
let trial;
let saved;
let warning = '';
const context = vm.createContext({
    readForm: () => structuredClone(trial),
    clean,
    runGroupBreedForEntry: (entry) => entry.breed,
    isQuasiBreedGroup: () => false,
    groupTitle: (group) => `${group.breed} - ${group.stake}`,
    isPreliminaryDrawGroupLocked: (_trial, group) => Boolean(group.scored),
    showPreliminaryDrawLockedMessage: () => { warning = 'locked'; },
    showMessage: (_target, message) => { warning = message; },
    rollCallMessage: {},
    auditDrawChange: (draw) => draw,
    upsertTrial: (value) => { saved = value; },
    saveTrials: () => {},
    render: () => {},
});
vm.runInContext(source.slice(start, end), context);

const fixture = () => ({
    entries: [
        { id: 'solo', breed: 'S', className: 'Open' },
        { id: 'host1', breed: 'W', className: 'Open' },
        { id: 'host2', breed: 'W', className: 'Open' },
    ],
    runPlan: [
        { breed: 'S', fieldId: 'one', judge1: 'Judge A', judge2: 'Judge B' },
        { breed: 'W', fieldId: 'one', judge1: 'Judge A', judge2: 'Judge B' },
    ],
    preliminaryDraw: { groups: [
        { id: 'solo-group', breed: 'S', stake: 'Open', courses: [
            { id: 'solo-course', number: 1, hounds: [{ entryId: 'solo', blanketColor: 'Yellow' }] },
        ] },
        { id: 'host-group', breed: 'W', stake: 'Open', courses: [
            { id: 'host-course', number: 2, hounds: [
                { entryId: 'host1', blanketColor: 'Yellow' },
                { entryId: 'host2', blanketColor: 'Pink' },
            ] },
        ] },
    ] },
});

trial = fixture();
assert.equal(context.loneBreedCourseOptions(trial, trial.preliminaryDraw.groups[0]).length, 1);
context.setLoneBreedSharedCourse('solo-group', 'host-course', false);
assert.equal(saved, undefined, 'agreement is required');
context.setLoneBreedSharedCourse('solo-group', 'host-course', true);
assert.equal(saved.preliminaryDraw.sharedBreedCourses.length, 1);
assert.equal(saved.preliminaryDraw.groups[0].courses[0].number, 2);
assert.equal(saved.preliminaryDraw.groups[0].courses[0].hounds[0].blanketColor, 'Blue');
assert.equal(saved.preliminaryDraw.groups[1].courses[0].hounds.length, 2, 'scoring groups stay separate');
trial = saved; saved = undefined;
context.setLoneBreedSharedCourse('solo-group', '', false);
assert.equal(saved.preliminaryDraw.sharedBreedCourses.length, 0);
assert.equal(saved.preliminaryDraw.groups[0].courses[0].hounds[0].blanketColor, 'Yellow');

trial = fixture(); saved = undefined;
trial.entries.push({ id: 'second-saluki', breed: 'S', className: 'Veteran' });
assert.equal(context.loneBreedCourseOptions(trial, trial.preliminaryDraw.groups[0]).length, 0,
    'only a true lone breed entry may share');
trial = fixture();
trial.runPlan[1].judge1 = 'Another Judge';
assert.equal(context.loneBreedCourseOptions(trial, trial.preliminaryDraw.groups[0]).length, 0,
    'shared physical course needs the same judges');
console.log('Lone breed shared course checks passed.');
