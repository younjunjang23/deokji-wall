export type Item = {
  seq: number; id: string; kind: "poster" | "sticker"; finish: "tape" | "paste" | "cut";
  x: number; y: number; w: number; ratio: number; rot: number;
  name: string; insta: string; line: string; at: number;
};
export type Credit = { name: string; insta: string; line: string };

export function keep<T>(key: string, value: T) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}
export function kept<T>(key: string, other: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? other; } catch { return other; }
}

async function call<T>(url: string, init: RequestInit = {}, extra: Record<string, string> = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, headers: { "x-wall": "1", ...extra } });
  } catch {
    throw new Error("인터넷 연결을 확인하고 다시 눌러주세요.");
  }
  const body = (await r.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!r.ok || !body) throw new Error(body?.error ?? "벽에 닿지 못했어요. 잠시 뒤 다시 눌러주세요.");
  return body;
}

const auth = (id: string) => {
  const h: Record<string, string> = {};
  const t = kept<Record<string, string>>("wall.mine", {})[id];
  const o = kept("wall.owner", "");
  if (t) h["x-item-token"] = t;
  if (o) h["x-owner-key"] = o;
  return h;
};

export const list = () => call<{ items: Item[] }>("/api/items").then((r) => r.items);
export const stick = (f: FormData) => call<{ item: Item; token: string }>("/api/items", { method: "POST", body: f });
export const amend = (id: string, c: Credit) =>
  call<{ item: Item }>(`/api/items/${id}`, { method: "PATCH", body: JSON.stringify(c) }, { ...auth(id), "content-type": "application/json" });
export const peel = (id: string) => call(`/api/items/${id}`, { method: "DELETE" }, auth(id));
export const claim = (key: string) => call("/api/owner", { method: "POST" }, { "x-owner-key": key });
