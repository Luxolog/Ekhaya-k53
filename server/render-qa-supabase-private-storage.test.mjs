import test from "node:test";
import assert from "node:assert/strict";
import { createSupabasePrivateK53Storage } from "./render-qa-supabase-private-storage.mjs";

test("private storage adapter uses only configured private bucket and server credentials", async () => {
  let config;
  let requested;
  const storage = createSupabasePrivateK53Storage({
    supabaseUrl: "https://project.supabase.co",
    serviceRoleKey: "server-only-secret-key-long-enough",
    clientFactory: (url, key, options) => {
      config = { url, key, options };
      return { storage: { from: bucket => ({
        download: async path => {
          requested = { bucket, path };
          return { data: new Blob(["image-data"], { type: "image/png" }), error: null };
        },
      }) } };
    },
  });
  const result = await storage.getObject({ storagePath: "questions/abc/image.png" });
  assert.equal(config.url, "https://project.supabase.co");
  assert.equal(config.key, "server-only-secret-key-long-enough");
  assert.equal(config.options.auth.persistSession, false);
  assert.deepEqual(requested, { bucket: "k53-content", path: "questions/abc/image.png" });
  assert.deepEqual(result.body, Buffer.from("image-data"));
  assert.equal(result.contentType, "image/png");
});

test("private storage adapter rejects unsafe paths and bad configuration", async () => {
  assert.throws(() => createSupabasePrivateK53Storage({ supabaseUrl: "http://bad", serviceRoleKey: "x" }));
  assert.throws(() => createSupabasePrivateK53Storage({
    supabaseUrl: "https://project.supabase.co",
    serviceRoleKey: "a-secret-key-that-is-long-enough",
    bucket: "public",
  }));
  const storage = createSupabasePrivateK53Storage({
    supabaseUrl: "https://project.supabase.co",
    serviceRoleKey: "a-secret-key-that-is-long-enough",
    clientFactory: () => ({ storage: { from: () => ({ download: async () => ({ data: null, error: new Error("missing") }) }) } }),
  });
  for (const path of ["../private.png", "/root.png", "a//b.png", "a\\b.png", "a/./b.png", "a/../b.png", ""]) {
    await assert.rejects(storage.getObject({ storagePath: path }));
  }
  await assert.rejects(storage.getObject({ storagePath: "safe/path.png" }));
});
