import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

/** Local private media adapter. Safe only when the directory is backed by a Render persistent disk. */
export function createRenderQaPrivateStorage(directory = process.env.K53_RENDER_PRIVATE_MEDIA_DIR) {
  if (!directory) return null;
  const root = path.resolve(directory);
  return {
    async putObject({ body, contentType }) {
      const ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" })[contentType];
      if (!ext || !Buffer.isBuffer(body)) throw new Error("invalid_image");
      const key = `questions/${crypto.randomUUID()}.${ext}`;
      const target = path.resolve(root, key);
      if (!target.startsWith(root + path.sep)) throw new Error("invalid_storage_key");
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, body, { flag: "wx", mode: 0o600 });
      return key;
    },
    async getObject({ storagePath }) {
      if (typeof storagePath !== "string" || !/^questions\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/i.test(storagePath)) throw new Error("invalid_storage_key");
      const target = path.resolve(root, storagePath);
      if (!target.startsWith(root + path.sep)) throw new Error("invalid_storage_key");
      const body = await fs.readFile(target);
      const ext = path.extname(target).toLowerCase();
      return { body, contentType: ({ ".png":"image/png", ".jpg":"image/jpeg", ".webp":"image/webp", ".gif":"image/gif" })[ext] };
    },
  };
}
