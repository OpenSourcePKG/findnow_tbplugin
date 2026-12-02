/**
 * SVG imports resolve to their raw source string (webpack `asset/source`).
 */
declare module '*.svg' {
    const content: string;
    export default content;
}