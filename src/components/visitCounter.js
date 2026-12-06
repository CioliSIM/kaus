// ── IS A VISIT COUNTER ON THIS PAGE ──────────────────────────────────────
// The record card promises what leaves the browser, so it has to know when a
// counter is present. Cloudflare Web Analytics can arrive two ways (see
// vite.config.js): written into the page by the build, or injected by
// Cloudflare at the edge without the code knowing. Both leave the same
// script tag in the document, so the page looks for the tag rather than
// trusting a build flag that the second way would never set.
export function visitCounterOn() {
  try {
    return !!(window.__cfBeacon
      || document.querySelector('script[src*="cloudflareinsights.com"]'))
  } catch { return false }
}
