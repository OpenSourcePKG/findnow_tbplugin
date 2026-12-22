import {ActorMessage, JSWindowActor, PrivilegedWindow} from './FullscreenActor';

declare const JSWindowActorChild: typeof JSWindowActor;

/**
 * Content side of the fullscreen support for the FindNow tab (#51).
 *
 * Thunderbird ships no handler for the Element.requestFullscreen() of web
 * content (Firefox has its DOMFullscreen actors), so a request of the FindNow
 * page stays pending forever. This actor forwards the request to
 * FindnowFullscreenParent, which puts the tab's browser element and the
 * window into fullscreen, and then completes the request in the page.
 * Registered for the FindNow instance only (see implementation.ts).
 */
export class FindnowFullscreenChild extends JSWindowActorChild {

    public contentWindow!: PrivilegedWindow|null;

    public document!: Document|null;

    /**
     * Chrome-only events Gecko dispatches for the fullscreen API.
     * @param {Event} event
     */
    public handleEvent(event: Event): void {
        switch (event.type) {
            case 'MozDOMFullscreen:Request':
                this.sendAsyncMessage('Request');
                break;

            // exitFullscreen() of the page
            case 'MozDOMFullscreen:Exit':
                this.sendAsyncMessage('Exit');
                break;

            // the page left fullscreen in any other way: the window must follow
            case 'MozDOMFullscreen:Exited':
                if (!this.document?.fullscreenElement) {
                    this.sendAsyncMessage('Exit');
                }
                break;
        }
    }

    /**
     * Messages of FindnowFullscreenParent.
     * @param {ActorMessage} message
     */
    public receiveMessage(message: ActorMessage): void {
        const windowUtils = this.contentWindow?.windowUtils;

        switch (message.name) {
            // the browser element is fullscreen now, complete the page's request
            case 'Entered':
                if (!windowUtils?.handleFullscreenRequests() && !this.document?.fullscreenElement) {
                    // nothing pending (any more): let the window leave fullscreen again
                    this.sendAsyncMessage('Exit');
                }
                break;

            // the window left fullscreen (Escape, window manager)
            case 'CleanUp':
                if (this.document?.fullscreenElement) {
                    windowUtils?.exitFullscreen();
                }
                break;
        }
    }

}