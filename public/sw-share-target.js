/* eslint-disable no-restricted-globals */
/**
 * Service Worker Web Share Target receiver for PHOTO MASTER.
 * Intercepts POST /?share-target=1 multipart payloads, caches shared media
 * offline in `pmaster-share-target`, and redirects via 303 GET so the app
 * consumes them via readPwaShareTargetFiles() on startup.
 */
const SHARE_TARGET_CACHE = 'pmaster-share-target';

function sanitizeShareFileName(rawName, index) {
  const base = String(rawName || '')
    .replace(/[/\\]/g, '_')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  return base || `shared-photo-${index + 1}.png`;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (!request || request.method !== 'POST') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.searchParams.get('share-target') !== '1') return;

  event.respondWith(
    (async () => {
      try {
        const formData = await request.formData();
        const entries = formData.getAll('media');
        const files = entries.filter(
          (item) => item && typeof item === 'object' && typeof item.arrayBuffer === 'function' && item.size > 0
        );

        if (files.length === 0) {
          return Response.redirect('/?share-empty=1', 303);
        }

        const cache = await caches.open(SHARE_TARGET_CACHE);
        const batchId = Date.now().toString(36);

        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          const safeName = sanitizeShareFileName(file.name, i);
          const key = `/__share-target__/${batchId}-${i}-${encodeURIComponent(safeName)}`;
          const headers = new Headers({
            'Content-Type': file.type || 'application/octet-stream',
            'X-Share-Filename': encodeURIComponent(safeName),
          });
          await cache.put(new Request(key), new Response(file, { headers }));
        }

        return Response.redirect('/?share-target=1', 303);
      } catch {
        return Response.redirect('/?share-error=1', 303);
      }
    })()
  );
});
