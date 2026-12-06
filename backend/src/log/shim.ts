// Must be imported before @hiero-ledger/sdk is evaluated.
// The SDK's browser build hashes with `window.crypto` (sha384.browser.js), so in a Worker
// `execute()` throws "window is not defined" AFTER the message has been submitted.
// Workaround for hiero-sdk-js issue 4856.
(globalThis as any).window ??= globalThis;

export {};
