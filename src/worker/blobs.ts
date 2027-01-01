import type { BlobStore } from '../server/storage/storage.ts';

/** file bytes in R2 under the same keys as the `files` table (private/images/…, public/avatars/…) */
export function r2Blobs(bucket: R2Bucket): BlobStore {
  return {
    async put(key, data, mime) {
      await bucket.put(key, data, { httpMetadata: { contentType: mime } });
    },
    async get(key) {
      const o = await bucket.get(key);
      return o ? new Uint8Array(await o.arrayBuffer()) : null;
    },
  };
}

/**
 * Until R2 is enabled on the account: the bytes in KV (values up to 25 MiB; uploads are capped at 6 MB).
 * Keys are prefixed so they never collide with cache entries. scripts/cf-media-to-r2.mjs copies them to R2 later.
 */
export function kvBlobs(kv: KVNamespace): BlobStore {
  return {
    async put(key, data) {
      await kv.put(`blob:${key}`, data);
    },
    async get(key) {
      const v = await kv.get(`blob:${key}`, 'arrayBuffer');
      return v ? new Uint8Array(v) : null;
    },
  };
}
