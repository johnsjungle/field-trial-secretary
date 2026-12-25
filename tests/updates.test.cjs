const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');const c=vm.createContext({URL});vm.runInContext(fs.readFileSync('app/updates.js','utf8'),c);assert.equal(c.compareReleaseVersions('0.3.10','0.3.9'),1);assert.equal(c.compareReleaseVersions('1.0.0','0.99.99'),1);assert.equal(c.compareReleaseVersions('0.3.10','0.3.10'),0);assert.throws(()=>c.compareReleaseVersions('bad','0.3.10'));for(const u of ['javascript:alert(1)','https://evil.test/a','http://drive.google.com/a','https://user:pass@github.com/a'])assert.equal(c.safeReleaseUrl(u),'');assert(c.safeReleaseUrl('https://drive.google.com/file/d/abc/view'));const index=JSON.parse(fs.readFileSync('app/version-index.json'));assert(c.validateVersionIndex(index));assert.throws(()=>c.validateVersionIndex({...index,versions:[index.versions[0],index.versions[0]]}));console.log('Update version ordering, URL validation, index validation and bundled history checks passed.');

// A previous installation must never trigger another reload on entering Admin.
(async () => {
    let reloads = 0, retries = 0;
    const actions = [];
    const state = (phase, extra={}) => ({ok:true, supported:true, phase, version:'2.0', ...extra});
    const idle = state('idle', {lastResult:{version:'2.0',phase:'complete'}});
    const replies = [idle, state('preparing'), null, state('ready',{token:'test'}), state('installing'), idle, {appVersion:{version:'2.0'}}];
    const sandbox = vm.createContext({
        window:{location:{reload(){ reloads++; }}},
        clearTimeout(){}, setTimeout(){ retries++; },
        fetch:async (path, opts) => {
            if (opts.method==='POST') actions.push(path);
            const data = replies.shift();
            if (!data) throw new Error('missed response');
            return {ok:true,json:async()=>data};
        },
    });
    vm.runInContext(fs.readFileSync('app/updates.js','utf8'),sandbox);
    sandbox.renderVersionBrowser = sandbox.renderProgramUpdate = () => {};
    await sandbox.refreshProgramUpdate();
    assert.equal(reloads,0);
    await sandbox.startAutomaticProgramUpdate('2.0');
    await sandbox.refreshProgramUpdate();
    assert.equal(retries,2);
    await sandbox.refreshProgramUpdate();
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(actions,['/api/update-prepare','/api/update-install']);
    await sandbox.refreshProgramUpdate();
    assert.equal(reloads,1);
    replies.push(idle);
    await sandbox.refreshProgramUpdate();
    assert.equal(reloads,1);
    replies.push(state('error',{message:'Installer checksum failed.'}));
    await sandbox.startAutomaticProgramUpdate('2.1');
    assert.match(vm.runInContext('programUpdateState.message',sandbox), /checksum failed/);
    console.log('Update retry, restart, stale history and error checks passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
