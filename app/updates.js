let programUpdateState=null, programUpdateTimer=null, programUpdateAutoInstall=false, programUpdateInstallRequested=false;
let pendingRestartVersion = '', updateStatusFailures = 0;
let versionBrowserStarted=false, versionBrowserIndex=null, versionBrowserOnline=false;
function compareReleaseVersions(a,b) {
    const parse=v=>/^\d+(?:\.\d+)+$/.test(String(v)) ? String(v).split('.').map(Number) : null;
    const aa=parse(a),bb=parse(b);if(!aa || !bb) throw new Error('Invalid version number.');
    const length=Math.max(aa.length,bb.length);
    for(let i=0;i<length;i++) if((aa[i]||0)!==(bb[i]||0)) return (aa[i]||0)>(bb[i]||0)?1:-1;
    return 0;
}
function safeReleaseUrl(value) {
    try {const u=new URL(value);return u.protocol==='https:' && !u.username && !u.password && ['github.com','drive.google.com','docs.google.com','drive.usercontent.google.com'].includes(u.hostname) ? u.href : '';}catch{return '';}
}
function validateVersionIndex(value) {
    if(!value || value.schemaVersion!==1 || !Array.isArray(value.versions) || value.versions.length>200) throw new Error('Unsupported version list.');
    const seen=new Set();
    value.versions.forEach(v=>{compareReleaseVersions(v.version,v.version);if(seen.has(v.version)||!['available','pending','archived'].includes(v.status)||!['stable','beta'].includes(v.channel))throw new Error('Invalid release entry.');seen.add(v.version);});
    return value;
}
function versionLink(label,url) {
    const safe=safeReleaseUrl(url);if(!safe)return null;
    const a=document.createElement('a');a.textContent=label;a.href=safe;a.target='_blank';a.rel='noopener noreferrer';a.className='version-download-link';return a;
}
function renderVersionBrowser() {
    document.getElementById('installedVersionText').textContent=`Installed: v${appVersionInfo.version} (${appVersionInfo.channel || 'local'})`;
    const list=document.getElementById('availableVersions'),folder=document.getElementById('versionFolderLink');list.replaceChildren();folder.replaceChildren();
    if(!versionBrowserIndex)return;
    const folderLink=versionLink('Open public installer downloads',versionBrowserIndex.releasesUrl);if(folderLink)folder.appendChild(folderLink);
    const beta=document.getElementById('includeBetaVersions').checked;
    const versions=versionBrowserIndex.versions.filter(v=>beta || v.channel==='stable').slice().sort((a,b)=>compareReleaseVersions(b.version,a.version));
    for(const release of versions){
        const card=document.createElement('article');card.className='version-card';
        const title=document.createElement('h3');title.textContent=`v${release.version} · ${release.channel}${release.version===appVersionInfo.version?' · Installed':''}${release.status==='pending'?' · Downloads pending':release.status==='archived'?' · Documentation only':''}`;
        const date=document.createElement('p');date.textContent=release.date || '';
        const summary=document.createElement('p');summary.textContent=release.summary || '';
        const links=document.createElement('div');links.className='button-row';
        for(const [label,url] of [['README',release.readmeUrl],['Release notes',release.notesUrl]]){const link=versionLink(label,url);if(link)links.appendChild(link);}
        if(release.status==='available'){
            if(programUpdateState?.supported && compareReleaseVersions(release.version,appVersionInfo.version)>0 && release.updates?.[programUpdateState.platform]) {
                const button=document.createElement('button');button.type='button';button.textContent=`Update Program to v${release.version}`;
                button.disabled=['preparing','ready','installing'].includes(programUpdateState.phase);
                if (programUpdateState.version === release.version && button.disabled) {
                    button.textContent = programUpdateState.phase === 'preparing' ? 'Preparing update…' :
                        programUpdateState.phase === 'installing' ? 'Installing and restarting…' : 'Update ready';
                }
                button.addEventListener('click',()=>startAutomaticProgramUpdate(release.version));links.appendChild(button);
            }
            for(const [key,label] of [['windows','Download Windows'],['linuxAppImage','Download Ubuntu — AppImage'],['linuxDeb','Download Ubuntu — .deb'],['appleSilicon','Download Mac — Apple Silicon'],['intel','Download Mac — Intel']]){const link=versionLink(label,release.downloads?.[key]);if(link)links.appendChild(link);}
            const legacy=versionLink('Release downloads',release.releaseUrl);if(legacy)links.appendChild(legacy);
        }
        card.append(title,date,summary,links);list.appendChild(card);
    }
    const latest=versions.find(v=>v.status==='available');
    const newer=latest && compareReleaseVersions(latest.version,appVersionInfo.version)>0;
    document.getElementById('versionCheckMessage').textContent=(versionBrowserOnline?'Online list checked. ':'Bundled list — check online for current availability. ')+(newer?`Update available: v${latest.version}.`:'No newer available release is listed for this selection.');
}
async function initializeVersionBrowser(){
    if(versionBrowserStarted){renderVersionBrowser();return;}versionBrowserStarted=true;
    document.getElementById('checkVersionsButton').addEventListener('click',checkAvailableVersions);
    document.getElementById('includeBetaVersions').addEventListener('change',renderVersionBrowser);
    refreshProgramUpdate();
    try {const r=await fetch('version-index.json');if(!r.ok)throw new Error();versionBrowserIndex=validateVersionIndex(await r.json());renderVersionBrowser();}
    catch {document.getElementById('versionCheckMessage').textContent='Bundled list unavailable. Click Check for Updates to try online.';}
}
async function checkAvailableVersions(){
    const button=document.getElementById('checkVersionsButton');button.disabled=true;
    if (!programUpdateState || updateStatusFailures) refreshProgramUpdate();
    document.getElementById('versionCheckMessage').textContent='Checking for updates…';
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    try{
        const url=new URL(appVersionInfo.latestVersionUrl);
        if(url.protocol!=='https:' || url.hostname!=='raw.githubusercontent.com' || !url.pathname.startsWith('/johnsjungle/field-trial-secretary-updates/'))throw new Error();
        const response=await fetch(url.href,{cache:'no-store',signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        if(!response.ok)throw new Error();
        const text=await response.text();if(text.length>1000000)throw new Error();
        versionBrowserIndex=validateVersionIndex(JSON.parse(text));versionBrowserOnline=true;renderVersionBrowser();
    }catch{versionBrowserOnline=false;renderVersionBrowser();document.getElementById('versionCheckMessage').textContent='Could not check online. Check your internet connection and try again. The last loaded version list remains below.';}
    finally{clearTimeout(timer);button.disabled=false;}
}

function startAutomaticProgramUpdate(version) {
    if (['preparing','ready','installing'].includes(programUpdateState?.phase)) return;
    programUpdateAutoInstall = true;
    programUpdateInstallRequested = false;
    programUpdateState = {...programUpdateState, phase:'preparing', version, message:'Checking the verified download for v' + version + '…'};
    renderProgramUpdate();
    renderVersionBrowser();
    return programUpdateAction('prepare', {version});
}

function showUpdateFailure(message) {
    programUpdateAutoInstall = false;
    programUpdateInstallRequested = false;
    pendingRestartVersion = '';
    const detail = 'HALO update failed. ' + message;
    programUpdateState = {...programUpdateState, phase:programUpdateState?.phase === 'ready' ? 'ready' : 'error', message:detail};
    renderProgramUpdate();
    renderVersionBrowser();
    if (typeof showActionToast === 'function') showActionToast(detail, 'error', 10000);
}

function acceptUpdateState(state) {
    updateStatusFailures = 0;
    programUpdateState = state;
    if (state.phase === 'error') return showUpdateFailure(state.message || 'Check the download and try again.');
    renderProgramUpdate();
    if (versionBrowserIndex) renderVersionBrowser();
    if (state.phase === 'ready' && programUpdateAutoInstall && !programUpdateInstallRequested && state.token) {
        return programUpdateAction('install', {token:state.token});
    }
    scheduleProgramUpdate();
}

async function programUpdateAction(action, payload = {}) {
    clearTimeout(programUpdateTimer);
    if (action === 'install') {
        if (programUpdateInstallRequested) return;
        programUpdateInstallRequested = true;
        pendingRestartVersion = programUpdateState.version;
        programUpdateState.message = 'Backing up the trial database before installation…';
        renderProgramUpdate();
    }
    try {
        const response = await fetch('/api/update-' + action, {
            method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload),
        });
        const result = await response.json();
        if (!response.ok || !result.ok) return showUpdateFailure(result.error || 'Update request failed.');
        acceptUpdateState(result);
    } catch (error) {
        // The server may close the connection during restart. Never repeat an install POST.
        if (action === 'install' && pendingRestartVersion) {
            programUpdateState = {...programUpdateState, phase:'installing', message:'Waiting for HALO to restart…'};
            renderProgramUpdate();
            scheduleProgramUpdate();
        } else showUpdateFailure(error.message);
    }
}

function scheduleProgramUpdate() {
    clearTimeout(programUpdateTimer);
    if (['preparing','installing'].includes(programUpdateState?.phase)) {
        programUpdateTimer = setTimeout(refreshProgramUpdate, 2000);
    }
}

async function refreshProgramUpdate() {
    try {
        const response = await fetch('/api/update-status', {cache:'no-store'});
        if (!response.ok) throw new Error('Could not check update status.');
        const state = await response.json();
        if (!state.ok) throw new Error(state.error || 'Could not read update status.');
        // Only a restart requested by this page may reload it. An old lastResult
        // must never trigger another reload when Admin opens.
        if (pendingRestartVersion && state.phase === 'idle') {
            const version = await fetch('/api/version', {cache:'no-store'});
            if (!version.ok) throw new Error('Waiting for the restarted app.');
            const running = (await version.json()).appVersion?.version;
            if (running === pendingRestartVersion) {
                pendingRestartVersion = '';
                window.location.reload();
                return;
            }
            if (state.lastResult?.phase === 'error' && state.lastResult.version === pendingRestartVersion) {
                return showUpdateFailure(state.lastResult.message);
            }
            throw new Error('Waiting for the new version.');
        }
        if (pendingRestartVersion && state.phase === 'ready') {
            return showUpdateFailure('Installation did not start. Retry Install and Restart or cancel the update.');
        }
        acceptUpdateState(state);
    } catch (error) {
        updateStatusFailures++;
        const busy = ['preparing','installing'].includes(programUpdateState?.phase);
        if (busy && updateStatusFailures < 90) {
            programUpdateState.message = pendingRestartVersion ? 'Waiting for HALO to restart…' : 'Reconnecting to the updater…';
            renderProgramUpdate();
            scheduleProgramUpdate();
            return;
        }
        if (busy) return showUpdateFailure('Lost contact with HALO. Check the running version before retrying.');
        document.getElementById('programUpdateStatus').textContent = 'Automatic installation is unavailable. Check for Updates to retry or use the download links.';
    }
}

function renderProgramUpdate() {
    const box=document.getElementById('programUpdateStatus');box.replaceChildren();
    const state=programUpdateState;
    box.appendChild(document.createTextNode(state.supported?(state.message || state.lastResult?.message || 'Select Update Program when a newer verified release is available.'):state.reason));
    box.dataset.phase = state.phase;
    if(state.phase==='ready' && !programUpdateAutoInstall && !programUpdateInstallRequested) {
        for(const [label,action] of [['Install and Restart','install'],['Cancel Update','cancel']]) {
            const button=document.createElement('button');button.type='button';button.textContent=label;
            button.addEventListener('click',()=>programUpdateAction(action,{token:state.token}));box.appendChild(button);
        }
    }
}
