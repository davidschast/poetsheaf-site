// poetsheaf's service worker: keeps the app on this device so it opens without a connection (to read the records
// kept by lib/offline.ts). vite.config.ts (offlineWorker) writes it into each build as /sw.js, with that build's files
// and a version taken from their contents, so a new build replaces it and its files.
//
// Only poetsheaf.com's own files are handled here: the records come from poetsheaf's server, straight from the network.
// Pages come from the network first, so an update shows at once; the cached copy is only for when there's no connection.
// To withdraw it, publish a sw.js that unregisters itself.

const VERSION = "fb7d2f3cad8e0b6c";
const FILES = ["/apple-touch-icon.png","/assets/alegreya-latin-400-italic-BXpar-rJ.woff2","/assets/alegreya-latin-400-normal-BLlBRtDv.woff2","/assets/alegreya-latin-500-normal-C25lLdV_.woff2","/assets/alegreya-latin-700-italic-Czf8XOXC.woff2","/assets/alegreya-latin-700-normal-Vpz_43wJ.woff2","/assets/alegreya-latin-ext-400-italic-Cf8WgXZg.woff2","/assets/alegreya-latin-ext-400-normal-BJ1luULk.woff2","/assets/alegreya-latin-ext-500-normal-B_6HdrEK.woff2","/assets/alegreya-latin-ext-700-italic-DtvHWMUs.woff2","/assets/alegreya-latin-ext-700-normal-CEFih5UF.woff2","/assets/alegreya-sans-latin-400-normal-DtLlO8BS.woff2","/assets/alegreya-sans-latin-500-normal-DS713u5J.woff2","/assets/alegreya-sans-latin-700-normal-DEbcy2sF.woff2","/assets/alegreya-sans-latin-ext-400-normal-D7N6b6bd.woff2","/assets/alegreya-sans-latin-ext-500-normal-TH5u60nj.woff2","/assets/alegreya-sans-latin-ext-700-normal-HuHd3-Mg.woff2","/assets/dist-CYN1od35.js","/assets/es-0h4tYZaU.js","/assets/fontkit.es-DEUb9Dx3.js","/assets/index-DnVB7SM3.js","/assets/layout-PT_pRY_6.js","/assets/main-BIeSyPo8.css","/assets/main-ZSt315tP.js","/assets/note-Ab1XUUsE.js","/assets/note-CZDCdOjt.css","/assets/printpdf-MxSMc14p.js","/assets/styles-BEWW5jBv.css","/assets/styles-DBjy6gQ9.js","/assets/supabaseApi-DjKgDXsX.js","/assets/wordproperties-DdD8U8H0.js","/favicon.svg","/icon-512.png","/index.html","/manifest.webmanifest","/oauth/consent.html","/privacy.html","/terms.html"];
const CACHE = `poetsheaf-${VERSION}`;
const EXTRA = `poetsheaf-extra-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // One at a time, so a file that can't be fetched doesn't stop the rest.
    await Promise.all(FILES.map((f) => cache.add(new Request(f, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith('poetsheaf-') && k !== CACHE && k !== EXTRA) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname === '/sw.js') return;
  if (url.pathname.startsWith('/demos/')) return; // a video is asked for in pieces: straight from the network
  if (req.mode === 'navigate') event.respondWith(page(req, url));
  else if (/^\/(assets|print-fonts)\//.test(url.pathname)) event.respondWith(kept(req));
  else event.respondWith(fresh(req));
});

/** A page: from the network, or else this build's copy of it (the app itself for its own address). */
async function page(req, url) {
  try {
    return await fetch(req);
  } catch (err) {
    const own = await caches.match(req, { ignoreSearch: true, ignoreVary: true, cacheName: CACHE });
    if (own) return own;
    if (url.pathname === '/' || url.pathname.endsWith('/')) {
      const app = await caches.match('/index.html', { ignoreVary: true, cacheName: CACHE });
      if (app) return app;
    }
    throw err;
  }
}

/**
 * A built file (its name changes with its contents): kept, or fetched once and kept. Vary is ignored: a module script
 * is asked for with an Origin header the copy kept at install didn't have.
 */
async function kept(req) {
  const hit = await caches.match(req, { ignoreSearch: true, ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(EXTRA).then((c) => c.put(req, copy)).catch(() => {});
  }
  return res;
}

/** Anything else (icons, the manifest, the app's own check for updates): the network, or else this build's copy. */
async function fresh(req) {
  try {
    return await fetch(req);
  } catch (err) {
    const hit = await caches.match(req, { ignoreSearch: true, ignoreVary: true, cacheName: CACHE });
    if (hit) return hit;
    throw err;
  }
}
