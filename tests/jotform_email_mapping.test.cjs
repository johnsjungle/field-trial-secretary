const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app/script.js', 'utf8');
const pairsStart = source.indexOf('function extractJotformPairs(');
const pairsEnd = source.indexOf('function normalizeJotformPairs(', pairsStart);
const datesStart = source.indexOf('function jotformEventDatesFromHeading(');
const datesEnd = source.indexOf('function normalizeImportedDateOfBirth(', datesStart);
const mappingStart = source.indexOf('function inferEntryImportMapping(');
const mappingEnd = source.indexOf('function applySelectedEntryImportTemplate(', mappingStart);
const definitionsStart = source.indexOf('const entryImportFieldDefinitions = [');
const definitionsEnd = source.indexOf('];', definitionsStart) + 2;
assert.ok(pairsStart >= 0 && pairsEnd > pairsStart && datesStart >= 0 && mappingStart >= 0);

const context = vm.createContext({
    clean: (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]+/g, ''),
});
vm.runInContext([
    source.slice(definitionsStart, definitionsEnd),
    source.slice(pairsStart, pairsEnd),
    source.slice(datesStart, datesEnd),
    source.slice(mappingStart, mappingEnd),
].join('\n'), context);

const email = `---------- Forwarded message ---------
Date: Thu, 10 Dec 2026 at 10:47
Subject: January 4 & 5, 2027 - unrelated subject
*December 12 & 13, 2026 - UCBSC - AKC All-Breed*
Breed Whippet
AKC Stakes Open
Registration Number HP12345601
Call Name Chase
Full Name of Dog Example Chase: Blue and Gold
Actual Owner (s) Example Owner
Please Separate My Entries Yes`;
const row = context.jotformEmailMappingRow(email, 'Chase.eml');
const headers = Object.keys(row).filter((key) => !key.startsWith('__'));
const mapping = context.inferEntryImportMapping(headers);
assert.equal(row['Trial Date'], 'December 12 & 13, 2026');
assert.equal(row['AKC Stakes'], 'Open');
assert.equal(row['Full Name of Dog'], 'Example Chase: Blue and Gold');
assert.equal(mapping.trialDates, 'Trial Date');
assert.equal(mapping.className, 'AKC Stakes');
assert.equal(mapping.ownerSeparationRequested, 'Please Separate My Entries');
assert.equal(mapping.callName, 'Call Name');
assert.equal(headers.includes('Subject'), false);
assert.equal(headers.includes('Date'), false);

console.log('Jotform email field mapping checks passed.');
