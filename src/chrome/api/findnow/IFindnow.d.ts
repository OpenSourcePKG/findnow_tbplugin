/**
 * Options for findnow.saveTo.
 */
export type SaveToOptions = {

    /**
     * Absolute path of the .eml file to write.
     */
    savefile: string;

    /**
     * Raw message source (binary string).
     */
    content: string;
};

/**
 * The FindNow Experiment API (see assets/chrome/api/findnow/schema.json).
 */
export declare interface IFindnow {

    /**
     * Let the user pick a directory.
     * @param {string} defaultPath - Preselected directory, ignored when empty.
     * @param {string} dlgTitle - Dialog title.
     * @param {string} btnTitle - OK button label, default label when empty.
     * @returns {string|null} The picked path, null when cancelled.
     */
    showDirectoryPicker(defaultPath: string, dlgTitle: string, btnTitle: string): Promise<string|null>;

    /**
     * Does a file or directory exist?
     * @param {string} path
     * @returns {boolean}
     */
    existPath(path: string): Promise<boolean>;

    /**
     * Let web content on these pages use the fullscreen API (Thunderbird has
     * no handler of its own for it). Replaces the previous list.
     * @param {string[]} matches - Match patterns, empty to turn it off.
     */
    setFullscreenPages(matches: string[]): Promise<void>;

    /**
     * Write the raw source of a message to a file.
     * @param {number} messageId - Only messages known to Thunderbird can be saved.
     * @param {SaveToOptions} options
     * @returns {boolean} true when the file was written.
     */
    saveTo(messageId: number, options: SaveToOptions): Promise<boolean>;
}