#!/usr/bin/env node
/**
 * Unified CLI runner for Waveism (dev server + verification suite + module index).
 * Zero external dependencies — Node.js built-ins only.
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(ROOT, 'dist');
const MODULES_DIR = path.join(ROOT, 'modules');
const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = Number(process.env.PORT) || 8000;
const MAX_PORT_TRIES = 10;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.wasm': 'application/wasm',
    '.txt': 'text/plain; charset=utf-8',
    '.xml': 'application/xml; charset=utf-8',
};

function printUsage() {
    console.log(`Waveism Unified Runner

Usage:
  ./run.mjs [command] [options]

Commands:
  dev             Start Vite dev server with TypeScript/HMR (runs verify first unless --no-verify)
  serve           Start local static HTTP server for built dist/
  verify          Run JS/CSS/HTML/PWA/physics checks (aliases: check, test)
  list            List index and all visualization module routes
  help            Show this help message (flags: -h, --help)

Options:
  -p, --port <n>  Port to listen on (default: ${DEFAULT_PORT}; auto-increments if busy unless explicit)
      --host <a>  Host address to bind (default: ${DEFAULT_HOST})
      --open      Open local URL in default browser (dev/serve)
      --no-verify Skip verification before serving in dev mode
  -q, --quiet     Suppress per-request HTTP access logs`);
}

function parseArgs(argv) {
    const opts = {
        command: null,
        host: DEFAULT_HOST,
        port: DEFAULT_PORT,
        portExplicit: false,
        open: false,
        noVerify: false,
        quiet: false,
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '-h' || arg === '--help') {
            opts.command = 'help';
            return opts;
        }
        if (arg === '--open') {
            opts.open = true;
        } else if (arg === '--no-verify') {
            opts.noVerify = true;
        } else if (arg === '--quiet' || arg === '-q') {
            opts.quiet = true;
        } else if (arg === '--port' || arg === '-p') {
            const next = argv[++i];
            if (!next) throw new Error(`Missing value for ${arg}`);
            const p = Number(next);
            if (!Number.isInteger(p) || p < 1 || p > 65535) throw new Error(`Invalid port: ${next}`);
            opts.port = p;
            opts.portExplicit = true;
        } else if (arg.startsWith('--port=')) {
            const raw = arg.slice(7);
            const p = Number(raw);
            if (!Number.isInteger(p) || p < 1 || p > 65535) throw new Error(`Invalid port: ${raw}`);
            opts.port = p;
            opts.portExplicit = true;
        } else if (arg === '--host') {
            const next = argv[++i];
            if (!next) throw new Error('Missing value for --host');
            opts.host = next;
        } else if (arg.startsWith('--host=')) {
            const h = arg.slice(7);
            if (!h) throw new Error('Empty value for --host');
            opts.host = h;
        } else if (arg.startsWith('-')) {
            throw new Error(`Unknown option: ${arg}`);
        } else if (!opts.command) {
            opts.command = arg;
        } else {
            throw new Error(`Unexpected argument: ${arg}`);
        }
    }

    if (!opts.command) opts.command = 'dev';
    if (opts.command === 'check' || opts.command === 'test') opts.command = 'verify';
    if (!['dev', 'serve', 'verify', 'list', 'help'].includes(opts.command)) {
        throw new Error(`Unknown command: ${opts.command}`);
    }
    return opts;
}

function getHtmlFiles() {
    const modules = fs.readdirSync(MODULES_DIR)
        .filter((f) => f.endsWith('.html'))
        .sort()
        .map((f) => path.posix.join('modules', f));
    return ['index.html', ...modules];
}

function listModules() {
    for (const rel of getHtmlFiles()) {
        const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        const m = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
        const title = m ? m[1].replace(/\s+/g, ' ').trim() : '(untitled)';
        const route = rel === 'index.html' ? '/' : `/${rel}`;
        console.log(`${route.padEnd(28)} ${title}`);
    }
}

function checkBraces(text, label) {
    let depth = 0;
    let inStr = null;
    let inComment = false;

    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        const n = text[i + 1];
        if (inComment) {
            if (c === '*' && n === '/') {
                inComment = false;
                i++;
            }
            continue;
        }
        if (inStr) {
            if (c === '\\') {
                i++;
                continue;
            }
            if (c === inStr) inStr = null;
            continue;
        }
        if (c === '/' && n === '*') {
            inComment = true;
            i++;
            continue;
        }
        if (c === '"') {
            inStr = c;
            continue;
        }
        if (c === '{') {
            depth++;
        } else if (c === '}') {
            depth--;
            assert(depth >= 0, `Negative brace depth in ${label} near offset ${i}`);
        }
    }
    assert.equal(depth, 0, `Unbalanced braces (${depth}) in ${label}`);
}

function runCheck(name, fn) {
    try {
        const summary = fn();
        console.log(`PASS  ${name}${summary ? ` — ${summary}` : ''}`);
        return true;
    } catch (err) {
        console.error(`FAIL  ${name} — ${err.message}`);
        return false;
    }
}

function verify() {
    const htmlFiles = getHtmlFiles();
    const threeModules = htmlFiles.filter((f) => f !== 'index.html' && f !== 'modules/wave_theory.html');
    const jsFiles = [
        'sw.js',
        'components/shared.js',
        'components/hamiltonian_physics.js',
        'components/physics_ontology.js',
    ];

    const results = [
        runCheck('JS syntax', () => {
            for (const rel of jsFiles) {
                const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
                new vm.Script(code, { filename: rel });
            }
            let inlineCount = 0;
            for (const rel of htmlFiles) {
                const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
                for (const m of html.matchAll(/<script\b(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi)) {
                    const attrs = m[1] || '';
                    if (/type\s*=\s*["']application\/ld\+json["']/i.test(attrs)) {
                        JSON.parse(m[2]);
                        continue;
                    }
                    inlineCount++;
                    new vm.Script(m[2], { filename: `${rel}#script${inlineCount}` });
                }
            }
            return `${jsFiles.length} JS files, ${inlineCount} inline <script> blocks`;
        }),

        runCheck('CSS braces & @import', () => {
            const sharedCss = fs.readFileSync(path.join(ROOT, 'components/shared.css'), 'utf8');
            assert(!/@import\b/.test(sharedCss), 'components/shared.css contains @import');
            checkBraces(sharedCss, 'components/shared.css');

            let styleCount = 0;
            for (const rel of htmlFiles) {
                const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
                for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
                    styleCount++;
                    checkBraces(m[1], `${rel} <style>#${styleCount}`);
                }
            }
            return `components/shared.css + ${styleCount} <style> blocks`;
        }),

        runCheck('HTML & regression guards', () => {
            for (const rel of htmlFiles) {
                const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
                assert(!/no-store/i.test(html), `${rel} contains Cache-Control: no-store`);
                assert(!/user-scalable=no/i.test(html), `${rel} contains user-scalable=no`);
                assert(!/shared\.(css|js)\?v=5/.test(html), `${rel} still references ?v=5`);
                assert(html.includes('viewport-fit=cover'), `${rel} missing viewport-fit=cover`);
                if (rel === 'index.html') {
                    assert(html.includes('/src/main.ts'), 'index.html missing Vite entry /src/main.ts');
                } else {
                    assert(html.includes('shared.css?v=6'), `${rel} missing shared.css?v=6`);
                    assert(html.includes('shared.js?v=6'), `${rel} missing shared.js?v=6`);
                    assert(html.includes('createManagedLoop'), `${rel} missing createManagedLoop`);
                }
            }
            for (const rel of threeModules) {
                const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
                for (const sym of ['disposeThreeGroup', 'createOptimizedRenderer', 'createManagedLoop', 'syncZoomUI']) {
                    assert(html.includes(sym), `${rel} missing ${sym}`);
                }
                assert(!html.includes('0.01 * timeScale'), `${rel} still uses fixed 0.01 * timeScale instead of realDt`);
            }

            for (const rel of htmlFiles) {
                const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
                if (html.includes('three.min.js')) {
                    assert(html.includes('integrity="sha512-'), `${rel} missing SRI integrity hash on three.min.js`);
                }
            }

            const sharedJs = fs.readFileSync(path.join(ROOT, 'components/shared.js'), 'utf8');
            assert(
                sharedJs.includes("document.getElementById('background-stars') || document.getElementById('three-container')"),
                'components/shared.js starfield container order must prioritize #background-stars',
            );

            const chaosHtml = fs.readFileSync(path.join(ROOT, 'modules/chaos.html'), 'utf8');
            assert(chaosHtml.includes('arm1.rotation.z = pendulumData.a1'), 'modules/chaos.html pendulum arm1 sign inverted');

            const arrowHtml = fs.readFileSync(path.join(ROOT, 'modules/arrow.html'), 'utf8');
            assert(arrowHtml.includes('6 - pos[i + k]'), 'modules/arrow.html missing specular wall reflection');

            const quantumHtml = fs.readFileSync(path.join(ROOT, 'modules/quantum.html'), 'utf8');
            assert(quantumHtml.includes('old.material.map.dispose()'), 'modules/quantum.html missing CanvasTexture disposal');

            const wt = fs.readFileSync(path.join(ROOT, 'modules/wave_theory.html'), 'utf8');
            assert(!/three\.min\.js/i.test(wt), 'modules/wave_theory.html loads three.min.js');
            assert(!/mathjax/i.test(wt), 'modules/wave_theory.html loads MathJax');
            assert(/'?reality'?\s*:/.test(wt), 'modules/wave_theory.html missing reality in modeParams');

            assert(!fs.readFileSync(path.join(ROOT, 'modules/cosmic.html'), 'utf8').includes('pos.getZ('),
                'modules/cosmic.html calls pos.getZ(');

            const res = fs.readFileSync(path.join(ROOT, 'modules/resonance.html'), 'utf8');
            assert(!/PlaneGeometry[\s\S]{0,600}pos\.setY\(/.test(res)
                && !/gravity_grid[\s\S]{0,400}pos\.getZ\(/.test(res)
                && !/pilot_grid[\s\S]{0,400}pos\.getZ\(/.test(res),
                'modules/resonance.html has PlaneGeometry axis mismatch');

            assert(fs.readFileSync(path.join(ROOT, 'modules/quantum.html'), 'utf8').includes('sMatA.clone()'),
                'modules/quantum.html missing sMatA.clone()');

            return `${htmlFiles.length} HTML pages (${threeModules.length} Three.js modules)`;
        }),

        runCheck('PWA & Service Worker assets', () => {
            const swTxt = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
            const sandbox = {
                self: { addEventListener() {} },
                caches: {},
                location: { origin: 'https://example.com' },
            };
            vm.runInNewContext(
                `${swTxt}\nthis.__ASSETS__ = [...(typeof CORE_ASSETS !== "undefined" ? CORE_ASSETS : []), ...(typeof PAGE_ASSETS !== "undefined" ? PAGE_ASSETS : [])];`,
                sandbox,
            );
            assert(sandbox.__ASSETS__.length > 0, 'No assets extracted from sw.js');

            let swLocal = 0;
            for (const asset of sandbox.__ASSETS__) {
                if (/^https?:/.test(asset)) continue;
                const rel = asset.replace(/^\.\//, '').split('?')[0] || 'index.html';
                const target = path.join(ROOT, rel === '' ? 'index.html' : rel);
                assert(fs.existsSync(target), `Missing sw.js asset: ${rel} (from ${asset})`);
                swLocal++;
            }

            const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
            assert(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'manifest.json has no icons');
            for (const icon of manifest.icons) {
                const rel = String(icon.src || '').replace(/^\.\//, '').split('?')[0];
                assert(rel && fs.existsSync(path.join(ROOT, rel)), `Missing manifest icon: ${icon.src}`);
            }

            return `${swLocal} local SW assets, ${manifest.icons.length} manifest icons`;
        }),

        runCheck('Hamiltonian energy conservation', () => {
            const simCtx = { window: {}, performance };
            const code = `${fs.readFileSync(path.join(ROOT, 'components/physics_ontology.js'), 'utf8')}\n${fs.readFileSync(path.join(ROOT, 'components/hamiltonian_physics.js'), 'utf8')}\nthis.__EXPORTS__ = { HamiltonianSystem, PHYSICS_ONTOLOGY };`;
            vm.runInNewContext(code, simCtx);

            const { HamiltonianSystem, PHYSICS_ONTOLOGY } = simCtx.__EXPORTS__;
            assert(HamiltonianSystem && PHYSICS_ONTOLOGY, 'Failed to load HamiltonianSystem / PHYSICS_ONTOLOGY');

            const sys = new HamiltonianSystem();
            const first12 = PHYSICS_ONTOLOGY.nodes.slice(0, 12);
            first12.forEach((node, i) => {
                sys.addNode({
                    ...node,
                    x: ((i % 4) - 1.5) * 140,
                    y: (Math.floor(i / 4) - 1.5) * 140,
                    z: ((i % 3) - 1) * 40,
                });
            });

            const rawLinks = PHYSICS_ONTOLOGY.links || PHYSICS_ONTOLOGY.edges || [];
            const ids = new Set(first12.map((n) => n.id));
            let linksAdded = 0;
            for (const l of rawLinks) {
                if (ids.has(l.source) && ids.has(l.target) && sys.addLink(l.source, l.target, l)) {
                    linksAdded++;
                }
            }

            sys.applyAllForces(0.05, false);
            sys.nodes.forEach((n) => { n.acceleration = n.force.multiply(1 / n.mass); });
            sys.updateEnergies();
            const e0 = sys.totalEnergy;

            let maxDrift = 0;
            for (let f = 0; f < 200; f++) {
                sys.update(0.016, { gravityStrength: 0.05, enableDamping: false });
                assert(
                    Number.isFinite(sys.kineticEnergy)
                    && Number.isFinite(sys.potentialEnergy)
                    && Number.isFinite(sys.totalEnergy),
                    `Non-finite energy at frame ${f}`,
                );
                const drift = sys.getEnergyDrift();
                if (drift > maxDrift) maxDrift = drift;
            }
            assert(maxDrift < 0.01, `Energy drift ${maxDrift} exceeded 0.01`);

            return `12 nodes, ${linksAdded} links, E0=${e0.toFixed(1)}, maxDrift=${maxDrift.toExponential(3)}`;
        }),
    ];

    return results.every(Boolean);
}

function resolveRequestPath(rawUrl, serveRoot = DIST_DIR) {
    let pathname;
    try {
        pathname = new URL(rawUrl, 'http://localhost').pathname;
    } catch {
        return { status: 400 };
    }

    let decoded;
    try {
        decoded = decodeURIComponent(pathname);
    } catch {
        return { status: 400 };
    }

    const stripped = decoded.replace(/^\/+/, '');
    const candidate = path.resolve(serveRoot, stripped);
    if (candidate !== serveRoot && !candidate.startsWith(serveRoot + path.sep)) {
        return { status: 403 };
    }

    const tryFile = (p) => {
        try {
            const st = fs.statSync(p);
            if (st.isFile()) return p;
            if (st.isDirectory()) {
                const idx = path.join(p, 'index.html');
                if (fs.existsSync(idx) && fs.statSync(idx).isFile()) return idx;
            }
        } catch {
            // Fall through
        }
        return null;
    };

    const direct = tryFile(candidate);
    if (direct) return { status: 200, filePath: direct };

    if (!path.extname(candidate)) {
        const htmlFallback = tryFile(`${candidate}.html`);
        if (htmlFallback) return { status: 200, filePath: htmlFallback };
    }

    return { status: 404 };
}

function openBrowser(url) {
    const [cmd, args] = process.platform === 'darwin'
        ? ['open', [url]]
        : process.platform === 'win32'
            ? ['cmd', ['/c', 'start', '', url]]
            : ['xdg-open', [url]];
    const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
    child.unref();
}

function listenWithFallback(server, host, port, explicit) {
    return new Promise((resolve, reject) => {
        let current = port;
        const maxPort = explicit ? port : Math.min(65535, port + MAX_PORT_TRIES - 1);

        const onError = (err) => {
            if (err.code === 'EADDRINUSE' && !explicit && current < maxPort) {
                current++;
                server.listen(current, host);
            } else {
                reject(err);
            }
        };

        server.on('error', onError);
        server.once('listening', () => {
            server.off('error', onError);
            resolve(server.address().port);
        });
        server.listen(current, host);
    });
}

async function serve(opts) {
    if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
        console.error('dist/index.html not found. Run "npm run build" first (or "npm run dev" for Vite HMR).');
        process.exit(1);
    }

    const server = http.createServer((req, res) => {
        const method = (req.method || 'GET').toUpperCase();
        if (method !== 'GET' && method !== 'HEAD') {
            res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
            res.end('Method Not Allowed');
            return;
        }

        const resolved = resolveRequestPath(req.url || '/', DIST_DIR);
        const headers = {
            'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
            Pragma: 'no-cache',
            Expires: '0',
            'X-Content-Type-Options': 'nosniff',
        };

        if (resolved.status !== 200) {
            const label = resolved.status === 403 ? 'Forbidden' : resolved.status === 400 ? 'Bad Request' : 'Not Found';
            res.writeHead(resolved.status, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
            if (method === 'GET') res.end(label);
            else res.end();
            if (!opts.quiet) console.log(`${resolved.status} ${method} ${req.url}`);
            return;
        }

        const ext = path.extname(resolved.filePath).toLowerCase();
        headers['Content-Type'] = MIME_TYPES[ext] || 'application/octet-stream';
        if (path.relative(DIST_DIR, resolved.filePath) === 'sw.js') {
            headers['Service-Worker-Allowed'] = '/';
        }

        const data = fs.readFileSync(resolved.filePath);
        headers['Content-Length'] = String(data.length);
        res.writeHead(200, headers);
        res.end(method === 'HEAD' ? undefined : data);
        if (!opts.quiet) console.log(`200 ${method} ${req.url}`);
    });

    const boundPort = await listenWithFallback(server, opts.host, opts.port, opts.portExplicit);
    const url = `http://${opts.host}:${boundPort}/`;
    console.log(`Serving Waveism (dist/) at ${url} (Ctrl+C to stop)`);
    if (opts.open) openBrowser(url);

    let shuttingDown = false;
    const shutdown = () => {
        if (shuttingDown) return;
        shuttingDown = true;
        server.close(() => process.exit(0));
        server.closeAllConnections?.();
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}

function runViteDev(opts) {
    const bin = path.join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'vite.cmd' : 'vite');
    if (!fs.existsSync(bin)) {
        return false;
    }
    const args = ['--host', opts.host, '--port', String(opts.port)];
    if (opts.portExplicit) args.push('--strictPort');
    if (opts.open) args.push('--open');

    const child = spawn(bin, args, { cwd: ROOT, stdio: 'inherit' });
    child.on('exit', (code, signal) => {
        if (signal) process.kill(process.pid, signal);
        process.exit(code ?? 0);
    });
    return true;
}

async function main() {
    let opts;
    try {
        opts = parseArgs(process.argv.slice(2));
    } catch (err) {
        console.error(`Error: ${err.message}\n`);
        printUsage();
        process.exit(1);
    }

    if (opts.command === 'help') {
        printUsage();
        return;
    }
    if (opts.command === 'list') {
        listModules();
        return;
    }
    if (opts.command === 'verify') {
        process.exit(verify() ? 0 : 1);
    }
    if (opts.command === 'dev') {
        if (!opts.noVerify && !verify()) process.exit(1);
        if (runViteDev(opts)) return;
    }
    await serve(opts);
}

main().catch((err) => {
    console.error(`Fatal: ${err.message}`);
    process.exit(1);
});
