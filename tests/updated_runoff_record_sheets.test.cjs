const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('app/script.js', 'utf8');
const hound = id => ({entryId:id});
let trial = {id:'trial',preliminaryDraw:{groups:[
    {id:'tie',courses:[{hounds:[hound('a')]}],finalDraw:{courses:[{hounds:[{...hound('a'),placement:'2',tieBreakLabel:'2-3 Tie',tieBreakScore:'75'}]}]},runoffs:[{courses:[{hounds:[{...hound('a'),tieBreakScore:'75'}]}]}]},
    {id:'unrelated',courses:[{hounds:[hound('b')]}]},
]}};
let request;
let message;
let fail = false;
const context = vm.createContext({
    readForm:()=>structuredClone(trial), upsertTrial:t=>{trial=t;}, saveTrials:()=>{},
    saveToSQLite:async()=>{}, isLocalServerMode:()=>true, rulesForTrial:()=>({association:'AKC'}),
    getAsfaRecordLayout:()=>({}),getAsfaEntryLayout:()=>({}),getAsfaLciEntryLayout:()=>({}),
    window:{open:()=>({location:'',close:()=>{}})},URL:{createObjectURL:()=> 'blob:test'},
    document:{getElementById:()=>({})},runoffMessage:{},
    clean:x=>String(x||'').toUpperCase(),markTrialGuidePrinted:()=>{},
    hasScoreValue:value=>value !== '' && value !== undefined && value !== null,
    showMessage:(_,text,tone)=>{message={text,tone};},
    fetch:async(_,options)=>{request=JSON.parse(options.body);return {ok:!fail,json:async()=>({error:'PDF failed'}),blob:async()=>({})};},
});
vm.runInContext(source.slice(source.indexOf('function runoffRecordSheetSnapshots('),source.indexOf('async function printBieRecordSheets(')),context);
(async()=>{
    const drawBefore=JSON.stringify(trial.preliminaryDraw);
    await context.printUpdatedRunoffRecordSheets();
    assert.deepEqual(request.groupIds,['tie']);
    assert.equal(JSON.stringify(trial.preliminaryDraw),drawBefore,'printing preserves scoring and draws');
    assert.equal(context.updatedRunoffRecordGroupIds(trial).length,0);
    const legacyGroup=trial.preliminaryDraw.groups[0];
    trial.printStatusFingerprints.runoffRecordSheets.tie=JSON.stringify({group:legacyGroup,bobRunoffs:[],entries:[],awards:[]});
    assert.equal(context.updatedRunoffRecordGroupIds(trial).length,0,'v0.5.10 printed results retain their baseline');
    trial.printStatusFingerprints.runoffRecordSheets.tie=context.runoffRecordSheetSnapshots(trial).get('tie');
    request=null;
    await context.printUpdatedRunoffRecordSheets();
    assert.equal(request,null,'unchanged sheets must not request another PDF');
    assert.match(message.text,/No newly resolved/);
    trial.preliminaryDraw.groups[0].runoffs[0].courses[0].hounds[0].tieBreakScore='76';
    trial.preliminaryDraw.groups[0].finalDraw.courses[0].hounds[0].tieBreakScore='76';
    fail=true;
    await context.printUpdatedRunoffRecordSheets();
    assert.equal(context.updatedRunoffRecordGroupIds(trial).length,1,'failed PDF must remain pending');
    assert.match(message.text,/PDF failed/);
    fail=false;
    await context.printUpdatedRunoffRecordSheets();
    assert.equal(context.updatedRunoffRecordGroupIds(trial).length,0);
    trial.preliminaryDraw.groups[0].runoffs[0].courses[0].hounds[0].blanketColor='Blue';
    assert.equal(context.updatedRunoffRecordGroupIds(trial).length,0,'blanket changes alone do not trigger result printing');
    const pending={id:'pending',courses:[{hounds:[hound('c')]}],finalDraw:{courses:[{hounds:[{...hound('c'),placement:'2-3 Tie',tieBreakLabel:'2-3 Tie',tieBreakScore:'77'}]}]},runoffs:[{courses:[{hounds:[{...hound('c'),tieBreakScore:'77'}]}]}]};
    trial.preliminaryDraw.groups.push(pending);
    assert.equal(context.updatedRunoffRecordGroupIds(trial).length,0,'partial tie scores remain excluded');
    trial.preliminaryDraw.groups.push({id:'bob-opponent',courses:[{hounds:[hound('d')]}]});
    trial.bobRunoffs=[{key:'bob',courses:[{hounds:[{entryId:'c',bobScore:'70'},{entryId:'d',bobScore:''}]}]}];
    assert.equal(context.updatedRunoffRecordGroupIds(trial).length,0,'pending BOB is excluded');
    trial.bobRunoffs[0].courses[0].hounds[1].bobScore='80';
    trial.resultState={bobResultsByEntry:{d:'BOB'}};
    assert.deepEqual(Array.from(context.updatedRunoffRecordGroupIds(trial)),['pending','bob-opponent'],'resolved BOB includes both affected sheets');
    console.log('Updated runoff sheets: selected groups only, successful-print tracking, unchanged omission, failure retry, and score/draw preservation passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
