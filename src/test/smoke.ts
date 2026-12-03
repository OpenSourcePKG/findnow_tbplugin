/*
 * Smoke test, run inside Thunderbird by test/smoke-test.sh (not part of the add-on).
 *
 * Runs the real save flow against a message in Local Folders. Only the native
 * directory picker is replaced, it cannot be operated headless. The result is
 * written as JSON to /out/report.json through the Experiment API.
 */

// polling loops (wait for Local Folders, wait for the move to the trash) must run sequentially
/* eslint-disable no-await-in-loop */
import {MessageHeader} from 'mozilla-webext-types';
import {formatDate} from '../chrome/content/inc/Filename';
import {apiUrl, hostPattern, instancePatterns, isOnFindnow, launcherTarget} from '../chrome/content/inc/FindnowWeb';
import {getDisplayedMessages, getFullSubject} from '../chrome/content/inc/Mail';
import {pickSaveFolder, preselectedDirectory, saveMessageAsEml, saveMessagesAsEml} from '../chrome/content/inc/SaveEml';
import {defaultDirectories, loadSettings, updateSettings} from '../chrome/content/inc/Settings';

const OUT_DIR = '/out';

type Check = {name: string; ok: boolean; detail?: unknown;};

const checks: Check[] = [];

const check = (name: string, ok: boolean, detail?: unknown): void => {
    checks.push({name,
        ok,
        detail});
};

const sleep = async(ms: number): Promise<void> => new Promise((resolve) => {
    setTimeout(resolve, ms);
});

const folderUse = (header: MessageHeader): string[] => (header.folder as unknown as {specialUse?: string[];}).specialUse ?? [];

/**
 * Import test messages (packaged with the test add-on) into a new folder in
 * Local Folders. Needs the test-only permissions accountsRead,
 * accountsFolders and messagesImport.
 * @param {string} folderName
 * @param {string[]} files
 * @returns {MessageHeader[]}
 */
const importTestMessages = async(folderName: string, files: string[]): Promise<MessageHeader[]> => {
    const api = browser as any;
    let accounts: any[] = [];

    for (let i = 0; i < 60 && accounts.length === 0; i++) {
        accounts = (await api.accounts.list()).filter((a: any) => a.type === 'local');

        if (accounts.length === 0) {
            await sleep(500);
        }
    }

    if (accounts.length === 0) {
        throw new Error(`no Local Folders account: ${JSON.stringify(await api.accounts.list(false))}`);
    }

    const folder = await api.folders.create(accounts[0].rootFolder.id, folderName);
    const headers: MessageHeader[] = [];

    for (const file of files) {
        const blob = await (await fetch(`/${file}`)).blob();

        headers.push(await api.messages.import(new File([blob], file), folder.id));
    }

    return headers;
};

const run = async(): Promise<void> => {
    // the native folder picker is replaced: it always "picks" OUT_DIR
    const pickerCalls: string[] = [];
    let picked = OUT_DIR;

    browser.findnow.showDirectoryPicker = async(defaultPath: string): Promise<string> => {
        pickerCalls.push(defaultPath);
        return picked;
    };

    // settings: stored partial settings are merged with the defaults
    await browser.storage.local.set({findnow: {move_to_trash: true}});

    const merged = await loadSettings();

    check('settings merged with defaults', merged.move_to_trash && merged.export_filenames_addtime && merged.export_eml_dir === '', merged);

    await updateSettings({export_eml_use_sub_dir: true,
        export_eml_sub_dir: 'sub',
        use_filename_abbreviation: true,
        filename_abbreviation: 'FN'});

    // message in Local Folders
    const [message] = await importTestMessages('Smoke', ['message.eml']);

    check('test message imported', Boolean(message?.id), message?.subject);

    // displayed message (MV3 getDisplayedMessages)
    const tab = await (browser.messageDisplay as any).open({messageId: message.id,
        location: 'tab'});
    const displayed = await getDisplayedMessages(tab.id);

    check('getDisplayedMessages returns the opened message', displayed.length === 1 && displayed[0].id === message.id, displayed.map((m) => m.id));

    // full subject keeps the "Re:" prefix
    const subject = await getFullSubject(message);

    check('full subject', subject === 'Re: Smoke test äöü / 1', subject);

    // save flow incl. subfolder, abbreviation and trash
    const settings = await loadSettings();
    const saved = await saveMessageAsEml(message, settings, {subject,
        trash: true});

    check('saveMessageAsEml returns true', saved);
    check('picker preselects nothing on first use', pickerCalls[0] === '', pickerCalls);

    const after = await loadSettings();

    check('last used directory remembered (with subfolder)', after.last_used_directory === `${OUT_DIR}/sub`, after.last_used_directory);

    // the message is moved to the trash
    let trashed: MessageHeader|undefined;

    for (let i = 0; i < 20 && !trashed; i++) {
        const {messages: all} = await browser.messages.query({headerMessageId: message.headerMessageId});

        trashed = all.find((m) => folderUse(m).includes('trash'));

        if (!trashed) {
            await sleep(250);
        }
    }

    check('message moved to the trash', Boolean(trashed), trashed && folderUse(trashed));

    // second save: picker preselects the last used directory; message in trash stays there
    if (trashed) {
        const savedAgain = await saveMessageAsEml(trashed, await loadSettings(), {subject: 'second',
            trash: true});

        check('second save returns true', savedAgain);
        check('picker preselects the last used directory', pickerCalls[1] === `${OUT_DIR}/sub`, pickerCalls);

        const {messages: still} = await browser.messages.query({headerMessageId: message.headerMessageId});

        check('message in the trash is not deleted again', still.length === 1 && folderUse(still[0]).includes('trash'), still.map(folderUse));
    }

    // multiple default directories (#39): one per line, whitespace and empty lines ignored
    await updateSettings({export_eml_use_dir: true,
        export_eml_dir: ' /a \n\n/out\r\n/c\n'});

    const multi = await loadSettings();

    check('default directories split per line', JSON.stringify(defaultDirectories(multi)) === '["/a","/out","/c"]', defaultDirectories(multi));
    check('save dialog preselects the directory containing the last used one', preselectedDirectory(multi) === '/out', preselectedDirectory(multi));

    check('save dialog preselects "other directory" when the last used one is outside', preselectedDirectory({...multi,
        last_used_directory: '/elsewhere'}) === '', preselectedDirectory(multi));
    check('save dialog preselects the first directory when nothing was saved yet', preselectedDirectory({...multi,
        last_used_directory: ''}) === '/a');

    await pickSaveFolder(multi, '/c');
    check('picker preselects the directory chosen in the save dialog', pickerCalls[pickerCalls.length - 1] === '/c', pickerCalls);

    // a single default directory works like before
    await updateSettings({export_eml_dir: '/only'});
    await pickSaveFolder(await loadSettings());
    check('picker preselects the only default directory', pickerCalls[pickerCalls.length - 1] === '/only', pickerCalls);

    // switched off: the last used directory
    await updateSettings({export_eml_use_dir: false});
    check('no default directories when switched off', defaultDirectories(await loadSettings()).length === 0);

    // multiple messages (#38), saved into /out/multi (no "sub" subfolder there)
    picked = `${OUT_DIR}/multi`;

    const batch = await importTestMessages('Batch', ['message.eml', 'message2.eml', 'message3.eml']);
    const batchSettings = await loadSettings();
    const exists = async(names: string[]): Promise<boolean[]> => Promise.all(names.map(async(name) => browser.findnow.existPath(`${OUT_DIR}/multi/${name}`)));
    const fileName = (h: MessageHeader, name: string, suffix = ''): string => `${formatDate(h.date, true)} FN ${name}-${h.id}${suffix}.eml`;

    const pickerCallsBefore = pickerCalls.length;
    const common = await saveMessagesAsEml(batch, batchSettings, {subject: 'Projekt X',
        trash: false});
    const commonNames = batch.map((h, i) => fileName(h, `Projekt X (${i + 1})`));

    check('several messages: one directory picker for all', pickerCalls.length === pickerCallsBefore + 1, pickerCalls);
    check('several messages with a common name: all saved', common?.saved === 3 && common.failed === 0, common);
    check('common name numbered (1), (2), (3)', (await exists(commonNames)).every(Boolean), commonNames);

    const own = await saveMessagesAsEml(batch.slice(1), batchSettings, {trash: false});
    const ownNames = batch.slice(1).map((h) => fileName(h, h.subject));

    check('several messages without a name: own subjects, no counter', own?.saved === 2 && (await exists(ownNames)).every(Boolean), ownNames);

    const again = await saveMessagesAsEml(batch.slice(1), batchSettings, {trash: true});
    const againNames = batch.slice(1).map((h) => fileName(h, h.subject, ' (2)'));

    check('existing files are not overwritten: " (2)" added', again?.saved === 2 && (await exists(againNames)).every(Boolean), againNames);

    let batchTrashed = 0;

    for (let i = 0; i < 20 && batchTrashed < 2; i++) {
        const {messages: all} = await browser.messages.query({headerMessageId: batch[1].headerMessageId});
        const {messages: all3} = await browser.messages.query({headerMessageId: batch[2].headerMessageId});

        batchTrashed = [...all, ...all3].filter((m) => folderUse(m).includes('trash')).length;

        if (batchTrashed < 2) {
            await sleep(250);
        }
    }

    check('several messages moved to the trash', batchTrashed === 2, batchTrashed);

    // FindNow web interface (#4): launcher target, API URLs, origin checks
    const web = await loadSettings();
    const optionsUrl = 'moz-extension://x/chrome/content/ui/options.html';

    check('launcher opens the settings without a URL', launcherTarget(web, optionsUrl) === `${optionsUrl}?unconfigured=1`);
    check('launcher opens the settings for an http URL', launcherTarget({...web,
        findnow_url: 'http://findnow.example.com/'}, optionsUrl) === `${optionsUrl}?unconfigured=1`);
    check('launcher opens the settings for a malformed URL', launcherTarget({...web,
        findnow_url: 'findnow'}, optionsUrl) === `${optionsUrl}?unconfigured=1`);
    check('launcher opens an https URL', launcherTarget({...web,
        findnow_url: 'https://findnow.example.com/fn/'}, optionsUrl) === 'https://findnow.example.com/fn/');

    const apiUrls = ['https://h.example/fn', 'https://h.example/fn/', 'https://h.example/fn/index.html?x=1#y'].map((u) => apiUrl(u, 'backend/main/Init'));

    check('API URL relative to the instance directory', apiUrls.every((u) => u === 'https://h.example/fn/backend/main/Init'), apiUrls);
    check('host pattern of the origin', hostPattern('https://h.example:8443/fn/') === 'https://h.example:8443/*', hostPattern('https://h.example:8443/fn/'));
    check('tab on the FindNow origin', isOnFindnow('https://h.example/fn/#/search', 'https://h.example/fn/'));
    check('tab on another origin', !isOnFindnow('https://h.example.evil/fn/', 'https://h.example/fn/') && !isOnFindnow('https://h.example/', 'http://h.example/'));

    // another web application on the same host (issue #45: projektXD next to FindNow)
    const fnTabs = ['https://h.example/fn', 'https://h.example/fn/', 'https://h.example/fn?x=1', 'https://h.example/fn#/a', 'https://h.example/fn/index.html'];
    const foreignTabs = ['https://h.example/projektxd/', 'https://h.example/', 'https://h.example/fnx/', 'https://h.example/fn2'];

    check('tabs inside the instance directory', fnTabs.every((u) => isOnFindnow(u, 'https://h.example/fn')), fnTabs);
    check('tabs of other applications on the same host', foreignTabs.every((u) => !isOnFindnow(u, 'https://h.example/fn/index.html')), foreignTabs);
    check('instance on the host root covers the host', isOnFindnow('https://h.example/x/', 'https://h.example/'));
    check('content-script patterns of the instance directory', JSON.stringify(instancePatterns('https://h.example:8443/fn/index.html?x=1')) === JSON.stringify(['https://h.example:8443/fn/*', 'https://h.example:8443/fn']), instancePatterns('https://h.example:8443/fn/index.html?x=1'));
    check('content-script pattern of a root instance', JSON.stringify(instancePatterns('https://h.example')) === JSON.stringify(['https://h.example/*']), instancePatterns('https://h.example'));
    const deepTabs = ['https://h.example/apps/fn', 'https://h.example/apps/fn/', 'https://h.example/apps/fn/#/search'];
    const deepForeign = ['https://h.example/apps/', 'https://h.example/apps/projektxd/', 'https://h.example/fn/'];

    check('nested instance directory (host/path/path)', ['https://h.example/apps/fn', 'https://h.example/apps/fn/', 'https://h.example/apps/fn/index.html'].every((cfg) => deepTabs.every((u) => isOnFindnow(u, cfg)) && deepForeign.every((u) => !isOnFindnow(u, cfg))));
    check('content-script patterns of a nested directory', JSON.stringify(instancePatterns('https://h.example/apps/fn')) === JSON.stringify(['https://h.example/apps/fn/*', 'https://h.example/apps/fn']), instancePatterns('https://h.example/apps/fn'));
    check('instance on the host only', ['https://h.example', 'https://h.example/'].every((cfg) => isOnFindnow('https://h.example/', cfg) && isOnFindnow('https://h.example/#/search', cfg) && !isOnFindnow('https://other.example/', cfg)));
    check('no content-script patterns without https', instancePatterns('http://h.example/fn/').length === 0);

    // the spaces API accepts the fixed launcher page
    const spaces = (browser as any).spaces;
    const launcherUrl = (browser.runtime as any).getURL('chrome/content/ui/launcher.html');

    await spaces.create('findnow_smoke', launcherUrl, {title: 'FindNow',
        defaultIcons: 'chrome/content/images/findnow-action.svg'});

    const [space] = await spaces.query({name: 'findnow_smoke'});

    check('space created for the launcher page', space?.name === 'findnow_smoke' && space.isSelfOwned === true, space);

    // spaces.update takes the numeric space ID (a name is rejected)
    let updateError = '';

    try {
        await spaces.update(space.id, launcherUrl, {title: 'FindNow updated',
            defaultIcons: 'chrome/content/images/findnow-action.svg'});
    } catch (e) {
        updateError = String(e);
    }

    const [updated] = await spaces.query({name: 'findnow_smoke'});

    check('space updated by its ID', updateError === '' && updated?.id === space.id, updateError || updated);
};

run().catch((e) => {
    check('no exception', false, String(e));
}).finally(async() => {
    const {messages} = await browser.messages.query({});
    const report = JSON.stringify({done: true,
        checks}, null, 2);

    if (messages.length > 0) {
        await browser.findnow.saveTo(messages[0].id, {savefile: `${OUT_DIR}/report.json`,
            content: report});
    }

    console.log(`FINDNOW-SMOKE ${report}`);
});