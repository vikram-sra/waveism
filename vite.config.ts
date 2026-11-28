import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import temml from 'temml';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

/**
 * Modules already ported to the Vite SPA shell. During the Strangler migration,
 * unported legacy HTML pages remain copied into dist/modules/ so every card works.
 */
export const PORTED_MODULES = new Set<string>([
    'uncertainty',
    'quantum',
    'resonance',
    'wave_theory',
    'chaos',
    'arrow',
    'fabric',
    'blackhole',
    'wormhole',
    'spacetime',
    'expansion',
    'cosmic',
]);

function mathmlCompilePlugin(): Plugin {
    const virtualId = 'virtual:waveism-mathml';
    const resolvedVirtualId = '\0' + virtualId;
    const sourcePath = path.resolve(ROOT_DIR, 'src/ontology/equations.source.json');

    return {
        name: 'waveism-buildtime-mathml',
        resolveId(id) {
            if (id === virtualId) return resolvedVirtualId;
            return null;
        },
        load(id) {
            if (id !== resolvedVirtualId) return null;
            this.addWatchFile(sourcePath);
            const raw = JSON.parse(fs.readFileSync(sourcePath, 'utf8')) as Record<string, string>;
            const compiled: Record<string, string> = {};
            for (const [key, latex] of Object.entries(raw)) {
                compiled[key] = temml.renderToString(latex, {
                    displayMode: false,
                    throwOnError: true,
                    xml: false,
                });
            }
            return `export default ${JSON.stringify(compiled)};`;
        },
    };
}

function legacyStranglerPlugin(): Plugin {
    const dirsToCopy = ['assets', 'icons'];
    const filesToCopy = ['favicon.png'];

    return {
        name: 'waveism-legacy-strangler',
        apply: 'build',
        closeBundle() {
            const distDir = path.resolve(ROOT_DIR, 'dist');

            for (const dir of dirsToCopy) {
                const src = path.resolve(ROOT_DIR, dir);
                if (fs.existsSync(src)) {
                    fs.cpSync(src, path.join(distDir, dir), { recursive: true, force: true });
                }
            }

            for (const file of filesToCopy) {
                const src = path.resolve(ROOT_DIR, file);
                if (fs.existsSync(src)) {
                    fs.copyFileSync(src, path.join(distDir, file));
                }
            }

            const srcModules = path.resolve(ROOT_DIR, 'modules');
            const destModules = path.join(distDir, 'modules');
            fs.mkdirSync(destModules, { recursive: true });
            for (const entry of fs.readdirSync(srcModules)) {
                if (!entry.endsWith('.html')) continue;
                const slug = entry.replace(/\.html$/, '');
                if (!PORTED_MODULES.has(slug)) {
                    fs.copyFileSync(path.join(srcModules, entry), path.join(destModules, entry));
                }
            }
        },
    };
}

function devSpaRewritePlugin(): Plugin {
    return {
        name: 'waveism-dev-spa-rewrite',
        configureServer(server) {
            server.middlewares.use((req, _res, next) => {
                const rawUrl = req.url || '';
                const [pathname, query] = rawUrl.split('?');
                const match = pathname.match(/^\/modules\/([a-z0-9_]+?)(?:\.html|\/)?$/i);
                if (match && PORTED_MODULES.has(match[1].toLowerCase())) {
                    req.url = query ? `/index.html?${query}` : '/index.html';
                }
                next();
            });
        },
    };
}

export default defineConfig({
    plugins: [
        devSpaRewritePlugin(),
        mathmlCompilePlugin(),
        legacyStranglerPlugin(),
        VitePWA({
            strategies: 'injectManifest',
            srcDir: 'src',
            filename: 'sw.ts',
            registerType: 'autoUpdate',
            injectRegister: false,
            manifest: {
                id: '/',
                scope: '/',
                name: 'Waveism | Epistemic Interface',
                short_name: 'Waveism',
                description: 'Interactive 3D physics visualizations from quantum mechanics to cosmology',
                start_url: '/',
                display: 'standalone',
                orientation: 'any',
                background_color: '#03060c',
                theme_color: '#03060c',
                icons: [
                    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
                    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
                    {
                        src: 'icons/icon-512-maskable.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'maskable',
                    },
                ],
            },
            injectManifest: {
                globPatterns: ['**/*.{js,css,html,woff2,png,json}'],
                globIgnores: ['modules/**', 'components/**', '**/*-{cyrillic,greek,vietnamese}*.woff2'],
                maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
            },
        }),
    ],
    build: {
        target: 'es2022',
        sourcemap: false,
        rollupOptions: {
            output: {
                manualChunks: {
                    three: ['three'],
                },
            },
        },
    },
});
