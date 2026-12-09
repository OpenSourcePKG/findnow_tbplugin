import faviconSvg from '../../../../assets/chrome/content/images/findnow-favicon.svg';

/*
 * Favicon content script for the configured FindNow origin (registered by the
 * background, also injected into tabs that are already open). The web
 * interface sets an empty favicon; this gives the FindNow tab the add-on icon.
 * Thunderbird does not show moz-extension: URLs as tab icons, hence a data:
 * URI. A MutationObserver re-asserts it when the page swaps its own in.
 *
 * Two guards keep this from turning into an endless loop: a second favicon
 * script in the same page (e.g. the projektXD add-on, whose instance shares
 * the host) would otherwise replace our icon while we replace its icon,
 * freezing the tab at 100 % CPU (projektXD issue 10).
 *  - Another add-on's favicon (a link marked `data-<name>-favicon`) is never
 *    fought: the guard stops and leaves that icon alone.
 *  - Re-asserting is rate-limited; beyond the limit the guard gives up.
 */

const MARK = 'data-findnow-favicon';
const HREF = `data:image/svg+xml,${encodeURIComponent(faviconSvg)}`;

/** Marker attribute of another add-on's favicon link, e.g. data-projektxd-favicon. */
const FOREIGN_MARK = /^data-[a-z0-9-]+-favicon$/u;

/** At most this many re-asserts within REASSERT_WINDOW_MS. */
const MAX_REASSERTS = 5;
const REASSERT_WINDOW_MS = 1000;

/** Per-page state on the window, shared with a re-injection of this script. */
const state = window as unknown as {findnowFavicon?: boolean; findnowFaviconYielded?: boolean;};

const isIconLink = (node: Node|null): node is HTMLLinkElement => node instanceof HTMLLinkElement && (/(^|\s)icon(\s|$)/iu).test(node.rel);

/**
 * Whether the link is another add-on's favicon (marked, but not by us).
 * @param {HTMLLinkElement} link
 * @returns {boolean}
 */
const isForeignAddonIcon = (link: HTMLLinkElement): boolean => !link.hasAttribute(MARK) &&
    Array.from(link.attributes).some((attr) => FOREIGN_MARK.test(attr.name));

/**
 * Remove the page's favicon links and install ours.
 */
const setFavicon = (): void => {
    const {head} = document;

    if (!head) {
        return;
    }

    head.querySelectorAll('link[rel~="icon"]').forEach((el) => el.remove());

    const link = document.createElement('link');

    link.rel = 'icon';
    link.type = 'image/svg+xml';
    link.href = HREF;
    link.setAttribute(MARK, '1');
    head.append(link);
};

/**
 * Icon links in the mutations that are not ours (added, or changed away from
 * our icon).
 * @param {MutationRecord[]} mutations
 * @returns {HTMLLinkElement[]}
 */
const foreignIconLinks = (mutations: MutationRecord[]): HTMLLinkElement[] => mutations.flatMap((mutation) => {
    if (mutation.type === 'attributes') {
        const link = mutation.target as HTMLLinkElement;

        return isIconLink(link) && (!link.hasAttribute(MARK) || link.getAttribute('href') !== HREF) ? [link] : [];
    }

    return Array.from(mutation.addedNodes).filter((node): node is HTMLLinkElement => isIconLink(node) && !node.hasAttribute(MARK));
});

/**
 * Re-assert our favicon when the page adds or changes an icon link, within the
 * limits described at the top of this file.
 */
const guardFavicon = (): void => {
    const reasserts: number[] = [];

    const observer = new MutationObserver((mutations) => {
        const foreign = foreignIconLinks(mutations);

        if (foreign.length === 0) {
            return;
        }

        if (foreign.some(isForeignAddonIcon)) {
            observer.disconnect();
            state.findnowFaviconYielded = true;
            console.warn('FindNow: another add-on sets the favicon of this page, leaving it alone');
            return;
        }

        const now = Date.now();

        while (reasserts.length > 0 && now - reasserts[0] > REASSERT_WINDOW_MS) {
            reasserts.shift();
        }

        if (reasserts.length >= MAX_REASSERTS) {
            observer.disconnect();
            state.findnowFaviconYielded = true;
            console.warn('FindNow: the favicon keeps being replaced, giving up');
            return;
        }

        reasserts.push(now);
        setFavicon();
    });

    observer.observe(document.head, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['href', 'rel']
    });
};

/**
 * Install the favicon now (or once <head> exists); a second injection into the
 * same page only re-asserts it, and not after the guard gave up.
 */
const install = (): void => {
    if (state.findnowFavicon) {
        if (!state.findnowFaviconYielded) {
            setFavicon();
        }

        return;
    }

    state.findnowFavicon = true;

    if (document.head) {
        setFavicon();
        guardFavicon();
        return;
    }

    const waitForHead = new MutationObserver(() => {
        if (document.head) {
            waitForHead.disconnect();
            setFavicon();
            guardFavicon();
        }
    });

    waitForHead.observe(document.documentElement, {childList: true,
        subtree: true});
};

install();