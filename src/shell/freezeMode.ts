/**
 * Deterministic "freeze" mode for visual regression tests (`?freeze` in the URL):
 * seeded Math.random, renderer paused at t = 0, no silence-spiral cursor, no hero
 * auto-retire, and no CSS transitions/animations. Never enabled for normal visits.
 */
export const FREEZE_MODE =
    typeof location !== 'undefined' &&
    new URLSearchParams(location.search).has('freeze') &&
    !/^(0|false|off)$/i.test(new URLSearchParams(location.search).get('freeze') ?? '');

/** Replace Math.random with a seeded mulberry32 stream so procedural scenes render identically. */
export function installDeterministicRandom(seed = 0x5eed): void {
    let t = seed >>> 0;
    Math.random = () => {
        t = (t + 0x6d2b79f5) | 0;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}
