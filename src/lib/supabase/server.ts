import { createClient } from "@supabase/supabase-js";

// サーバー側だけで使う管理用キー（service_role）を優先する。
// Vercelに SUPABASE_SERVICE_ROLE_KEY が未設定の間だけ、旧来の公開キーで動かす。
// （テーブル保護をオンにした後は公開キーでは読み書きできないので、必ず設定すること）
export function getSupabaseServerKey(): string | undefined {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (serviceKey) return serviceKey;
  if (process.env.SUPABASE_ANON_KEY) {
    console.warn(
      "SUPABASE_SERVICE_ROLE_KEY が未設定のため SUPABASE_ANON_KEY で接続しています。",
    );
  }
  return process.env.SUPABASE_ANON_KEY;
}

export function createServerSupabaseClient() {
  const url = process.env.SUPABASE_URL;
  const key = getSupabaseServerKey();

  if (!url || !key) {
    throw new Error(
      "SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を環境変数に設定してください。",
    );
  }

  return createClient(url, key);
}
