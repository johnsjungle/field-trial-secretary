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
    const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' }[path.extname(filename)] || 'application/octet-stream';
    fs.readFile(filename, (error, data) => error ? res.writeHead(404).end() : res.writeHead(200, { 'Content-Type': type }).end(data));
});

(async () => {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(String(error)));
        await page.route('**/api/**', (route) => {
            const pathname = new URL(route.request().url()).pathname;
            if (pathname === '/api/version') return route.fulfill({ json: { ok: true, appVersion: { version: 'test' } } });
            if (pathname === '/api/database-setup-status') return route.fulfill({ json: { ok: true, ready: true } });
            if (pathname === '/api/state') return route.fulfill({ json: { ok: true, state: null } });
            return route.fulfill({ json: { ok: true } });
        });
        await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'networkidle' });
        await page.locator('#startupSplash').waitFor({ state: 'hidden', timeout: 10000 });
        const result = await page.evaluate(() => {
            const trial = {
                id: 'akc-tests', association: 'AKC', trialName: 'Test AKC Trial', clubName: 'Test Club',
                startsOn: '2026-12-13', endsOn: '2026-12-13', entries: [],
                akcTests: [
                    { id: 'jc-1', testType: 'JC', callName: 'Junior', registeredName: 'Junior Dog', breed: 'WH', registrationNumber: 'HP100', owner: 'Owner One' },
                    { id: 'qc-1', testType: 'QC', callName: 'Qualified', registeredName: 'Qualified Dog', breed: 'RR', registrationNumber: 'HP200', owner: 'Owner Two' },
                ],
                runPlan: [],
            };
            trial.runPlan = buildRunPlanRowsForTrial(trial);
            renderWorkerSheet(trial);
            renderRollCallSheet(trial);
            renderRollCall(trial);
            trial.eventFields = [{ id: 'main', name: 'Main Field' }, { id: 'tests', name: 'Test Field' }];
            trial.runPlan[0].fieldId = 'tests';
            renderPrintFieldControl(trial);
            document.getElementById('printFieldSelect').value = 'tests';
            renderWorkerSheet(trial);
            renderRollCallSheet(trial);
            let savedTestStatus = '';
            const oldReadForm = readForm;
            const oldUpsertTrial = upsertTrial;
            const oldSaveTrials = saveTrials;
            const oldRender = render;
            readForm = () => structuredClone(trial);
            upsertTrial = (updated) => { savedTestStatus = updated.akcTests[0].rollCallStatus; };
            saveTrials = () => {};
            render = () => {};
            updateAkcTestRollCall('jc-1', { rollCallStatus: 'present' });
            readForm = oldReadForm;
            upsertTrial = oldUpsertTrial;
            saveTrials = oldSaveTrials;
            render = oldRender;
            return {
                plan: trial.runPlan.map((row) => [row.breed, row.entryCount]),
                headers: document.getElementById('workerSheetHead').textContent,
                workers: document.getElementById('workerSheetTable').textContent,
                rollCall: document.getElementById('rollCallSheets').textContent,
                checkIn: document.getElementById('rollCallCheckInTable').textContent,
                workerTitle: document.getElementById('workerSheetTitle').textContent,
                savedTestStatus,
            };
        });
        assert.deepEqual(result.plan, [['JC/QC', 2]]);
        assert.match(result.headers, /JC\/QC/);
        assert.match(result.workers, /JC 1 \/ QC 1/);
        assert.match(result.rollCall, /Junior/);
        assert.match(result.rollCall, /Qualified/);
        assert.match(result.rollCall, /JC/);
        assert.match(result.rollCall, /QC/);
        assert.match(result.checkIn, /Junior/);
        assert.match(result.checkIn, /Qualified/);
        assert.match(result.workerTitle, /Test Field/);
        assert.equal(result.savedTestStatus, 'present');
        assert.deepEqual(errors, []);
        console.log('AKC JC/QC roll call and worker sheet browser checks passed.');
    } finally {
        await browser.close();
        await new Promise((resolve) => server.close(resolve));
    }
})().catch((error) => { console.error(error); process.exitCode = 1; });
