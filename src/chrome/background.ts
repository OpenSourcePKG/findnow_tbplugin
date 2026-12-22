import {MessageHeader} from 'mozilla-webext-types';
import {isLoggedIn, isOnFindnow, login} from './content/inc/FindnowWeb';
import {getAllMessages, getDisplayedMessages} from './content/inc/Mail';
import {saveMessagesAsEml} from './content/inc/SaveEml';
import {defaultDirectories, loadSettings} from './content/inc/Settings';
import {TabInfo, findnowTabs, hasHostAccess, refreshFavicon, refreshFullscreen} from './content/inc/WebTabs';

/*
 * Background (MV3 event page). Listeners are registered synchronously at the
 * top level, so Thunderbird can wake the suspended background for them. No
 * state is kept in memory between events.
 */

const MENU_ID = 'findnow-store';

/**
 * Stable name of the FindNow entry in the spaces toolbar.
 */
const SPACE_NAME = 'findnow';

/*
 * MV3 / Thunderbird APIs missing in the bundled (MV2) types.
 */
type RuntimeV3 = {
    onInstalled: {addListener(listener: () => void): void;};
    onStartup: {addListener(listener: () => void): void;};
    getURL(path: string): string;
};

type ButtonProperties = {title: string; defaultIcons: string;};

type SpacesApi = {
    query(query: {name: string;}): Promise<{id: number;}[]>;
    create(name: string, url: string, buttonProperties: ButtonProperties): Promise<unknown>;
    // takes the numeric space ID, not the name
    update(spaceId: number, url: string, buttonProperties: ButtonProperties): Promise<unknown>;
};

type TabsV3 = {
    get(tabId: number): Promise<TabInfo>;
    query(query: object): Promise<TabInfo[]>;
    reload(tabId: number): Promise<void>;
    onUpdated: {addListener(listener: (tabId: number, changeInfo: {status?: string;}, tab: TabInfo) => void): void;};
    onActivated: {addListener(listener: (info: {tabId: number;}) => void): void;};
};

const browserV3 = browser as unknown as {
    runtime: RuntimeV3;
    spaces: SpacesApi;
    tabs: TabsV3;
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

/**
 * Create or update the FindNow entry in the spaces toolbar. It always points
 * at the fixed launcher page, which decides at click time where to go (see
 * launcher.ts): updating the space URL would navigate the space's open tab.
 * The URL is only (re-)applied on install, update and start.
 */
const ensureSpace = async(): Promise<void> => {
    const launcherUrl = browserV3.runtime.getURL('chrome/content/ui/launcher.html');
    const buttonProperties = {
        title: browser.i18n.getMessage('extensionName'),
        defaultIcons: 'chrome/content/images/findnow-action.svg'
    };

    try {
        const [existing] = await browserV3.spaces.query({name: SPACE_NAME});

        if (existing) {
            await browserV3.spaces.update(existing.id, launcherUrl, buttonProperties);
        } else {
            await browserV3.spaces.create(SPACE_NAME, launcherUrl, buttonProperties);
        }
    } catch (e) {
        console.error('FindNow: creating the space failed', e);
    }
};

/**
 * Auto-login for a FindNow tab: when the session is signed out, sign in with
 * the stored credentials and reload the tab. Runs when a FindNow page has
 * loaded and when a FindNow tab is activated (expired session).
 * @param {TabInfo} tab
 */
const autoLogin = async(tab: TabInfo): Promise<void> => {
    if (tab.id === undefined || tab.status !== 'complete') {
        return;
    }

    const settings = await loadSettings();

    if (!settings.autologin || !settings.username || !isOnFindnow(tab.url, settings.findnow_url)) {
        return;
    }

    // true: signed in, null: check failed — nothing to do
    if (await isLoggedIn(settings.findnow_url) !== false) {
        return;
    }

    const success = await login(settings.findnow_url, settings.username, settings.password);

    // reload only with a working session, otherwise the reload would sign in again and again
    if (!success || await isLoggedIn(settings.findnow_url) !== true) {
        console.error('FindNow: automatic sign-in failed');
        return;
    }

    try {
        await browserV3.tabs.reload(tab.id);
    } catch (e) {
        console.error('FindNow: reload after sign-in failed', e);
    }
};

/**
 * On start: sign in for FindNow tabs restored by the session (they are
 * already loaded, so no tabs.onUpdated fires for them).
 */
const autoLoginOpenTabs = async(): Promise<void> => {
    const settings = await loadSettings();

    if (!settings.autologin || !await hasHostAccess(settings)) {
        return;
    }

    await Promise.all((await findnowTabs(settings)).map(autoLogin));
};

const runtimeV3 = browserV3.runtime;

runtimeV3.onInstalled.addListener(() => {
    createMenu().then();
    ensureSpace().then();
    refreshFavicon().then();
    refreshFullscreen().then();
});

runtimeV3.onStartup.addListener(() => {
    createMenu().then();
    ensureSpace().then();
    refreshFavicon().then();
    refreshFullscreen().then();
    autoLoginOpenTabs().then();
});

/*
 * No storage.onChanged listener here: the settings page refreshes the favicon
 * script itself when the URL changes (see options.ts). A storage listener in
 * the event page is torn down after the page was suspended and makes Gecko
 * log "sendRemoveListener on closed conduit" (#45).
 */

(browser.permissions as unknown as {onAdded: {addListener(listener: () => void): void;};}).onAdded.addListener(() => {
    refreshFavicon().then();
});

browserV3.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete') {
        autoLogin(tab).then();
    }
});

browserV3.tabs.onActivated.addListener(({tabId}) => {
    browserV3.tabs.get(tabId).then(autoLogin).catch(() => {
        // tab closed in the meantime
    });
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