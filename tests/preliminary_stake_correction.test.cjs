const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync('app/script.js', 'utf8');
const start = source.indexOf('function clearPrelimCourseScores(');
const end = source.indexOf('function updatePreliminaryDrawBlanket(', start);
assert.ok(start >= 0 && end > start);

let trial;
let saved;
let confirmed = true;
const clean = (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const context = vm.createContext({
    readForm: () => structuredClone(trial),
    clean,
    houndHasPrelimResult: (hound) => Boolean(hound.prelimScore || hound.prelimOutcome),
    runGroupBreedForEntry: (entry) => entry.className === 'Singles' ? 'Singles' : entry.breed,
    isLciEntryData: () => false,
    rulesForTrial: () => ({ regularStakes: ['Open', 'Field Champion', 'Veteran', 'Provisional', 'Singles'] }),
    asfaEntryEligibilityProblem: (entry, stake) => entry.breed === 'RR' && stake === 'Provisional' ? 'Ineligible' : '',
    normalizeManualCourseHounds: (hounds) => hounds.map((hound, index) => ({ ...hound, blanketColor: ['Yellow', 'Pink', 'Blue'][index], drawPosition: index + 1 })),
    showTrialConfirm: async () => confirmed,
    showMessage: () => {}, rollCallMessage: {},
    crypto: { randomUUID: (() => { let id = 0; return () => `new-${++id}`; })() },
    auditDrawChange: (draw, description) => ({ ...draw, manualChanges: [...(draw.manualChanges || []), description] }),
    entryDrawFingerprint: (entries) => JSON.stringify(entries.map((entry) => entry.className)),
    buildTrialResultState: () => ({}),
    upsertTrial: (value) => { saved = value; }, saveTrials: () => {}, render: () => {},
});
vm.runInContext(source.slice(start, end), context);

const fixture = () => ({
    singlesOffered: true,
    entries: [
        { id: 'moved', className: 'Open', breed: 'RR', callName: 'Moved' },
        { id: 'mate', className: 'Open', breed: 'RR', callName: 'Mate' },
        { id: 'other', className: 'Open', breed: 'WH', callName: 'Other' },
    ],
    scorebook: {},
    preliminaryDraw: { groups: [
        { id: 'rr-open', breed: 'RR', stake: 'Open', courses: [{ id: 'course-1', number: 1, hounds: [
            { entryId: 'moved', stake: 'Open', blanketColor: 'Pink', prelimScore: '150', prelimJudge1Score: '75', prelimJudge2Score: '75' },
            { entryId: 'mate', stake: 'Open', blanketColor: 'Yellow', prelimScore: '148', prelimJudge1Score: '74', prelimJudge2Score: '74' },
        ] }] },
        { id: 'wh-open', breed: 'WH', stake: 'Open', courses: [{ id: 'course-2', number: 1, hounds: [
            { entryId: 'other', stake: 'Open', prelimScore: '140' },
        ] }] },
    ] },
});

(async () => {
    trial = fixture();
    confirmed = false;
    await context.correctPreliminaryEntryStake('moved', 'Singles');
    assert.equal(saved, undefined, 'cancel must leave the trial unchanged');

    confirmed = true;
    await context.correctPreliminaryEntryStake('moved', 'Singles');
    assert.equal(saved.entries[0].className, 'Singles');
    const open = saved.preliminaryDraw.groups.find((group) => group.id === 'rr-open');
    const singles = saved.preliminaryDraw.groups.find((group) => group.stake === 'Singles');
    assert.ok(singles);
    assert.equal(singles.breed, 'Singles');
    assert.equal(singles.courses[0].hounds[0].entryId, 'moved');
    assert.equal(singles.courses[0].hounds[0].prelimScore, '');
    assert.equal(singles.courses[0].hounds[0].stake, 'Singles');
    assert.equal(open.courses[0].hounds[0].entryId, 'mate');
    assert.equal(open.courses[0].hounds[0].prelimScore, '');
    assert.equal(open.courses[0].hounds[0].blanketColor, 'Yellow', 'remaining hounds keep their assigned blankets');
    assert.equal(saved.preliminaryDraw.groups.find((group) => group.id === 'wh-open').courses[0].hounds[0].prelimScore, '140');

    saved = undefined;
    trial = fixture();
    trial.preliminaryDraw.groups[0].finalDraw = { courses: [] };
    await context.correctPreliminaryEntryStake('moved', 'Singles');
    assert.equal(saved, undefined, 'existing finals work must block the correction');

    trial = fixture();
    trial.preliminaryDraw.groups[1].finalDraw = { courses: [] };
    await context.correctPreliminaryEntryStake('moved', 'Singles');
    assert.equal(saved.entries[0].className, 'Singles', 'finals for an unrelated breed must not block correction');

    trial = fixture();
    trial.entries[0].className = 'Singles';
    await context.correctPreliminaryEntryStake('moved', 'Singles');
    assert.equal(saved.entries[0].className, 'Singles', 'a prior entry edit must not reverse the intended correction');

    saved = undefined;
    trial = fixture();
    trial.entries[0].className = 'Singles';
    trial.preliminaryDraw.groups[0].stake = 'Singles';
    trial.preliminaryDraw.groups[0].breed = 'Singles';
    trial.preliminaryDraw.groups[0].courses[0].hounds = [trial.preliminaryDraw.groups[0].courses[0].hounds[0]];
    await context.correctPreliminaryEntryStake('moved', 'Open');
    assert.equal(saved.entries[0].className, 'Open');
    assert.equal(saved.preliminaryDraw.groups.find((group) => group.id === 'rr-open'), undefined, 'empty source group is removed');
    assert.equal(saved.preliminaryDraw.groups.find((group) => group.breed === 'RR' && group.stake === 'Open').courses[0].hounds[0].entryId, 'moved');
    saved = undefined;
    trial = fixture();
    await context.correctPreliminaryEntryStake('moved', 'Veteran');
    assert.equal(saved.entries[0].className, 'Veteran');
    assert.equal(saved.preliminaryDraw.groups.find((group) => group.breed === 'RR' && group.stake === 'Veteran').courses[0].hounds[0].entryId, 'moved');
    saved = undefined;
    trial = fixture();
    await context.correctPreliminaryEntryStake('moved', 'Provisional');
    assert.equal(saved, undefined, 'ineligible destination stake must be rejected');

    trial = {
        association: 'ASFA', singlesOffered: false, scorebook: {},
        entries: [{ id: 'saluki', callName: 'Saluki', breed: 'SA', className: 'Field Champion' }],
        preliminaryDraw: { groups: [{
            id: 'sa-fch', breed: 'SA', stake: 'Field Champion', entryCount: 1,
            courses: [{ id: 'sa-course', number: 1, hounds: [{
                entryId: 'saluki', stake: 'Field Champion', blanketColor: 'Yellow',
            }] }],
        }] },
    };
    await context.correctPreliminaryEntryStake('saluki', 'Open');
    assert.equal(saved.entries[0].className, 'Open');
    assert.equal(saved.preliminaryDraw.groups.length, 1, 'lone FCh group is replaced');
    assert.equal(saved.preliminaryDraw.groups[0].stake, 'Open');
    assert.equal(saved.preliminaryDraw.groups[0].breed, 'SA');
    assert.equal(saved.preliminaryDraw.groups[0].courses[0].hounds[0].entryId, 'saluki');
    assert.equal(saved.preliminaryDraw.groups[0].courses[0].hounds[0].blanketColor, 'Yellow');
    saved = undefined;
    trial.entries[0].className = 'Open';
    await context.correctPreliminaryEntryStake('saluki', 'Open');
    assert.equal(saved.preliminaryDraw.groups[0].stake, 'Open', 'a prior entry edit can still repair the stale FCh draw');
    console.log('Stake correction handles Singles, Open, and Veteran while protecting scores and downstream work.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
