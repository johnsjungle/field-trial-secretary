const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app/script.js', 'utf8');
const start = source.indexOf('function importStakeProblem(');
const end = source.indexOf('async function importStagedJotformEntries(', start);
assert.ok(start >= 0 && end > start);

const profiles = {
    AKC: { association: 'AKC', eligibleBreedCodes: ['WH'], regularStakes: ['Open', 'Specials', 'Veteran', 'Singles'], lciAllowed: false },
    ASFA: { association: 'ASFA', eligibleBreedCodes: ['WH'], regularStakes: ['Open', 'Field Champion', 'Veteran', 'Provisional', 'Singles'], lciAllowed: true },
};
const context = vm.createContext({
    clean: (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]+/g, ''),
    rulesForTrial: (trial) => profiles[trial.association],
    isLciEntryData: (breed, className) => String(breed).startsWith('LCI') || String(className).startsWith('LCI'),
    lciDivisions: ['LCI Small','LCI Large','LCI Sighthound Mix'],
    lciStakes: ['Open', 'Excellent', 'Veteran'],
    lciClassOptions: ['LCI Small Open', 'LCI Small Excellent', 'LCI Small Veteran'],
});
vm.runInContext(source.slice(start, end), context);

const akc = { trialName: 'AKC trial', association: 'AKC' };
const asfa = { trialName: 'ASFA trial', association: 'ASFA' };
for (const stake of ['Open', 'Specials', 'Veteran', 'Singles', 'JC', 'QC']) {
    assert.equal(context.importStakeProblem({ breed: 'WH', className: stake }, akc), '');
}
for (const stake of ['Field Champion', 'Special', 'Bogus', 'LCI Small Open']) {
    assert.match(context.importStakeProblem({ breed: 'WH', className: stake }, akc), /not a stake/);
}
assert.equal(context.importStakeProblem({ breed: 'WH', className: 'Field Champion' }, asfa), '');
assert.match(context.importStakeProblem({ breed: 'WH', className: 'JC' }, asfa), /not a stake/);
assert.match(context.importStakeProblem({ breed: 'WH', className: 'Specials' }, asfa), /not a stake/);
assert.equal(context.importStakeProblem({ breed: 'LCI Small', className: 'LCI Small Open' }, asfa), '');

for (const breed of ['SH', 'SM', 'sh', 'LCI', 'LCI SH', 'LCI SM']) {
    assert.match(context.importStakeProblem({breed, className:'Open'}, asfa), /Import error/);
}
assert.match(context.importStakeProblem({breed:'LCI Small',className:'Field Champion'}, asfa), /not a stake/);
assert.equal(context.importStakeProblem({breed:'LCI Sighthound Mix',className:'Excellent'}, asfa), '');

console.log('Jotform import stake validation checks passed.');
