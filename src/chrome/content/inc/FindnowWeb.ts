import {FindnowOptions} from './Settings';

/*
 * FindNow web interface: URL checks for the space/launcher and the sign-in
 * API (`backend/main/Init`, `backend/main/Login`). Only https is accepted, so
 * credentials and session data never travel over an unencrypted channel.
 */

/**
 * Whether the URL is a usable https URL.
 * @param {string} url
 * @returns {boolean}
 */
export const isHttpsUrl = (url: string): boolean => {
    try {
        return new URL(url).protocol === 'https:';
    } catch {
        return false;
    }
};

/**
 * The origin of a URL, or null for an empty/malformed URL.
 * @param {string} url
 * @returns {string|null}
 */
export const originOf = (url: string): string|null => {
    try {
        return new URL(url).origin;
    } catch {
        return null;
    }
};

/**
 * Host permission pattern for exactly the configured origin, e.g.
 * "https://findnow.example.com/*"; null for an empty/malformed URL.
 * @param {string} url
 * @returns {string|null}
 */
export const hostPattern = (url: string): string|null => {
    const origin = originOf(url);

    return origin ? `${origin}/*` : null;
};

/**
 * Normalize a URL for change detection: trimmed, without trailing slashes.
 * @param {string} url
 * @returns {string}
 */
export const normalizeUrl = (url: string): string => url.trim().replace(/\/+$/u, '');

/**
 * Resolve an API path against the configured URL. The URL may point at the
 * instance directory ("…/findnow", "…/findnow/") or a page in it
 * ("…/findnow/index.html").
 * @param {string} url
 * @param {string} path
 * @returns {string}
 */
export const apiUrl = (url: string, path: string): string => {
    const base = new URL(url);
    const lastSegment = base.pathname.split('/').pop() ?? '';

    if (lastSegment !== '' && !lastSegment.includes('.')) {
        base.pathname += '/';
    }

    base.search = '';
    base.hash = '';

    return new URL(path, base).href;
};

/**
 * The instance directory of an https URL ("https://host/findnow/"), or null.
 * Other web applications may run on the same host (e.g. projektXD under
 * "https://host/projektxd/"), so FindNow tabs are told apart by this
 * directory, not by the origin.
 * @param {string} url
 * @returns {string|null}
 */
export const instanceBase = (url: string): string|null => {
    if (!isHttpsUrl(url)) {
        return null;
    }

    return apiUrl(url, './');
};

/**
 * Content-script match patterns for the instance directory only, e.g.
 * ["https://host/findnow/*", "https://host/findnow"]; empty for a non-https
 * or malformed URL.
 * @param {string} url
 * @returns {string[]}
 */
export const instancePatterns = (url: string): string[] => {
    const base = instanceBase(url);

    if (!base) {
        return [];
    }

    const patterns = [`${base}*`];

    // the directory without its trailing slash ("https://host/findnow")
    if (new URL(base).pathname !== '/') {
        patterns.push(base.slice(0, -1));
    }

    return patterns;
};

/**
 * Whether a tab URL belongs to the configured FindNow instance: same origin
 * and inside the instance directory.
 * @param {string|undefined} tabUrl
 * @param {string} findnowUrl
 * @returns {boolean}
 */
export const isOnFindnow = (tabUrl: string|undefined, findnowUrl: string): boolean => {
    const base = instanceBase(findnowUrl);

    if (!base || !tabUrl) {
        return false;
    }

    const dir = base.slice(0, -1);

    // inside the directory, or the directory itself without the trailing slash
    return tabUrl.startsWith(base) || (tabUrl.startsWith(dir) && (/^([?#]|$)/u).test(tabUrl.slice(dir.length)));
};

/**
 * Where the spaces button should go: the FindNow instance when an https URL
 * is configured, otherwise the settings page (with a hint).
 * @param {FindnowOptions} settings
 * @param {string} optionsUrl
 * @returns {string}
 */
export const launcherTarget = (settings: FindnowOptions, optionsUrl: string): string => {
    if (isHttpsUrl(settings.findnow_url)) {
        return settings.findnow_url;
    }

    return `${optionsUrl}?unconfigured=1`;
};

const JSON_HEADERS = {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
};

/**
 * POST JSON to an API path of the instance (with the session cookies).
 * @param {string} url
 * @param {string} path
 * @param {object} body
 * @returns {unknown} the parsed JSON response, null on any error
 */
const postJson = async(url: string, path: string, body: object): Promise<unknown> => {
    if (!isHttpsUrl(url)) {
        console.error(`FindNow: refusing a non-https URL: ${url}`);
        return null;
    }

    const endpoint = apiUrl(url, path);

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            credentials: 'include',
            headers: JSON_HEADERS,
            body: JSON.stringify(body)
        });

        if (!response.ok) {
            console.error(`FindNow: HTTP ${response.status} ${response.statusText} for ${endpoint}`);
            return null;
        }

        return await response.json() as unknown;
    } catch (e) {
        console.error(`FindNow: request to ${endpoint} failed`, e);
        return null;
    }
};

/**
 * Whether the browser session is signed in to the instance.
 * @param {string} url
 * @returns {boolean|null} null when the check failed
 */
export const isLoggedIn = async(url: string): Promise<boolean|null> => {
    const data = await postJson(url, 'backend/main/Init', {}) as {data?: {isLoggedIn?: unknown;};}|null;
    const loggedIn = data?.data?.isLoggedIn;

    return typeof loggedIn === 'boolean' ? loggedIn : null;
};

/**
 * Sign in to the instance; the session cookie is shared with the tabs.
 * @param {string} url
 * @param {string} username
 * @param {string} password
 * @returns {boolean} whether the sign-in succeeded
 */
export const login = async(url: string, username: string, password: string): Promise<boolean> => {
    const data = await postJson(url, 'backend/main/Login', {
        user: {
            name: username,
            password
        }
    }) as {success?: unknown;}|null;

    return data?.success === true;
};