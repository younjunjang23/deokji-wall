var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker/rules.ts
var MAX_BYTES = 95e4;
var fail = /* @__PURE__ */ __name((status, message) => Response.json({ error: message }, { status, headers: { "cache-control": "no-store" } }), "fail");
var ok = /* @__PURE__ */ __name((body) => Response.json(body, { headers: { "cache-control": "no-store" } }), "ok");
async function sha256(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(sha256, "sha256");
function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
__name(same, "same");
var fromOurPage = /* @__PURE__ */ __name((r) => r.headers.get("x-wall") === "1", "fromOurPage");
async function isOwner(r, env) {
  const key = r.headers.get("x-owner-key");
  return !!key && same(await sha256(key), env.OWNER_KEY_SHA256);
}
__name(isOwner, "isOwner");
async function mayChange(r, env, tokenHash) {
  const token = r.headers.get("x-item-token");
  if (token && same(await sha256(token), tokenHash)) return true;
  return isOwner(r, env);
}
__name(mayChange, "mayChange");
function sniff(b) {
  if (b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71) return "image/png";
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
  const at = /* @__PURE__ */ __name((i, s) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0)), "at");
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  return null;
}
__name(sniff, "sniff");
var clean = /* @__PURE__ */ __name((v) => String(v ?? "").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ").trim(), "clean");
function readCredit(g) {
  const name = clean(g("name"));
  const line = clean(g("line"));
  const insta = clean(g("insta")).replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?#].*$/, "").replace(/^@/, "");
  if (!name) return { error: "\uC774\uB984\uC744 \uC801\uC5B4\uC8FC\uC138\uC694." };
  if ([...name].length > 24) return { error: "\uC774\uB984\uC740 24\uC790\uAE4C\uC9C0 \uC4F8 \uC218 \uC788\uC5B4\uC694." };
  if ([...line].length > 60) return { error: "\uD558\uACE0 \uC2F6\uC740 \uB9D0\uC740 60\uC790\uAE4C\uC9C0 \uC4F8 \uC218 \uC788\uC5B4\uC694." };
  if (insta && !/^[A-Za-z0-9._]{1,30}$/.test(insta))
    return { error: "\uC778\uC2A4\uD0C0\uADF8\uB7A8 \uC544\uC774\uB514\uB294 \uC601\uBB38, \uC22B\uC790, \uB9C8\uCE68\uD45C, \uBC11\uC904\uB9CC \uC4F8 \uC218 \uC788\uC5B4\uC694." };
  return { name, line, insta };
}
__name(readCredit, "readCredit");
function num(v, lo, hi) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
}
__name(num, "num");
var PUBLIC = "seq, id, kind, finish, x, y, w, ratio, rot, name, insta, line, at";

// worker/index.ts
var TABLES = [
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
  "CREATE TABLE IF NOT EXISTS pictures (id TEXT PRIMARY KEY, mime TEXT NOT NULL, bytes BLOB NOT NULL)"
];
var ready;
function prepare(env) {
  ready ??= env.DB.batch(TABLES.map((t) => env.DB.prepare(t))).catch((e) => {
    ready = void 0;
    throw e;
  });
  return ready;
}
__name(prepare, "prepare");
async function list(env) {
  const { results } = await env.DB.prepare(`SELECT ${PUBLIC} FROM items ORDER BY seq DESC LIMIT 1500`).all();
  return ok({ items: results.reverse() });
}
__name(list, "list");
async function stick(request, env) {
  const tooBig = "\uC774\uBBF8\uC9C0\uAC00 \uB108\uBB34 \uCEE4\uC694. \uB354 \uC791\uC740 \uD30C\uC77C\uB85C \uACE8\uB77C\uC8FC\uC138\uC694.";
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES + 2e4) return fail(413, tooBig);
  const f = await request.formData().catch(() => null);
  const file = f?.get("image");
  if (!f || !file || typeof file === "string") return fail(400, "\uC774\uBBF8\uC9C0\uB97C \uACE8\uB77C\uC8FC\uC138\uC694.");
  if (file.size > MAX_BYTES) return fail(413, tooBig);
  const kind = f.get("kind") === "sticker" ? "sticker" : "poster";
  const finish = kind === "sticker" ? "cut" : f.get("finish") === "paste" ? "paste" : "tape";
  const x = num(f.get("x"), 0, 6e4);
  const y = num(f.get("y"), 0, 1400);
  const w = num(f.get("w"), 40, 1100);
  const ratio = num(f.get("ratio"), 0.1, 10);
  const rot = num(f.get("rot"), -180, 180);
  if (x === null || y === null || w === null || ratio === null || rot === null)
    return fail(400, "\uBD99\uC77C \uC790\uB9AC\uB97C \uB2E4\uC2DC \uC7A1\uC544\uC8FC\uC138\uC694.");
  const credit = readCredit((k) => f.get(k));
  if ("error" in credit) return fail(400, credit.error);
  const bytes = await file.arrayBuffer();
  const mime = sniff(new Uint8Array(bytes));
  if (!mime) return fail(415, "PNG, JPG, WebP \uC774\uBBF8\uC9C0\uB9CC \uBD99\uC77C \uC218 \uC788\uC5B4\uC694.");
  const at = Date.now();
  const day = new Date(at).toISOString().slice(0, 10);
  const ip = request.headers.get("cf-connecting-ip");
  const from = ip ? (await sha256(`${day}|${ip}`)).slice(0, 24) : "";
  if (from) {
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM items WHERE from_hash = ? AND at > ?").bind(from, at - 6e5).first();
    if ((n?.n ?? 0) >= 40) return fail(429, "\uC9E7\uC740 \uC2DC\uAC04\uC5D0 \uB108\uBB34 \uB9CE\uC774 \uBD99\uC600\uC5B4\uC694. 10\uBD84\uCBE4 \uB4A4\uC5D0 \uB2E4\uC2DC \uBD99\uC5EC\uC8FC\uC138\uC694.");
  }
  const id = crypto.randomUUID();
  const token = crypto.randomUUID() + crypto.randomUUID();
  const [, added] = await env.DB.batch([
    env.DB.prepare("INSERT INTO pictures (id, mime, bytes) VALUES (?, ?, ?)").bind(id, mime, bytes),
    env.DB.prepare(
      `INSERT INTO items (id, kind, finish, x, y, w, ratio, rot, name, insta, line, token_hash, from_hash, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${PUBLIC}`
    ).bind(id, kind, finish, x, y, w, ratio, rot, credit.name, credit.insta, credit.line, await sha256(token), from, at)
  ]);
  return ok({ item: added.results[0], token });
}
__name(stick, "stick");
async function change(request, env, id) {
  const row = await env.DB.prepare("SELECT token_hash FROM items WHERE id = ?").bind(id).first();
  if (!row) return fail(404, "\uC774\uBBF8 \uB5BC\uC5B4\uC9C4 \uC791\uC5C5\uBB3C\uC774\uC5D0\uC694.");
  if (!await mayChange(request, env, row.token_hash)) return fail(403, "\uBD99\uC778 \uC0AC\uB78C\uB9CC \uBC14\uAFB8\uAC70\uB098 \uB5C4 \uC218 \uC788\uC5B4\uC694.");
  if (request.method === "DELETE") {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM items WHERE id = ?").bind(id),
      env.DB.prepare("DELETE FROM pictures WHERE id = ?").bind(id)
    ]);
    return ok({ done: true });
  }
  const body = await request.json().catch(() => ({}));
  const credit = readCredit((k) => body?.[k]);
  if ("error" in credit) return fail(400, credit.error);
  const item = await env.DB.prepare(`UPDATE items SET name = ?, insta = ?, line = ? WHERE id = ? RETURNING ${PUBLIC}`).bind(credit.name, credit.insta, credit.line, id).first();
  return ok({ item });
}
__name(change, "change");
async function picture(env, id) {
  const p = await env.DB.prepare("SELECT mime, bytes FROM pictures WHERE id = ?").bind(id).first();
  if (!p) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(p.bytes), {
    headers: {
      "content-type": p.mime,
      // Pieces can be taken down, so copies expire within the hour.
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff"
    }
  });
}
__name(picture, "picture");
async function route(request, env) {
  const { pathname } = new URL(request.url);
  const m = request.method;
  const image = pathname.match(/^\/api\/image\/([0-9a-f-]{36})$/);
  const item = pathname.match(/^\/api\/items\/([0-9a-f-]{36})$/);
  if (m !== "GET" && !fromOurPage(request)) return fail(403, "\uC774 \uD398\uC774\uC9C0\uC5D0\uC11C\uB9CC \uD560 \uC218 \uC788\uC5B4\uC694.");
  if (pathname === "/api/owner" && m === "POST")
    return await isOwner(request, env) ? ok({ owner: true }) : fail(403, "\uC5F4\uC1E0\uAC00 \uB9DE\uC9C0 \uC54A\uC544\uC694.");
  await prepare(env);
  if (pathname === "/api/items" && m === "GET") return list(env);
  if (pathname === "/api/items" && m === "POST") return stick(request, env);
  if (image && m === "GET") return picture(env, image[1]);
  if (item && (m === "PATCH" || m === "DELETE")) return change(request, env, item[1]);
  return fail(404, "\uC5C6\uB294 \uC8FC\uC18C\uC608\uC694.");
}
__name(route, "route");
var worker_default = {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch (e) {
      console.error(e);
      return fail(500, "\uBCBD\uC5D0 \uBB38\uC81C\uAC00 \uC0DD\uACBC\uC5B4\uC694. \uC7A0\uC2DC \uB4A4 \uB2E4\uC2DC \uD574\uC8FC\uC138\uC694.");
    }
  }
};

// node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-ZU22vf/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-ZU22vf/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
