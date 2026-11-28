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
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(ROOT, 'dist');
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
  verify          Run SPA entry/source guards (aliases: check, test)
  list            List the home route and all module routes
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

function listModules() {
    const scenesDir = path.join(ROOT, 'src', 'scenes');
    const slugs = fs.readdirSync(scenesDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && d.name !== 'home')
        .map((d) => d.name)
        .sort();
    console.log(`${'/'.padEnd(28)} Home — 3D scale atlas`);
    for (const slug of slugs) console.log(`/modules/${slug}`);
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
    // Source-level guards for the SPA entry. Bundle, budget, SEO and PWA checks live in
    // scripts/verify-budgets.mjs; physics conservation lives in the Vitest suites.
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

    const results = [
        runCheck('index.html entry & viewport', () => {
            assert(html.includes('/src/main.ts'), 'index.html missing Vite entry /src/main.ts');
            assert(html.includes('viewport-fit=cover'), 'index.html missing viewport-fit=cover');
            assert(!/user-scalable=no/i.test(html), 'index.html contains user-scalable=no');
            assert(!/no-store/i.test(html), 'index.html contains Cache-Control: no-store');
            assert(/<canvas\b[^>]*id="waveism-stage"/.test(html), 'index.html missing #waveism-stage canvas');
            assert(/<div\b[^>]*id="app-shell"/.test(html), 'index.html missing #app-shell root');
            return 'Vite entry, safe-area viewport, zoomable, stage + shell roots';
        }),

        runCheck('index.html self-hosted & structured data', () => {
            // Loaded resources only: canonical/alternate links are metadata, not fetches
            for (const m of html.matchAll(/<(script|link)\b([^>]*)>/gi)) {
                const attrs = m[2];
                if (m[1].toLowerCase() === 'link' && /\brel=["'](?:canonical|alternate)["']/i.test(attrs)) continue;
                const url = attrs.match(/\b(?:src|href)=["']((?:https?:)?\/\/[^"']+)/i);
                assert(!url, `external resource ${url?.[1]}`);
            }
            let ldCount = 0;
            for (const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
                JSON.parse(m[1]);
                ldCount++;
            }
            const inline = [...html.matchAll(/<script\b(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>/gi)];
            assert(inline.length === 0, `${inline.length} inline executable <script> block(s) — keep scripts in src/`);
            return `0 external scripts/styles, ${ldCount} JSON-LD block(s) valid`;
        }),

        runCheck('No legacy pre-SPA sources', () => {
            for (const rel of ['modules', 'components', 'sw.js', 'manifest.json']) {
                assert(!fs.existsSync(path.join(ROOT, rel)), `legacy ${rel} reappeared at repo root`);
            }
            return 'modules/, components/, root sw.js and manifest.json retired';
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
