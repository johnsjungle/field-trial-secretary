const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app/script.js', 'utf8');
const start = source.indexOf('function jotformEventDatesFromHeading(');
const end = source.indexOf('function normalizeImportedDateOfBirth(', start);
assert.ok(start >= 0 && end > start);
const context = vm.createContext({});
vm.runInContext(source.slice(start, end), context);

const forwarded = `---------- Forwarded message ---------
Date: Thu, 10 Dec 2026 at 10:47
Subject: December 12 & 13, 2026 - UCBSC - AKC All-Breed
*December 12 & 13, 2026 - UCBSC - AKC All-Breed*
Breed Whippet
AKC Stakes Open`;
assert.equal(context.jotformEventDatesFromHeading(forwarded), 'December 12 & 13, 2026');
assert.equal(context.jotformEventDatesFromHeading('Date: Thu, 10 Dec 2026 at 10:47\nBreed Whippet'), '');
assert.equal(context.jotformEventDatesFromHeading('Subject: January 4 and 5, 2027 - Trial\nBreed Whippet'), '');
assert.equal(context.jotformEventDatesFromHeading('Subject: January 4 and 5, 2027 - Trial\n*December 12 & 13, 2026 - Jotform*\nBreed Whippet'), 'December 12 & 13, 2026');
assert.equal(context.jotformEventDatesFromHeading('*January 4 and 5, 2027 - Trial*\nBreed Whippet'), 'January 4 and 5, 2027');

console.log('Jotform email event date checks passed.');
