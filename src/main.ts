import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import { registerSW } from 'virtual:pwa-register';
import { WaveAudioEngine } from './audio/WaveAudioEngine';
import { RendererSingleton } from './engine/RendererSingleton';
import { getModuleById } from './ontology/catalog';
import { WaveManifoldScene } from './scenes/home/WaveManifoldScene';
import { SCENE_REGISTRY } from './scenes/registry';
import type { FibonacciCursor } from './shell/FibonacciCursor';
import { FREEZE_MODE, installDeterministicRandom } from './shell/freezeMode';
import { ModuleShell } from './shell/ModuleShell';
import { ScaleAtlasHome } from './shell/ScaleAtlasHome';
import './shell/shell.css';

function withViewTransition(updateDom: () => void, focusTargetId?: string, animate = true): void {
    const doc = document as Document & {
        startViewTransition?: (cb: () => void) => {
            ready: Promise<void>;
            updateCallbackDone: Promise<void>;
            finished: Promise<void>;
        };
    };
    // Skip the transition when there is nothing on screen to morph from (first paint), when the
    // document is hidden (transitions abort), or in freeze mode. A transition defers the DOM update
    // until the next rendered frame, so the first paint must never depend on one.
    if (!animate || !doc.startViewTransition || document.hidden || FREEZE_MODE) {
        updateDom();
        if (focusTargetId) document.getElementById(focusTargetId)?.focus();
        return;
    }
    const transition = doc.startViewTransition(updateDom);
    // Each promise rejects on an aborted transition; the DOM update itself still runs
    transition.ready.catch(() => {});
    transition.updateCallbackDone.catch(() => {});
    if (focusTargetId) {
        void transition.finished
            .catch(() => {})
            .finally(() => {
                document.getElementById(focusTargetId)?.focus({ preventScroll: true });
            });
    }
}

function parseModuleRoute(pathname: string): string | null {
    const match = pathname.match(/^\/modules\/([a-z0-9_]+?)(?:\.html|\/)?$/i);
    return match ? match[1].toLowerCase() : null;
}

function bootstrap(): void {
    const canvas = document.getElementById('waveism-stage');
    const shellRoot = document.getElementById('app-shell');
    if (!(canvas instanceof HTMLCanvasElement) || !shellRoot) return;

    if (FREEZE_MODE) {
        installDeterministicRandom();
        document.documentElement.dataset.freeze = '';
    }
    const renderer = new RendererSingleton(canvas);
    if (FREEZE_MODE) renderer.setPaused(true);
    const audio = new WaveAudioEngine();
    // The silence spiral cursor is decorative: load it after first paint so it stays out of the entry chunk
    let cursor: FibonacciCursor | null = null;
    let onHome = false;
    const setHomeRoute = (isHome: boolean) => {
        onHome = isHome;
        cursor?.setHomeRoute(isHome);
    };
    const loadCursor = () => {
        void import('./shell/FibonacciCursor').then(({ FibonacciCursor }) => {
            cursor = new FibonacciCursor(() => !audio.isEnabled(), FREEZE_MODE);
            cursor.mount();
            cursor.setHomeRoute(onHome);
            // Let the home atlas place the spiral as one of its bodies (touch screens)
            (activeUi as { attachCursor?: (c: FibonacciCursor) => void } | null)?.attachCursor?.(cursor);
        }).catch(() => {
            // Decorative only: without it the home atlas simply never runs the silence spiral
        });
    };
    const finePointer = window.matchMedia?.('(pointer: fine)').matches === true;
    if (FREEZE_MODE) {
        // Freeze mode never runs the silence dolly. Touch screens still get the static resting
        // spiral (it is part of the atlas layout); the mouse-pointer spiral is skipped.
        if (!finePointer) loadCursor();
    } else if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(loadCursor, { timeout: 1500 });
    } else {
        setTimeout(loadCursor, 300);
    }
    let activeUi: { dispose(): void } | null = null;
    let routeToken = 0;

    const mountHome = (pushHistory = false) => {
        const token = ++routeToken;
        setHomeRoute(true);
        if (pushHistory) {
            window.history.pushState({ route: 'home' }, '', '/');
        }
        document.title = 'Waveism | Epistemic Interface';
        const waveScene = new WaveManifoldScene();
        renderer.mountScene(waveScene, {
            yaw: 0.35,
            pitch: 0.22,
            distance: 25,
            minDistance: 14,
            maxDistance: 46,
            autoRotateSpeed: 0.032,
        });

        withViewTransition(() => {
            if (token !== routeToken) return;
            activeUi?.dispose();
            const home = new ScaleAtlasHome(
                shellRoot,
                renderer,
                audio,
                waveScene,
                {
                    onOpenPortedModule: (moduleId) => {
                        void mountModule(moduleId, true);
                    },
                },
                () => cursor,
            );
            home.mount();
            activeUi = home;
        }, 'home-heading', activeUi !== null);
    };

    const mountModule = async (moduleId: string, pushHistory = true) => {
        const entry = SCENE_REGISTRY[moduleId];
        const meta = getModuleById(moduleId);
        if (!entry || !meta) {
            // Unknown module: show Home without leaving a dead entry in history
            window.history.replaceState({ route: 'home' }, '', '/');
            mountHome(false);
            return;
        }

        const token = ++routeToken;
        setHomeRoute(false);
        if (pushHistory) {
            window.history.pushState({ route: 'module', moduleId }, '', `/modules/${moduleId}`);
        }
        document.title = `${meta.title} | Waveism`;
        document.documentElement.style.setProperty('--accent', meta.accentHex);

        if (audio.isEnabled()) {
            audio.setFrequency(meta.baseFreqHz, 0.3);
        }

        const scene = await entry.load();
        if (token !== routeToken) {
            scene.dispose();
            return;
        }

        renderer.mountScene(scene, entry.camera);
        withViewTransition(() => {
            if (token !== routeToken) return;
            activeUi?.dispose();
            const shell = new ModuleShell(
                shellRoot,
                meta,
                scene,
                renderer,
                audio,
                () => {
                    document.documentElement.style.setProperty('--accent', '#00ddff');
                    mountHome(true);
                },
                (nextModuleId) => {
                    void mountModule(nextModuleId, true);
                },
            );
            shell.mount();
            activeUi = shell;
        }, 'module-heading', activeUi !== null);
    };

    window.addEventListener('popstate', () => {
        const mod = parseModuleRoute(window.location.pathname);
        if (mod && SCENE_REGISTRY[mod]) {
            void mountModule(mod, false);
        } else {
            document.documentElement.style.setProperty('--accent', '#22d3ee');
            mountHome(false);
        }
    });

    const initialMod = parseModuleRoute(window.location.pathname);
    if (initialMod && SCENE_REGISTRY[initialMod]) {
        void mountModule(initialMod, false);
    } else {
        mountHome(false);
    }

    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
        const isLocalHost =
            window.location.hostname === 'localhost' ||
            window.location.hostname === '127.0.0.1' ||
            window.location.hostname === '[::1]';
        if (isLocalHost) {
            // Never let a stale PWA service worker trap local dev/preview builds
            void navigator.serviceWorker.getRegistrations().then(async (regs) => {
                const hadController = Boolean(navigator.serviceWorker.controller) || regs.length > 0;
                await Promise.all(regs.map((r) => r.unregister()));
                if ('caches' in window) {
                    const keys = await caches.keys();
                    await Promise.all(keys.map((k) => caches.delete(k)));
                }
                if (hadController && !sessionStorage.getItem('waveism-sw-cleared')) {
                    sessionStorage.setItem('waveism-sw-cleared', '1');
                    window.location.reload();
                }
            });
        } else {
            registerSW({
                immediate: true,
                // Browsers only look for a new service worker on navigation, and installed phone
                // apps are usually resumed from the background without one. Check whenever the
                // app comes back to the foreground, and hourly while it stays open; autoUpdate
                // mode then activates the new worker and reloads the page.
                onRegisteredSW(_url, registration) {
                    if (!registration) return;
                    const check = () => {
                        if (!navigator.onLine) return;
                        void registration.update().catch(() => {});
                    };
                    document.addEventListener('visibilitychange', () => {
                        if (document.visibilityState === 'visible') check();
                    });
                    window.addEventListener('pageshow', (e) => {
                        if (e.persisted) check();
                    });
                    setInterval(check, 60 * 60 * 1000);
                },
            });
        }
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
} else {
    bootstrap();
}
