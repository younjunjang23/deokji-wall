import {
  MAX_BYTES, PUBLIC, fail, fromOurPage, isOwner, mayChange, num, ok, readCredit, sha256, sniff, type Env,
} from "./rules";

const TABLES = [
  `CREATE TABLE IF NOT EXISTS items (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL,
    finish TEXT NOT NULL,
    x REAL NOT NULL, y REAL NOT NULL, w REAL NOT NULL, ratio REAL NOT NULL, rot REAL NOT NULL,
    name TEXT NOT NULL,
    insta TEXT NOT NULL DEFAULT '',
    line TEXT NOT NULL DEFAULT '',
    token_hash TEXT NOT NULL,
    from_hash TEXT NOT NULL DEFAULT '',
    at INTEGER NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS items_from_at ON items (from_hash, at)",
  "CREATE TABLE IF NOT EXISTS pictures (id TEXT PRIMARY KEY, mime TEXT NOT NULL, bytes BLOB NOT NULL)",
];

// Resolves once per isolate, so a brand-new database needs no separate setup step.
let ready: Promise<unknown> | undefined;
function prepare(env: Env) {
  ready ??= env.DB.batch(TABLES.map((t) => env.DB.prepare(t))).catch((e) => {
    ready = undefined;
    throw e;
  });
  return ready;
}

async function list(env: Env) {
  // Newest 1500 pieces, returned oldest first so later ones lie on top.
  const { results } = await env.DB.prepare(`SELECT ${PUBLIC} FROM items ORDER BY seq DESC LIMIT 1500`).all();
  return ok({ items: results.reverse() });
}

async function stick(request: Request, env: Env) {
  const tooBig = "이미지가 너무 커요. 더 작은 파일로 골라주세요.";
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES + 20000) return fail(413, tooBig);
  const f = await request.formData().catch(() => null);
  const file = f?.get("image");
  if (!f || !file || typeof file === "string") return fail(400, "이미지를 골라주세요.");
  if (file.size > MAX_BYTES) return fail(413, tooBig);

  const kind = f.get("kind") === "sticker" ? "sticker" : "poster";
  const finish = kind === "sticker" ? "cut" : f.get("finish") === "paste" ? "paste" : "tape";
  const x = num(f.get("x"), 0, 60000);
  const y = num(f.get("y"), 0, 1400);
  const w = num(f.get("w"), 40, 1100);
  const ratio = num(f.get("ratio"), 0.1, 10);
  const rot = num(f.get("rot"), -180, 180);
  if (x === null || y === null || w === null || ratio === null || rot === null)
    return fail(400, "붙일 자리를 다시 잡아주세요.");
  const credit = readCredit((k) => f.get(k));
  if ("error" in credit) return fail(400, credit.error!);

  const bytes = await file.arrayBuffer();
  const mime = sniff(new Uint8Array(bytes));
  if (!mime) return fail(415, "PNG, JPG, WebP 이미지만 붙일 수 있어요.");

  const at = Date.now();
  const day = new Date(at).toISOString().slice(0, 10);
  const ip = request.headers.get("cf-connecting-ip");
  // Only a day-scoped digest is kept, to slow down flooding.
  const from = ip ? (await sha256(`${day}|${ip}`)).slice(0, 24) : "";
  if (from) {
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM items WHERE from_hash = ? AND at > ?")
      .bind(from, at - 600000)
      .first<{ n: number }>();
    if ((n?.n ?? 0) >= 40) return fail(429, "짧은 시간에 너무 많이 붙였어요. 10분쯤 뒤에 다시 붙여주세요.");
  }

  const id = crypto.randomUUID();
  const token = crypto.randomUUID() + crypto.randomUUID();
  const [, added] = await env.DB.batch([
    env.DB.prepare("INSERT INTO pictures (id, mime, bytes) VALUES (?, ?, ?)").bind(id, mime, bytes),
    env.DB.prepare(
      `INSERT INTO items (id, kind, finish, x, y, w, ratio, rot, name, insta, line, token_hash, from_hash, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${PUBLIC}`,
    ).bind(id, kind, finish, x, y, w, ratio, rot, credit.name, credit.insta, credit.line, await sha256(token), from, at),
  ]);
  return ok({ item: added.results[0], token });
}

async function change(request: Request, env: Env, id: string) {
  const row = await env.DB.prepare("SELECT token_hash FROM items WHERE id = ?").bind(id).first<{ token_hash: string }>();
  if (!row) return fail(404, "이미 떼어진 작업물이에요.");
  if (!(await mayChange(request, env, row.token_hash))) return fail(403, "붙인 사람만 바꾸거나 뗄 수 있어요.");

  if (request.method === "DELETE") {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM items WHERE id = ?").bind(id),
      env.DB.prepare("DELETE FROM pictures WHERE id = ?").bind(id),
    ]);
    return ok({ done: true });
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown> | null;
  const credit = readCredit((k) => body?.[k]);
  if ("error" in credit) return fail(400, credit.error!);
  const item = await env.DB.prepare(`UPDATE items SET name = ?, insta = ?, line = ? WHERE id = ? RETURNING ${PUBLIC}`)
    .bind(credit.name, credit.insta, credit.line, id)
    .first();
  return ok({ item });
}

async function picture(env: Env, id: string) {
  const p = await env.DB.prepare("SELECT mime, bytes FROM pictures WHERE id = ?")
    .bind(id)
    .first<{ mime: string; bytes: number[] }>();
  if (!p) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(p.bytes), {
    headers: {
      "content-type": p.mime,
      // Pieces can be taken down, so copies expire within the hour.
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
    },
  });
}

async function route(request: Request, env: Env) {
  const { pathname } = new URL(request.url);
  const m = request.method;
  const image = pathname.match(/^\/api\/image\/([0-9a-f-]{36})$/);
  const item = pathname.match(/^\/api\/items\/([0-9a-f-]{36})$/);
  if (m !== "GET" && !fromOurPage(request)) return fail(403, "이 페이지에서만 할 수 있어요.");

  if (pathname === "/api/owner" && m === "POST")
    return (await isOwner(request, env)) ? ok({ owner: true }) : fail(403, "열쇠가 맞지 않아요.");
  await prepare(env);
  if (pathname === "/api/items" && m === "GET") return list(env);
  if (pathname === "/api/items" && m === "POST") return stick(request, env);
  if (image && m === "GET") return picture(env, image[1]);
  if (item && (m === "PATCH" || m === "DELETE")) return change(request, env, item[1]);
  return fail(404, "없는 주소예요.");
}

export default {
  async fetch(request: Request, env: Env) {
    try {
      return await route(request, env);
    } catch (e) {
      console.error(e);
      return fail(500, "벽에 문제가 생겼어요. 잠시 뒤 다시 해주세요.");
    }
  },
};
