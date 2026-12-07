import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const AUTH_COOKIE = "admin_auth";
const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7日

// 管理パスワードは環境変数 ADMIN_PASSWORD だけから読む。
// 未設定のときは誰もログインできない（コードに初期パスワードは置かない）。
function getAdminPassword(): string | null {
  const password = process.env.ADMIN_PASSWORD;
  return password && password.length > 0 ? password : null;
}

// ログイン済みを示すクッキーの値。パスワードを鍵にした署名なので、
// パスワードを知らない人はこの値を作れない。パスワードを変えると全員ログアウトになる。
function sessionToken(password: string): string {
  return createHmac("sha256", password)
    .update("mirai-signal-admin-session")
    .digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// 管理画面にログイン済みかどうかを判定する
export async function isAdminAuthenticated(): Promise<boolean> {
  const password = getAdminPassword();
  if (!password) return false;
  const store = await cookies();
  const value = store.get(AUTH_COOKIE)?.value;
  return typeof value === "string" && safeEqual(value, sessionToken(password));
}

// Server Actionの先頭で呼ぶ。ログインしていなければ処理を止める
export async function requireAdmin(): Promise<void> {
  if (!(await isAdminAuthenticated())) {
    throw new Error("管理者としてログインしていません。");
  }
}

// ログインフォームから呼ばれるServer Action
export async function login(formData: FormData) {
  "use server";
  const password = getAdminPassword();
  const input = formData.get("password");
  if (password && typeof input === "string" && safeEqual(input, password)) {
    const store = await cookies();
    store.set(AUTH_COOKIE, sessionToken(password), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });
  }
  redirect("/admin");
}

// ログアウトボタンから呼ばれるServer Action
export async function logout() {
  "use server";
  const store = await cookies();
  store.delete(AUTH_COOKIE);
  redirect("/admin");
}
