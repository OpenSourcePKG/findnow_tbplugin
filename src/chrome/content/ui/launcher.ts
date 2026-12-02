import {launcherTarget} from '../inc/FindnowWeb';
import {loadSettings} from '../inc/Settings';

/*
 * Spaces button launcher. The FindNow space always points at this fixed page;
 * where a click goes (the instance, or the settings page while no https URL is
 * configured) is decided here, at click time. Changing the space URL instead
 * would navigate the space's open tab, e.g. away from the settings page that
 * is still being filled in.
 */
const route = async(): Promise<void> => {
    const optionsUrl = (browser.runtime as unknown as {getURL(path: string): string;}).getURL('chrome/content/ui/options.html');
    let target = `${optionsUrl}?unconfigured=1`;

    try {
        target = launcherTarget(await loadSettings(), optionsUrl);
    } catch (e) {
        console.error('FindNow: reading the settings failed', e);
    }

    // replace(): the launcher does not become a "back" entry of the tab
    window.location.replace(target);
};

route().then();