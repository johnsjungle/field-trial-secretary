// The QR contents never leave this device through HALO.
function broadcastPayload(mode, numbers, message) {
    const phones = [...new Set(numbers)];
    if (!phones.length || phones.some(n => !/^\+[1-9]\d{6,14}$/.test(n))) {
        throw Error('Select at least one valid phone number.');
    }
    if (mode === 'copy') return phones.join(', ');
    const body = message.trim();
    if (!body) throw Error('Enter a message first.');
    if (mode === 'iphone') {
        // The shortcut treats every line after the first as a recipient.
        return [body.replace(/[\r\n\v\f\u0085\u2028\u2029]+/g, ' '), ...phones].join('\n');
    }
    return 'sms:' + phones.join(',') + '?body=' + encodeURIComponent(body);
}

function broadcastRecipients(lists) {
    const recipients = new Map(), missing = new Set(), emails = new Map();
    for (const list of lists) {
        for (const row of list.rows) {
            const {number} = trialContactPhone(row.phone);
            if (!number) {
                missing.add(row.name + ' (' + [...row.roles].join(', ') + ')');
                continue;
            }
            if (!recipients.has(number)) recipients.set(number, {number, names:new Set(), verify:false});
            const person = recipients.get(number);
            person.names.add(row.name);
            if (row.validEmail) {
                if (!emails.has(row.email)) emails.set(row.email, new Set());
                emails.get(row.email).add(person);
            }
        }
    }
    for (const group of emails.values()) if (group.size > 1) for (const person of group) person.verify = true;
    return {missing:[...missing], people:[...recipients.values()].map(p => ({...p, name:[...p.names].join(' / ')}))
        .sort((a,b) => a.name.localeCompare(b.name))};
}

function setupBroadcast() {
    const el = id => document.getElementById(id);
    const dialog = el('broadcast'), days = el('smsDays'), people = el('smsPeople');
    const mode = el('smsMode'), consent = el('smsConsent'), message = el('smsText');
    const error = el('smsError'), template = el('smsTemplate'), qr = el('smsQR');
    const checked = root => [...root.querySelectorAll('input:checked')].map(box => box.value);
    function choice(label, value, selected) {
        const item = document.createElement('label'), box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = selected;
        box.value = value;
        item.append(box, document.createTextNode(label));
        return item;
    }
    function updateCount() {
        error.textContent = '';
        el('smsCount').textContent = checked(people).length + ' of ' + people.childElementCount + ' unique numbers selected';
    }
    function refreshPeople() {
        const selected = checked(days).map(id => trials.find(t => t.id === id)).filter(Boolean);
        const judges = el('contactJudges').checked;
        const list = broadcastRecipients(selected.map(t => trialContactList(t, judges)));
        el('smsDaysLabel').textContent = (selected.map(t => trialDayLabel(t.startsOn) || t.trialName).join(' · ') ||
            'Choose trial days') + (judges ? ' · Including judges' : ' · Entries only');
        people.replaceChildren(...list.people.map(p => choice(p.name + ' · ' + p.number +
            (p.verify ? ' · Verify shared email' : ''), p.number, !p.verify)));
        el('smsMissing').textContent = [
            list.missing.length && 'Missing or invalid phone, excluded — ' + list.missing.join(', '),
            list.people.some(p => p.verify) && 'Different numbers share an email. Check those numbers before selecting them.'
        ].filter(Boolean).join(' ');
        consent.checked = false;
        updateCount();
    }
    function updateMode() {
        el('smsRisk').hidden = mode.value !== 'android';
        el('smsHelp').hidden = mode.value !== 'iphone';
        template.closest('label').hidden = message.closest('label').hidden = mode.value === 'copy';
        consent.checked = false;
        error.textContent = '';
    }
    function showSetup() {
        qr.replaceChildren();
        el('smsPreview').textContent = '';
        el('smsSetup').hidden = false;
        el('smsScan').hidden = true;
        dialog.scrollTop = 0;
    }
    el('openBroadcast').onclick = () => {
        const day = el('contactDay');
        message.value = template.value = '';
        days.replaceChildren(...[...day.options].map(o => choice(o.text, o.value, o.value === day.value)));
        days.parentElement.open = false;
        mode.value = 'android';
        showSetup();
        updateMode();
        refreshPeople();
        dialog.showModal();
    };
    el('smsClose').onclick = () => dialog.close();
    dialog.onclose = () => {
        if (dialog.open) return;
        showSetup();
        message.value = template.value = '';
        people.replaceChildren();
        days.replaceChildren();
        el('smsMissing').textContent = '';
    };
    days.onchange = () => {
        refreshPeople();
        if (template.value) template.onchange();
        error.textContent = 'Trial days changed. Review the updated recipient list and dates in your message.';
    };
    people.onchange = updateCount;
    mode.onchange = updateMode;
    for (const id of ['smsAll','smsNone']) el(id).onclick = () => {
        for (const box of people.querySelectorAll('input')) box.checked = id === 'smsAll';
        updateCount();
    };
    template.onchange = () => {
        const dates = checked(days).map(id => trials.find(t => t.id === id)).filter(Boolean)
            .map(t => trialDayLabel(t.startsOn) || t.trialName).join(' and ');
        const text = {
            Cancellation: 'The trial on ' + dates + ' has been cancelled. Please confirm receipt.',
            'Weather delay': 'The trial on ' + dates + ' is delayed due to weather. Please wait for an update.',
            Reminder: 'Reminder for the trial on ' + dates + '. Please check the premium for roll call times.'
        }[template.value];
        if (text) message.value = text;
    };
    message.oninput = () => { template.value = ''; };
    el('smsBack').onclick = showSetup;
    el('smsStart').onclick = () => {
        error.textContent = '';
        const numbers = checked(people);
        const android = mode.value === 'android', iphone = mode.value === 'iphone';
        try {
            const payload = broadcastPayload(mode.value, numbers, message.value);
            if (android && !consent.checked) throw Error('Confirm Mass text is enabled before creating the code.');
            if (typeof qrcode !== 'function') throw Error('QR encoder unavailable. Reopen HALO or use Copy numbers for texting.');
            qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
            const code = qrcode(0, 'M');
            code.addData(payload);
            code.make();
            const scale = Math.max(3, Math.min(8, Math.floor((dialog.clientHeight - 40) / (code.getModuleCount() + 8))));
            qr.innerHTML = code.createSvgTag(scale, scale * 4);
            el('smsProgress').textContent = numbers.length + ' unique numbers · ' + mode.selectedOptions[0].text;
            el('smsNames').textContent = el('smsDaysLabel').textContent;
            el('smsGuide').textContent = android
                ? 'Scan with Camera or Lens. Check for all ' + numbers.length + ' recipients and the full message. Only send as individual SMS. If it opens a group, drops numbers or shows the wrong message, stop. Try Copy numbers as text instead.'
                : iphone ? 'Run your configured shortcut to scan once. Review the individual texts on your iPhone. Line breaks in the message become spaces.'
                : 'Scan and copy the numbers into a mass texting app. Confirm the recipient count and privacy settings. This code contains numbers only.';
            el('smsPreview').textContent = iphone ? payload.split('\n')[0] : android ? message.value.trim() : '';
            el('smsSetup').hidden = true;
            el('smsScan').hidden = false;
            qr.scrollIntoView({block:'nearest'});
        } catch (err) {
            error.textContent = /overflow/i.test(String(err)) ? 'Too much data for one QR code. Shorten the message or select fewer recipients.' : String(err.message || err);
            error.scrollIntoView({block:'nearest'});
        }
    };
}
setupBroadcast();
