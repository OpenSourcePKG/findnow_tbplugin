import {ActorMessage, JSWindowActor, PrivilegedWindow} from './FullscreenActor';

declare const JSWindowActorParent: typeof JSWindowActor;

const ENTERED = 'MozDOMFullscreen:Entered';
const EXITED = 'MozDOMFullscreen:Exited';

/**
 * nsIDOMWindowUtils.AUTHOR_SHEET
 */
const AUTHOR_SHEET = 2;

/**
 * Thunderbird has no fullscreen styling of its own (Firefox hides its toolbars
 * for DOM fullscreen), so the tab bar, spaces toolbar, address bar etc. would
 * stay visible: collapse everything that neither is, contains nor is inside
 * the fullscreen <browser>, and drop the spacing of its ancestors (e.g. the
 * margin of #messengerBody next to the fixed spaces toolbar). Only loaded
 * while the FindNow tab is fullscreen.
 */
const HIDE_CHROME_SHEET = `data:text/css,${encodeURIComponent([
    ':root :not(:fullscreen, :has(:fullscreen), :fullscreen *) { visibility: collapse !important; }',
    ':has(:fullscreen) { margin: 0 !important; padding: 0 !important; border: 0 !important; }'
].join('\n'))}`;

/**
 * Chrome side of the fullscreen support for the FindNow tab (#51), see
 * FindnowFullscreenChild. Makes the tab's <browser> the fullscreen element of
 * the Thunderbird window (which puts the window into fullscreen) and reports
 * back when the window entered or left fullscreen.
 */
export class FindnowFullscreenParent extends JSWindowActorParent {

    /**
     * Window and browser of a pending or active fullscreen request.
     */
    private fullscreen: {window: PrivilegedWindow; browser: Element;}|null = null;

    /**
     * Whether HIDE_CHROME_SHEET is loaded.
     */
    private chromeHidden = false;

    /**
     * Messages of FindnowFullscreenChild.
     * @param {ActorMessage} message
     */
    public receiveMessage(message: ActorMessage): void {
        const browser = this.browsingContext?.top.embedderElement;
        const window = browser?.ownerDocument.defaultView as PrivilegedWindow|null|undefined;

        if (!browser || !window?.windowUtils) {
            return;
        }

        switch (message.name) {
            case 'Request':
                this.listen(window, browser);
                window.windowUtils.remoteFrameFullscreenChanged(browser);
                break;

            case 'Exit':
                if (window.document.fullscreenElement === browser) {
                    window.windowUtils.remoteFrameFullscreenReverted();
                }
                break;
        }
    }

    /**
     * Fullscreen changes of the Thunderbird window.
     * @param {Event} event
     */
    public handleEvent(event: Event): void {
        if (!this.fullscreen) {
            return;
        }

        if (event.type === ENTERED) {
            if (event.target === this.fullscreen.browser) {
                this.hideChrome(true);
                this.sendAsyncMessage('Entered');
            }
            return;
        }

        this.unlisten();

        try {
            this.sendAsyncMessage('CleanUp');
        } catch {
            // the page is gone already
        }
    }

    /**
     * The tab was closed or navigated away: do not leave the window stuck in
     * fullscreen.
     */
    public didDestroy(): void {
        const fullscreen = this.fullscreen;

        this.unlisten();

        if (fullscreen && fullscreen.window.document.fullscreenElement === fullscreen.browser) {
            fullscreen.window.windowUtils?.remoteFrameFullscreenReverted();
        }
    }

    private listen(window: PrivilegedWindow, browser: Element): void {
        this.unlisten();
        this.fullscreen = {window,
            browser};
        window.addEventListener(ENTERED, this, true);
        window.addEventListener(EXITED, this, true);
    }

    /**
     * Load or remove HIDE_CHROME_SHEET in the Thunderbird window.
     * @param {boolean} hide
     */
    private hideChrome(hide: boolean): void {
        const windowUtils = this.fullscreen?.window.windowUtils;

        if (!windowUtils || hide === this.chromeHidden) {
            return;
        }

        if (hide) {
            windowUtils.loadSheetUsingURIString(HIDE_CHROME_SHEET, AUTHOR_SHEET);
        } else {
            windowUtils.removeSheetUsingURIString(HIDE_CHROME_SHEET, AUTHOR_SHEET);
        }

        this.chromeHidden = hide;
    }

    private unlisten(): void {
        this.hideChrome(false);

        if (this.fullscreen) {
            this.fullscreen.window.removeEventListener(ENTERED, this, true);
            this.fullscreen.window.removeEventListener(EXITED, this, true);
            this.fullscreen = null;
        }
    }

}