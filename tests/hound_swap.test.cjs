const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../app/script.js'), 'utf8');
function extract(name) {
    const start = src.indexOf('function ' + name + '(');
    assert.ok(start >= 0, name);
    return src.slice(start, src.indexOf('\n}', start) + 2);
}
const swap = new Function('normalizeBreedCode', 'runGroupBreedForEntry',
    ['clean','getHoundRegistrations','entryDrawFingerprint','entrySetupFingerprint','trialSwapIdentity','planHoundSwap']
        .map(extract).join('\n') + '\nreturn planHoundSwap;')(code => code, e => e.breed);
function spot(id) {
    return {id, houndId:'dog'+id, callName:id, registeredName:'Dog '+id, registrationNumber:'HP'+id,
        breed:'WH', className:'Singles', documentIds:[id], paid:id==='A'};
}
const a = spot('A'), b = spot('B');
const trial = {entries:[a,b], archivedAt:'2026-12-27', runPlanEntriesFingerprint:'already stale',
    preliminaryDraw:{courses:[{entryId:'A',houndId:a.houndId,blanket:'blue',score:75}]},
    bobRunoffs:[{entryId:'B', callName:'B', score:76}], resultState:{A:2,B:1}};
const original = structuredClone(trial);
const target = {hound:{...b,id:b.houndId}, registration:{number:b.registrationNumber}};
assert.throws(() => swap(trial,'A',target), /already entered/);
assert.throws(() => swap(trial,'A',{...target,hound:{...target.hound,id:'other',registrationNumber:'hp-b'}}), /already entered/);
assert.throws(() => swap(trial,'A',{...target,hound:{...target.hound,breed:'SAL'}}), /same breed/);
const next = swap(trial,'A',{...target,exchange:b,source:'Exchange'});
assert.deepEqual(next.entries.map(e=>[e.id,e.houndId,e.paid,e.documentIds]), [['A','dogB',true,['A']],['B','dogA',false,['B']]]);
assert.deepEqual(next.preliminaryDraw.courses,[{entryId:'A',houndId:'dogB',blanket:'blue',score:75}]);
assert.deepEqual(next.bobRunoffs,[{entryId:'B',callName:'A',score:76}]);
assert.deepEqual(next.resultState, trial.resultState);
assert.equal(next.runPlanEntriesFingerprint,'already stale');
assert.equal(next.houndCorrections[0].archivedAt, trial.archivedAt);
assert.equal(next.houndCorrections[0].changes.length,2);
assert.deepEqual(trial,original);
console.log('Hound swap checks passed.');
