import {MessageHeader} from 'mozilla-webext-types';
import {getAllMessages, getDisplayedMessages} from './content/inc/Mail';
import {saveMessagesAsEml} from './content/inc/SaveEml';
import {defaultDirectories, loadSettings} from './content/inc/Settings';

/*
 * Background (MV3 event page). Listeners are registered synchronously at the
 * top level, so Thunderbird can wake the suspended background for them. No
 * state is kept in memory between events.
 */

const MENU_ID = 'findnow-store';

/**
 * runtime.onInstalled / onStartup are missing in the bundled (MV2) types.
 */
type RuntimeV3 = {
    onInstalled: {addListener(listener: () => void): void;};
    onStartup: {addListener(listener: () => void): void;};
};

/**
 * Store messages: open the save dialog when the subject may be edited or a
 * default directory has to be chosen, otherwise save them directly.
 * @param {MessageHeader[]} headers
 */
const storeMessages = async(headers: MessageHeader[]): Promise<void> => {
    if (headers.length === 0) {
        return;
    }

    const settings = await loadSettings();
    const chooseDirectory = defaultDirectories(settings).length > 1;

    if (settings.allow_edit_subject || chooseDirectory) {
        // The dialog loads messages and settings itself, the background may be suspended meanwhile.
        await browser.windows.create({
            url: `/chrome/content/ui/savedialog.html?messageIds=${headers.map((header) => header.id).join(',')}`,
            type: 'popup',
            allowScriptsToClose: true,
            width: 420,
            height: settings.allow_edit_subject && chooseDirectory ? 260 : 200
        });
        return;
    }

    try {
        const result = await saveMessagesAsEml(headers, settings, {trash: settings.move_to_trash});

        if (result && result.failed > 0) {
            console.error(`FindNow: ${result.failed} of ${headers.length} emails could not be saved`);
        }
    } catch (e) {
        console.error('FindNow: saving the emails failed', e);
    }
};

/**
 * (Re)create the context menu entry in the message list. Menus of an event
 * page persist, but are rebuilt on install, update and start to be sure.
 */
const createMenu = async(): Promise<void> => {
    await browser.menus.removeAll();
    browser.menus.create({
        id: MENU_ID,
        title: browser.i18n.getMessage('menuStoreMessages'),
        contexts: ['message_list'],
        icons: {16: 'chrome/content/images/findnow-action.svg'}
    });
};

const runtimeV3 = browser.runtime as unknown as RuntimeV3;

runtimeV3.onInstalled.addListener(() => {
    createMenu().then();
});

runtimeV3.onStartup.addListener(() => {
    createMenu().then();
});

browser.menus.onClicked.addListener(async(info) => {
    if (info.menuItemId !== MENU_ID || !info.selectedMessages) {
        return;
    }

    await storeMessages(await getAllMessages(info.selectedMessages));
});

browser.messageDisplayAction.onClicked.addListener(async(tab) => {
    if (!tab.id) {
        return;
    }

    await storeMessages(await getDisplayedMessages(tab.id));
});