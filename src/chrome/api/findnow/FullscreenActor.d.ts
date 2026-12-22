/*
 * Minimal declarations of the Gecko JSWindowActor globals used by the
 * fullscreen actors (not part of the WebExtension types).
 */

export type ActorMessage = {name: string;};

export type WindowUtils = {
    remoteFrameFullscreenChanged(frame: Element): void;
    remoteFrameFullscreenReverted(): void;
    handleFullscreenRequests(): boolean;
    exitFullscreen(): void;
    loadSheetUsingURIString(uri: string, type: number): void;
    removeSheetUsingURIString(uri: string, type: number): void;
};

export type PrivilegedWindow = Window & {windowUtils?: WindowUtils;};

export type ActorBrowsingContext = {
    top: {embedderElement: Element|null;};
};

export declare class JSWindowActor {

    public readonly browsingContext: ActorBrowsingContext|null;

    public sendAsyncMessage(name: string, data?: object): void;

}