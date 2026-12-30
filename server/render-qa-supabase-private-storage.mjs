import { createClient } from "@supabase/supabase-js";

/**
 * Server-only bridge to the existing private Supabase Storage bucket while
 * Render QA migration is in progress. Never expose the service key to Vite.
 */
export function createSupabasePrivateK53Storage({
  supabaseUrl = process.env.SUPABASE_STORAGE_URL,
  serviceRoleKey = process.env.SUPABASE_STORAGE_SERVICE_ROLE_KEY,
  bucket = "k53-content",
} = {}) {
  if (!supabaseUrl || !/^https:\/\//i.test(supabaseUrl) ||
      !serviceRoleKey || serviceRoleKey.length < 20 ||
      bucket !== "k53-content") {
    throw new Error("Private K53 storage requires server-only Supabase URL and service role key configuration.");
  }
  const client = clientFactory(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return {
    async getObject({ storagePath }) {
      if (typeof storagePath !== "string" || !storagePath.trim() ||
          storagePath.startsWith("/") || storagePath.includes("\\") ||
          storagePath.split("/").some(part => !part || part === "." || part === "..") ||
          storagePath.length > 1024) {
        throw new Error("Invalid private media path.");
      }
      const { data, error } = await client.storage.from(bucket).download(storagePath);
      if (error || !data) throw new Error("Private K53 media object unavailable.");
      const body = Buffer.from(await data.arrayBuffer());
      return { body, contentType: data.type || "application/octet-stream" };
    },
  };
}
