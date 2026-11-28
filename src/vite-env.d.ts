/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare module 'virtual:waveism-mathml' {
    const equations: Record<string, string>;
    export default equations;
}
