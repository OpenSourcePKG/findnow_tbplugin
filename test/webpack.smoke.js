// Bundles the smoke test (src/test/smoke.ts) as the background script of a test build.
const path = require('path');

module.exports = {
    mode: 'production',
    entry: path.resolve(__dirname, '../src/test/smoke.ts'),
    output: {
        path: process.env.SMOKE_OUT || path.resolve(__dirname, '../built/smoke'),
        filename: 'smoke.js'
    },
    module: {
        rules: [{test: /\.ts$/, use: 'ts-loader', exclude: /node_modules/}]
    },
    resolve: {extensions: ['.ts', '.js']},
    optimization: {minimize: false}
};
