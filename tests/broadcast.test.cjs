const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '../app', file), 'utf8');
const script = read('script.js');
const {broadcastPayload, broadcastRecipients} = new Function(
    script.slice(script.indexOf('function trialContactPhone('),script.indexOf('function trialContactList(')) +
    read('broadcast.js').split('function setupBroadcast(')[0] + 'return {broadcastPayload,broadcastRecipients};')();
const numbers = Array.from({length:30},(_,i)=> '+120255501'+String(i).padStart(2,'0'));
const msg = 'Trial #1 & #2? 50% + café';
const data = broadcastPayload('android',[...numbers,numbers[0]],msg);
assert.equal(data,'sms:'+numbers.join(',')+'?body='+encodeURIComponent(msg));
assert.equal(broadcastPayload('copy',numbers,''),numbers.join(', '));
assert.deepEqual(broadcastPayload('iphone',numbers,msg+'\r\nNow').split('\n'),[msg+' Now',...numbers]);
assert.throws(()=>broadcastPayload('android',[],msg));
assert.throws(()=>broadcastPayload('android',['+12025550112?body=bad'],msg));
assert.throws(()=>broadcastPayload('android',numbers,' '));
const row = {phone:numbers[0],name:'A',roles:['Spot'],email:'test@example.com',validEmail:true};
const {people,missing} = broadcastRecipients([{rows:[row,{...row,phone:'unknown'}]},
    {rows:[{...row,phone:'(202) 555-0100'},{...row,phone:numbers[1]}]}]);
assert.equal(people.length,2);
assert.ok(people.every(p=>p.verify));
assert.equal(missing.length,1);
const qr = require('../app/vendor/qrcode.js')(0,'M');
qr.addData(data);
qr.make();
assert.match(qr.createSvgTag(), /<svg/);
