const path = require('path');
const mode = process.env.NODE_ENV || 'development';
const outputPath = path.resolve(__dirname, 'dist');

const tsLoaderRules = [
    {
        test: /\.tsx?$/,
        use: 'ts-loader',
        exclude: /node_modules/
    }
];

const extensions = [
    '.tsx',
    '.ts',
    '.js'
];

module.exports = [
    {
        name: 'webext',
        mode: mode,
        entry: {
            'background': `./src/chrome/background.ts`,
            'content/ui/savedialog': `./src/chrome/content/ui/savedialog.ts`,
            'content/ui/options': './src/chrome/content/ui/options.ts',
            'content/ui/launcher': './src/chrome/content/ui/launcher.ts',
            'content/scripts/favicon': './src/chrome/content/scripts/favicon.ts',
        },
        experiments: {
            syncWebAssembly: true,
            topLevelAwait: true
        },
        output: {
            path: path.join(outputPath, 'chrome'),
            library: 'findnowui',
            libraryExport: 'default'
            //filename: `${entry}.js`,
        },
        module: {
            rules: [
                ...tsLoaderRules,
                {
                    // SVG imports as raw source (favicon data: URI)
                    test: /\.svg$/,
                    type: 'asset/source'
                }
            ]
        },
        resolve: {
            extensions
        },
        optimization: {
            minimize: false
        }
    },
    {
        name: 'experiment',
        mode,
        entry: './src/chrome/api/findnow/implementation.ts',
        output: {
            filename: 'implementation.js',
            path: path.join(outputPath, 'chrome', 'api', 'findnow'),
            library: 'findnow',
            libraryExport: 'default'
        },
        module: {
            rules: [
                ...tsLoaderRules
            ]
        },
        resolve: {
            extensions
        },
        optimization:{
            minimize: false
        }
    },
    {
        // JSWindowActor modules of the experiment (ES modules)
        name: 'experiment-actors',
        mode,
        entry: {
            'FullscreenParent': './src/chrome/api/findnow/FullscreenParent.ts',
            'FullscreenChild': './src/chrome/api/findnow/FullscreenChild.ts'
        },
        experiments: {
            outputModule: true
        },
        output: {
            filename: '[name].sys.mjs',
            path: path.join(outputPath, 'chrome', 'api', 'findnow'),
            module: true,
            chunkFormat: 'module',
            library: {
                type: 'module'
            }
        },
        module: {
            rules: [
                ...tsLoaderRules
            ]
        },
        resolve: {
            extensions
        },
        optimization: {
            minimize: false
        }
    }
];
