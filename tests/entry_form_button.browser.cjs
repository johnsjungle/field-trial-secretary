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
        await page.evaluate(() => {
            trials = [{ id: 'trial', association: 'AKC', trialName: 'Test Trial', clubName: 'Test Club',
                startsOn: '2026-12-15', endsOn: '2026-12-15', entries: [{ id: 'entry', callName: 'Old',
                    registeredName: 'Old Registered', owner: 'Old Owner', breed: 'WH', className: 'Open', registrationNumber: 'OLD1' }] }];
            selectedTrialId = 'trial';
            masterHounds = [];
            openTrialPdf = async (endpoint, payload) => { window.capturedEntryForm = { endpoint, payload }; return true; };
            editTrialEntry('entry');
        });
        await page.locator('#entryRegName').fill('New Registered');
        await page.locator('#entryOwnerInformation > summary').click();
        await page.locator('#entryOwner').fill('New Owner');
        await page.locator('#entryRegNumber').fill('NEW1');
        await page.locator('#printEntryFormButton').click();
        const printed = await page.evaluate(() => window.capturedEntryForm);
        assert.equal(printed.endpoint, '/api/entry-form');
        assert.equal(printed.payload.entry.registeredName, 'New Registered');
        assert.equal(printed.payload.entry.owner, 'New Owner');
        assert.equal(printed.payload.entry.registrationNumber, 'NEW1');
        await page.locator('#cancelEntryEditButton').click();
        const saved = await page.evaluate(() => ({ entry: trials[0].entries[0], editingEntryId }));
        assert.equal(saved.entry.registeredName, 'Old Registered');
        assert.equal(saved.entry.owner, 'Old Owner');
        assert.equal(saved.editingEntryId, '');
        assert.deepEqual(errors, []);
        console.log('Entry form prints editor values without saving; Cancel Edit discards changes.');
    } finally {
        await browser.close();
        await new Promise((resolve) => server.close(resolve));
    }
})().catch((error) => { console.error(error); process.exitCode = 1; });
