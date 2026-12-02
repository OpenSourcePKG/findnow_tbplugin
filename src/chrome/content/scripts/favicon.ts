import faviconSvg from '../../../../assets/chrome/content/images/findnow-favicon.svg';

/*
 * Favicon content script for the configured FindNow origin (registered by the
 * background, also injected into tabs that are already open). The web
 * interface sets an empty favicon; this gives the FindNow tab the add-on icon.
 * Thunderbird does not show moz-extension: URLs as tab icons, hence a data:
 * URI. A MutationObserver re-asserts it when the page swaps its own in.
 */

const MARK = 'data-findnow-favicon';
const HREF = `data:image/svg+xml,${encodeURIComponent(faviconSvg)}`;

const isIconLink = (node: Node|null): node is HTMLLinkElement => node instanceof HTMLLinkElement && (/(^|\s)icon(\s|$)/iu).test(node.rel);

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
 * Re-assert our favicon when the page adds or changes an icon link.
 */
const guardFavicon = (): void => {
    new MutationObserver((mutations) => {
        const foreign = mutations.some((mutation) => {
            if (mutation.type === 'attributes') {
                const link = mutation.target as HTMLLinkElement;

                return isIconLink(link) && (!link.hasAttribute(MARK) || link.getAttribute('href') !== HREF);
            }

            return Array.from(mutation.addedNodes).some((node) => isIconLink(node) && !node.hasAttribute(MARK));
        });

        if (foreign) {
            setFavicon();
        }
    }).observe(document.head, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['href', 'rel']
    });
};

/**
 * Install the favicon now (or once <head> exists); a second injection into the
 * same page only re-asserts it.
 */
const install = (): void => {
    const marker = window as unknown as {findnowFavicon?: boolean;};

    if (marker.findnowFavicon) {
        setFavicon();
        return;
    }

    marker.findnowFavicon = true;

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