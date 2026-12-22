import {hostPattern, instancePatterns, isOnFindnow} from './FindnowWeb';
import {FindnowOptions, loadSettings} from './Settings';

/*
 * FindNow tabs, the favicon content script and fullscreen support. Used by the background (install,
 * start, host access granted) and by the settings page (URL changed).
 */

const FAVICON_SCRIPT_ID = 'findnow-favicon';

const FAVICON_SCRIPT = 'chrome/content/scripts/favicon.js';

export type TabInfo = {id?: number; url?: string; status?: string;};

/*
 * MV3 APIs missing in the bundled (MV2) types.
 */
const browserV3 = browser as unknown as {
    scripting: {
        executeScript(injection: {target: {tabId: number;}; files: string[];}): Promise<unknown>;
        registerContentScripts(scripts: {id: string; js: string[]; matches: string[]; runAt: string; persistAcrossSessions: boolean;}[]): Promise<void>;
        unregisterContentScripts(filter: {ids: string[];}): Promise<void>;
    };
    tabs: {query(query: object): Promise<TabInfo[]>;};
    permissions: {contains(permissions: {origins: string[];}): Promise<boolean>;};
};

/**
 * Whether the add-on may access the configured FindNow origin (granted on the
 * settings page).
 * @param {FindnowOptions} settings
 * @returns {boolean}
 */
export const hasHostAccess = async(settings: FindnowOptions): Promise<boolean> => {
    const pattern = hostPattern(settings.findnow_url);

    return pattern !== null && browserV3.permissions.contains({origins: [pattern]});
};

/**
 * Open tabs showing the FindNow instance (its directory, not just its
 * origin). Filtered here: querying by URL would need the "tabs" permission,
 * the host permission already reveals the URL of these tabs.
 * @param {FindnowOptions} settings
 * @returns {TabInfo[]}
 */
export const findnowTabs = async(settings: FindnowOptions): Promise<TabInfo[]> => {
    const tabs = await browserV3.tabs.query({});

    return tabs.filter((tab) => isOnFindnow(tab.url, settings.findnow_url));
};

/**
 * (Re-)register the favicon content script for the configured instance
 * directory (not the whole origin: other web applications such as projektXD
 * may run on the same host) and put the icon on FindNow tabs that are already
 * open.
 */
export const refreshFavicon = async(): Promise<void> => {
    try {
        await browserV3.scripting.unregisterContentScripts({ids: [FAVICON_SCRIPT_ID]});
    } catch {
        // not registered yet
    }

    const settings = await loadSettings();
    const matches = instancePatterns(settings.findnow_url);

    if (matches.length === 0 || !await hasHostAccess(settings)) {
        return;
    }

    try {
        await browserV3.scripting.registerContentScripts([{
            id: FAVICON_SCRIPT_ID,
            js: [FAVICON_SCRIPT],
            matches,
            runAt: 'document_start',
            persistAcrossSessions: false
        }]);

        const tabs = await findnowTabs(settings);

        await Promise.all(tabs.map(async(tab) => {
            if (tab.id !== undefined) {
                await browserV3.scripting.executeScript({target: {tabId: tab.id},
                    files: [FAVICON_SCRIPT]});
            }
        }));
    } catch (e) {
        console.error('FindNow: favicon script failed', e);
    }
};

/**
 * Let the FindNow pages use the browser's fullscreen API (#51): Thunderbird
 * itself ignores fullscreen requests of web content. Limited to the instance
 * directory, like the favicon script; needs no host access.
 */
export const refreshFullscreen = async(): Promise<void> => {
    const settings = await loadSettings();

    try {
        await browser.findnow.setFullscreenPages(instancePatterns(settings.findnow_url));
    } catch (e) {
        console.error('FindNow: fullscreen support failed', e);
    }
};