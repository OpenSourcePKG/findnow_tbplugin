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
import {getDisplayedMessage, getFullSubject} from '../chrome/content/inc/Mail';
import {pickSaveFolder, preselectedDirectory, saveMessageAsEml} from '../chrome/content/inc/SaveEml';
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
 * Import the test message (message.eml, packaged with the test add-on) into a
 * new folder in Local Folders. Needs the test-only permissions accountsRead,
 * accountsFolders and messagesImport.
 * @returns {MessageHeader}
 */
const importTestMessage = async(): Promise<MessageHeader> => {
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

    const folder = await api.folders.create(accounts[0].rootFolder.id, 'Smoke');
    const blob = await (await fetch('/message.eml')).blob();

    return api.messages.import(new File([blob], 'message.eml'), folder.id);
};

const run = async(): Promise<void> => {
    // the native folder picker is replaced: it always "picks" OUT_DIR
    const pickerCalls: string[] = [];

    browser.findnow.showDirectoryPicker = async(defaultPath: string): Promise<string> => {
        pickerCalls.push(defaultPath);
        return OUT_DIR;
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
    const message = await importTestMessage();

    check('test message imported', Boolean(message?.id), message?.subject);

    // displayed message (MV3 getDisplayedMessages)
    const tab = await (browser.messageDisplay as any).open({messageId: message.id,
        location: 'tab'});
    const displayed = await getDisplayedMessage(tab.id);

    check('getDisplayedMessage returns the opened message', displayed?.id === message.id, displayed?.id);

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