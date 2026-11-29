const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { chromium } = require('C:/Users/johns/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = path.resolve('app');
const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const filename = path.resolve(root, '.' + decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
    if (!filename.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    const type = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'}[path.extname(filename)] || 'application/octet-stream';
    fs.readFile(filename, (error, data) => {
        if (error) { res.writeHead(404).end(); return; }
        res.writeHead(200, {'Content-Type':type}).end(data);
    });
});
(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const browser = await chromium.launch({headless:true, executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(String(error)));
        await page.route('**/api/**', route => {
            const name = new URL(route.request().url()).pathname;
            if (name === '/api/version') return route.fulfill({json:{ok:true,appVersion:{version:'test'}}});
            if (name === '/api/state') return route.fulfill({json:{ok:true,state:null}});
            if (name === '/api/database-setup-status') return route.fulfill({json:{ok:true,ready:true}});
            return route.fulfill({json:{ok:true}});
        });
        await page.goto(`http://127.0.0.1:${server.address().port}/`, {waitUntil:'networkidle'});
        await page.locator('#startupSplash').waitFor({state:'hidden',timeout:15000});


        const cases = await page.evaluate(() => {
            const original={readForm,getSelectedTrial,upsertTrial,saveTrials,render};
            const cases=[];
            let trial;
            try {
                readForm=()=>structuredClone(trial);getSelectedTrial=()=>trial;
                upsertTrial=value=>{trial=value;};saveTrials=()=>{};render=()=>{};
                for (const association of ['AKC','ASFA']) {
                    document.getElementById('association').value=association;
                    const base=association==='AKC'?35:75;
                    const entries=Array.from({length:6},(_,i)=>({id:`dog-${i}`,callName:`Hound${i}`,breed:'RR',className:'Open',registrationNumber:`HP-TEST-${i}`,rollCallStatus:'present'}));
                    const courses=[0,1].map(index=>({id:`course-${index}`,number:index+1,hounds:entries.slice(index*3,index*3+3).map((entry,i)=>({
                        ...entry,entryId:entry.id,stake:'Open',blanketColor:['Yellow','Pink','Blue'][i],drawPosition:i+1,
                        prelimJudge1Score:String(base+(entry.id==='dog-0'?5:0)),prelimJudge2Score:String(base+(entry.id==='dog-0'?5:0)),
                        prelimScore:String((base+(entry.id==='dog-0'?5:0))*2),
                    }))}));
                    let group={id:'rr-open',breed:'RR',stake:'Open',courses,finalDraw:{courses:courses.map(course=>({...course,hounds:course.hounds.map(h=>({...h,
                        finalJudge1Score:h.prelimJudge1Score,finalJudge2Score:h.prelimJudge2Score,finalScore:h.prelimScore,
                        finalBlanketColor:h.blanketColor,finalCode:`${course.number}${h.blanketColor[0]}`,
                    }))}))}};
                    trial={id:`tie-test-${association}`,association,trialName:'Five-way tie test',clubName:'Test Club',startsOn:'2026-11-02',eventNumber:'TEST-TIE',entries,runPlan:[{breed:'RR',runOrder:1,judge1:'Judge One',judge2:'Judge Two'}],preliminaryDraw:{groups:[group]},scorebook:{}};
                    group=recomputeFinalPlacements(group,trial);trial.preliminaryDraw.groups=[group];
                    const tie=tieBreakGroups(group)[0];
                    const rawLabel=tie.label;
                    const runoff=createRunoffDrawFromRows(tie.rows,tie);
                    group.runoffs=[runoff];
                    const drawBefore=JSON.stringify(runoff.courses.map(c=>({number:c.number,hounds:c.hounds.map(h=>[h.entryId,h.tieBreakBlanketColor,h.tieBreakCode])})));
                    const pending=updatedRunoffRecordGroupIds(trial);
                    const printLabel=runoffPrintTrial(trial).preliminaryDraw.groups.find(g=>g.id.includes('tie:')).runoffText;
                    const ids=tie.rows.map(r=>r.hound.entryId);
                    const partial=[];
                    ids.forEach((id,index)=>{
                        updateTieBreakResult(group.id,id,rawLabel,{judge1:String(base+5-index),judge2:String(base+5)},tie.combinedScore);
                        if(index<ids.length-1)partial.push(updatedRunoffRecordGroupIds(trial));
                    });
                    group=trial.preliminaryDraw.groups[0];
                    const placements=finalsRowsForGroup(group).map(r=>({name:r.hound.callName,placement:r.hound.placement}));
                    const drawAfter=JSON.stringify(group.runoffs[0].courses.map(c=>({number:c.number,hounds:c.hounds.map(h=>[h.entryId,h.tieBreakBlanketColor,h.tieBreakCode])})));
                    renderRibbonReportPrint(trial,[group],'firstFirst');
                    const headers=[...document.querySelectorAll('#scoreReportGroups thead th')].map(n=>n.textContent);
                    const fifth=ribbonPlacementsForGroup(group,trial)[association==='AKC'?'5':'NBQ'];
                    const runoffFifth=runoffRows(group.runoffs[0]).find(r=>r.hound.entryId===ids[3]).hound.tieBreakResolvedPlacement;
                    const recordIds=updatedRunoffRecordGroupIds(trial);
                    cases.push({association,rawLabel,displayLabel:displayTieLabel(rawLabel),printLabel,tieCount:tie.rows.length,
                        courseSizes:runoff.courses.map(c=>c.hounds.length),pending,partial,placements,headers,fifth,runoffFifth,recordIds,drawUnchanged:drawBefore===drawAfter,trial,
                        recordLayout:getAsfaRecordLayout(),judgeLayout:getAsfaJudgeLayout()});
                }
                return cases;
            } finally {Object.assign(window,original);}
        });
        for(const c of cases){
            const fifth=c.association==='AKC'?'5':'NBQ';
            assert.equal(c.tieCount,5);
            assert.equal(c.displayLabel,`2-${fifth} Tie`);
            assert.equal(c.printLabel,`2-${fifth} Tie`);
            assert.deepEqual([...c.courseSizes].sort(),[2,3]);
            assert.deepEqual(c.pending,[]);
            assert(c.partial.every(ids=>ids.length===0),'incomplete scores must not select record sheets');
            assert.deepEqual(c.placements.map(r=>r.placement),['1','2','3','4',fifth,'']);
            assert(c.headers.includes(c.association==='AKC'?'5th':'NBQ'));
            assert.equal(c.fifth,'Hound4');
            assert.equal(c.runoffFifth,fifth);
            assert.deepEqual(c.recordIds,['rr-open']);
            assert.equal(c.drawUnchanged,true);
        }
        assert.deepEqual(errors,[]);
        fs.mkdirSync('tmp/tie-ribbon-checks',{recursive:true});
        fs.writeFileSync('tmp/tie-ribbon-checks/cases.json',JSON.stringify(cases,null,2));
        console.log('AKC and ASFA five-way tie lifecycle passed: all five dogs retained, full placement ranges, 5th/NBQ ribbon winners, unchanged draws, pending-score exclusion and resolved-record selection.');
    } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
