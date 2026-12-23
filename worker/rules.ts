import type { D1Database } from "@cloudflare/workers-types";

export type Env = { DB: D1Database; OWNER_KEY_SHA256: string };

// Pictures live in the database, and D1 takes at most 1 MB per row.
export const MAX_BYTES = 950_000;

export const fail = (status: number, message: string) =>
  Response.json({ error: message }, { status, headers: { "cache-control": "no-store" } });

export const ok = (body: unknown) =>
  Response.json(body, { headers: { "cache-control": "no-store" } });

export async function sha256(text: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Both sides are fixed-length hex digests of high-entropy secrets.
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Browsers cannot add this header cross-origin without CORS, which we never grant.
export const fromOurPage = (r: Request) => r.headers.get("x-wall") === "1";

export async function isOwner(r: Request, env: Env) {
  const key = r.headers.get("x-owner-key");
  return !!key && same(await sha256(key), env.OWNER_KEY_SHA256);
}

export async function mayChange(r: Request, env: Env, tokenHash: string) {
  const token = r.headers.get("x-item-token");
  if (token && same(await sha256(token), tokenHash)) return true;
  return isOwner(r, env);
}

export function sniff(b: Uint8Array): string | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  const at = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  return null;
}

// eslint-disable-next-line no-control-regex
const clean = (v: unknown) => String(v ?? "").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ").trim();

export function readCredit(g: (k: string) => unknown) {
  const name = clean(g("name"));
  const line = clean(g("line"));
  const insta = clean(g("insta"))
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/[/?#].*$/, "")
    .replace(/^@/, "");
  if (!name) return { error: "이름을 적어주세요." };
  if ([...name].length > 24) return { error: "이름은 24자까지 쓸 수 있어요." };
  if ([...line].length > 60) return { error: "하고 싶은 말은 60자까지 쓸 수 있어요." };
  if (insta && !/^[A-Za-z0-9._]{1,30}$/.test(insta))
    return { error: "인스타그램 아이디는 영문, 숫자, 마침표, 밑줄만 쓸 수 있어요." };
  return { name, line, insta };
}

export function num(v: unknown, lo: number, hi: number) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
}

export const PUBLIC = "seq, id, kind, finish, x, y, w, ratio, rot, name, insta, line, at";
