import { createServerSupabaseClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isAdminAuthenticated } from "@/lib/supabase/auth";
import AdminLogin from "@/app/components/AdminLogin";
import AdminNav from "@/app/components/AdminNav";

// 記事ページ（/article/[id]）と同じドメイン一覧
const DOMAINS = ["ai", "robotics", "biotech", "semiconductor", "energy", "space", "defense", "other"];

type EditableArticle = {
  id: string;
  title: string;
  title_ja: string | null;
  summary: string | null;
  summary_ja: string | null;
  domain: string | null;
  status: string;
  url: string;
  source: string | null;
};

// 編集内容を保存するServer Action
async function updateArticle(id: string, formData: FormData) {
  "use server";
  // Server Actionは直接呼び出せるため、ここでも必ずログインを確認する
  if (!(await isAdminAuthenticated())) {
    throw new Error("管理者としてログインしていません。");
  }

  const text = (key: string): string | null => {
    const v = formData.get(key);
    if (typeof v !== "string") return null;
    // Windowsの改行(\r\n)を\nにそろえ、前後の空白を落とす。空欄はnull扱い
    const trimmed = v.replace(/\r\n/g, "\n").trim();
    return trimmed === "" ? null : trimmed;
  };

  const domain = text("domain");

  const supabase = createServerSupabaseClient();
  const { error } = await supabase
    .from("articles")
    .update({
      title_ja: text("title_ja"),
      summary_ja: text("summary_ja"),
      summary: text("summary"),
      domain: domain && DOMAINS.includes(domain) ? domain : null,
    })
    .eq("id", id);

  if (error) throw error;

  // 修正内容が公開ページにすぐ反映されるよう、関係するページを再生成する
  revalidatePath("/");
  revalidatePath(`/article/${id}`);
  revalidatePath("/domain/[slug]", "page");
  revalidatePath("/domain/[slug]/archive", "page");
  revalidatePath("/admin");

  redirect(`/admin/edit/${id}?saved=1`);
}

const labelStyle = {
  display: "block",
  fontSize: "11px",
  color: "var(--ms-text-secondary)",
  letterSpacing: "0.06em",
  marginBottom: "6px",
} as const;

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  fontSize: "14px",
  lineHeight: 1.8,
  padding: "10px 12px",
  borderRadius: "6px",
  border: "0.5px solid var(--ms-border-input)",
  background: "var(--ms-bg-subtle)",
  color: "var(--ms-text-primary)",
  fontFamily: "inherit",
} as const;

const STATUS_LABELS: Record<string, string> = {
  summarized: "承認待ち",
  translated: "承認待ち",
  approved: "承認済み（公開中）",
  rejected: "却下済み",
};

export default async function AdminEditArticlePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  if (!(await isAdminAuthenticated())) {
    return <AdminLogin />;
  }

  const { id } = await params;
  const { saved } = await searchParams;

  const supabase = createServerSupabaseClient();
  const { data } = await supabase
    .from("articles")
    .select("id, title, title_ja, summary, summary_ja, domain, status, url, source")
    .eq("id", id)
    .single();

  if (!data) notFound();
  const article = data as EditableArticle;

  // 一覧に戻るときは、記事の状態に合ったタブを開く
  const backTab =
    article.status === "approved" ? "approved" : article.status === "rejected" ? "rejected" : "pending";

  return (
    <div style={{ background: "var(--ms-bg)", minHeight: "100vh" }}>
      <AdminNav current="review" />

      <main style={{ maxWidth: "720px", margin: "0 auto", padding: "32px 24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <a href={`/admin?tab=${backTab}`} style={{ fontSize: "12px", color: "var(--ms-text-secondary)", textDecoration: "none" }}>
            ← 記事一覧に戻る
          </a>
          <span style={{ fontSize: "11px", color: "var(--ms-text-muted)" }}>
            {STATUS_LABELS[article.status] ?? article.status}
          </span>
        </div>

        {saved === "1" && (
          <div style={{
            fontSize: "13px",
            color: "var(--ms-green)",
            background: "var(--ms-green-bg)",
            border: "0.5px solid var(--ms-green-border)",
            borderRadius: "6px",
            padding: "10px 14px",
            marginBottom: "20px",
          }}>
            保存しました。公開ページにも反映されています。
            {article.status === "approved" && (
              <a href={`/article/${article.id}`} target="_blank" rel="noopener noreferrer" style={{ marginLeft: "12px", color: "var(--ms-green)" }}>
                公開ページを確認 ↗
              </a>
            )}
          </div>
        )}

        {/* 元記事の情報（参照用・編集不可） */}
        <div style={{
          background: "var(--ms-bg-card)",
          border: "0.5px solid var(--ms-border)",
          borderRadius: "8px",
          padding: "16px 18px",
          marginBottom: "24px",
        }}>
          <p style={{ ...labelStyle, marginBottom: "8px" }}>原題（{article.source ?? "-"}）</p>
          <a href={article.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: "14px", color: "var(--ms-text-primary)", lineHeight: 1.6, textDecoration: "none" }}>
            {article.title} ↗
          </a>
        </div>

        <form action={updateArticle.bind(null, article.id)} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div>
            <label htmlFor="title_ja" style={labelStyle}>日本語タイトル</label>
            <input id="title_ja" name="title_ja" type="text" defaultValue={article.title_ja ?? ""} style={inputStyle} />
          </div>

          <div>
            <label htmlFor="summary_ja" style={labelStyle}>日本語要約</label>
            <textarea id="summary_ja" name="summary_ja" rows={12} defaultValue={article.summary_ja ?? ""} style={{ ...inputStyle, resize: "vertical" }} />
          </div>

          <div>
            <label htmlFor="summary" style={labelStyle}>English Summary</label>
            <textarea id="summary" name="summary" rows={6} defaultValue={article.summary ?? ""} style={{ ...inputStyle, fontSize: "13px", resize: "vertical" }} />
          </div>

          <div>
            <label htmlFor="domain" style={labelStyle}>ドメイン</label>
            <select id="domain" name="domain" defaultValue={article.domain ?? ""} style={{ ...inputStyle, width: "auto", minWidth: "200px" }}>
              <option value="">（未設定）</option>
              {DOMAINS.map((d) => (
                <option key={d} value={d}>{d.toUpperCase()}</option>
              ))}
            </select>
          </div>

          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            <button type="submit" style={{
              fontSize: "13px",
              padding: "8px 28px",
              borderRadius: "6px",
              border: "0.5px solid var(--ms-accent)",
              color: "var(--ms-accent-strong)",
              background: "var(--ms-accent-dim)",
              cursor: "pointer",
            }}>
              保存
            </button>
            <a href={`/admin?tab=${backTab}`} style={{ fontSize: "12px", color: "var(--ms-text-secondary)", textDecoration: "none" }}>
              キャンセル
            </a>
          </div>
        </form>
      </main>
    </div>
  );
}
