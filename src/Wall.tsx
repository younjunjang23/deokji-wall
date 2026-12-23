import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as PE, type ReactNode } from "react";
import { SAMPLES, SAMPLES_UNTIL, type Sample } from "./samples";
import { open, posterPrint, stickerPrint, type Cut, type Print, type Source } from "./image";
import { amend, claim, keep, kept, list, peel, stick, type Credit, type Item } from "./net";

const H = 1400;
const NOBODY: Credit = { name: "", insta: "", line: "" };
const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const turn = (r: number) => ((((r + 180) % 360) + 360) % 360) - 180;

type Draft = {
  kind: "poster" | "sticker"; source: Source; print: Print;
  finish: "tape" | "paste"; cut: Cut; drop: boolean;
  x: number; y: number; w: number; rot: number; again: boolean;
};
type Cam = { x: number; y: number; z: number };
type Note = { text: string; action?: { label: string; run: () => void }; bad?: boolean };

function Piece({ kind, finish, seed, children }: { kind: string; finish: string; seed: number; children: ReactNode }) {
  return (
    <span className={`piece ${kind} ${finish} v${seed % 4}`}>
      {children}
      {finish === "tape" && <><i className="t1" /><i className="t2" /></>}
    </span>
  );
}
const place = (p: { x: number; y: number; w: number; ratio: number; rot: number }): CSSProperties => ({
  left: p.x - p.w / 2, top: p.y - (p.w * p.ratio) / 2, width: p.w, height: p.w * p.ratio, rotate: `${p.rot}deg`,
});

function CreditFields({ start }: { start: Credit }) {
  return (
    <>
      <label htmlFor="f-name">이름</label>
      <input id="f-name" name="name" defaultValue={start.name} maxLength={24} required autoComplete="nickname" />
      <label htmlFor="f-insta">인스타그램 <small>안 써도 돼요</small></label>
      <div className="at"><span aria-hidden="true">@</span>
        <input id="f-insta" name="insta" defaultValue={start.insta} maxLength={80} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" />
      </div>
      <label htmlFor="f-line">하고 싶은 말 한 줄 <small>안 써도 돼요</small></label>
      <input id="f-line" name="line" defaultValue={start.line} maxLength={60} autoComplete="off" />
    </>
  );
}
const credit = (e: FormEvent<HTMLFormElement>): Credit => {
  const f = new FormData(e.currentTarget);
  return { name: String(f.get("name")).trim(), insta: String(f.get("insta")).trim(), line: String(f.get("line")).trim() };
};

function Dialog({ label, onClose, className, children }: { label: string; onClose: () => void; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={label} className={className}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {children}
    </dialog>
  );
}

export function Wall() {
  const [items, setItems] = useState<Item[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "down">("loading");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [signing, setSigning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [seen, setSeen] = useState<Item | Sample | null>(null);
  const [editing, setEditing] = useState(false);
  const [sure, setSure] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [fresh, setFresh] = useState("");
  const [mine, setMine] = useState<Record<string, string>>({});
  const [owner, setOwner] = useState(false);
  const [me, setMe] = useState<Credit>(NOBODY);
  const [up, setUp] = useState(false);

  const view = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const cam = useRef<Cam>({ x: 0, y: 0, z: 0.6 });
  const draftRef = useRef<Draft | null>(null);
  draftRef.current = draft;
  const pick = useRef<HTMLInputElement>(null);
  const picking = useRef<"poster" | "sticker">("poster");
  const job = useRef(0);

  const samples = items.length < SAMPLES_UNTIL ? SAMPLES : [];
  const W = useMemo(() => {
    let r = 1900;
    for (const i of items) r = Math.max(r, i.x + i.w / 2);
    return Math.min(60000, Math.ceil((r + 900) / 960) * 960);
  }, [items]);
  const wide = useRef(W);
  wide.current = W;

  // ---------- moving along the wall
  const move = useCallback((to: Partial<Cam>, holdDraft = true) => {
    const v = view.current, el = world.current;
    if (!v || !el) return;
    const was = cam.current, vw = v.clientWidth, vh = v.clientHeight;
    const z = clamp(to.z ?? was.z, Math.max(vh / H, vw / wide.current), 2.4);
    const next = {
      z,
      x: clamp(to.x ?? was.x, 0, Math.max(0, wide.current - vw / z)),
      y: clamp(to.y ?? was.y, 0, Math.max(0, H - vh / z)),
    };
    cam.current = next;
    el.style.transform = `scale(${z}) translate(${-next.x}px, ${-next.y}px)`;
    el.style.setProperty("--inv", String(1 / z));
    const d = draftRef.current;
    if (d && holdDraft && (was.x !== next.x || was.y !== next.y || was.z !== z)) {
      // The held piece stays in the hand while the wall slides behind it.
      const x = clamp(next.x + ((d.x - was.x) * was.z) / z, 0, wide.current);
      const y = clamp(next.y + ((d.y - was.y) * was.z) / z, 0, H);
      setDraft((c) => (c ? { ...c, x, y } : c));
      draftRef.current = { ...d, x, y };
    }
  }, []);
  const zoomAt = useCallback((f: number, cx?: number, cy?: number) => {
    const v = view.current!;
    const px = cx ?? v.clientWidth / 2, py = cy ?? v.clientHeight / 2, c = cam.current;
    const z = clamp(c.z * f, Math.max(v.clientHeight / H, v.clientWidth / wide.current), 2.4);
    move({ z, x: c.x + px / c.z - px / z, y: c.y + py / c.z - py / z });
  }, [move]);
  const lookAt = useCallback((x: number, y: number) => {
    const v = view.current!, from = { ...cam.current };
    const tx = x - v.clientWidth / from.z / 2, ty = y - v.clientHeight / from.z / 2;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return move({ x: tx, y: ty });
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 650), e = 1 - (1 - k) ** 3;
      move({ x: from.x + (tx - from.x) * e, y: from.y + (ty - from.y) * e });
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [move]);

  useLayout(() => {
    move({ z: 0 });
    setUp(true);
    const v = view.current!;
    let last = v.clientHeight;
    const ro = new ResizeObserver(() => {
      const fitted = Math.abs(cam.current.z - last / H) < 0.01;
      last = v.clientHeight;
      move(fitted ? { z: 0 } : {});
    });
    ro.observe(v);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const k = e.deltaMode ? 30 : 1;
      if (e.ctrlKey || e.metaKey) {
        const b = v.getBoundingClientRect();
        return zoomAt(Math.exp(-e.deltaY * k * 0.006), e.clientX - b.left, e.clientY - b.top);
      }
      const c = cam.current, tall = H * c.z > v.clientHeight + 2;
      // At full height there is nowhere to go up or down, so the wheel walks along the wall.
      move({ x: c.x + (e.deltaX + (tall ? 0 : e.deltaY)) * k / c.z, y: c.y + (tall ? e.deltaY * k / c.z : 0) });
    };
    v.addEventListener("wheel", wheel, { passive: false });
    return () => { ro.disconnect(); v.removeEventListener("wheel", wheel); };
  }, [move, zoomAt]);
  useEffect(() => { move({}); }, [W, move]);

  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const dragged = useRef(false);
  const fling = useRef({ vx: 0, vy: 0, t: 0, raf: 0 });
  const down = (e: PE) => {
    if (e.button) return;
    cancelAnimationFrame(fling.current.raf);
    fling.current = { vx: 0, vy: 0, t: e.timeStamp, raf: 0 };
    if (!fingers.current.size) dragged.current = false;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const drag = (e: PE) => {
    const f = fingers.current, was = f.get(e.pointerId);
    if (!was) return;
    const now = { x: e.clientX, y: e.clientY };
    const dx = now.x - was.x, dy = now.y - was.y;
    if (!dragged.current && Math.hypot(dx, dy) < 6 && f.size === 1) return;
    if (!dragged.current) { dragged.current = true; view.current!.setPointerCapture(e.pointerId); }
    const c = cam.current;
    if (f.size === 1) {
      move({ x: c.x - dx / c.z, y: c.y - dy / c.z });
      const dt = Math.max(1, e.timeStamp - fling.current.t);
      Object.assign(fling.current, { vx: dx / dt, vy: dy / dt, t: e.timeStamp });
    } else {
      const other = [...f].find(([id]) => id !== e.pointerId)![1];
      const b = view.current!.getBoundingClientRect();
      const before = Math.hypot(was.x - other.x, was.y - other.y), after = Math.hypot(now.x - other.x, now.y - other.y);
      move({ x: c.x - dx / 2 / c.z, y: c.y - dy / 2 / c.z });
      if (before > 0) zoomAt(after / before, (now.x + other.x) / 2 - b.left, (now.y + other.y) / 2 - b.top);
    }
    f.set(e.pointerId, now);
  };
  const lift = (e: PE) => {
    if (!fingers.current.delete(e.pointerId) || fingers.current.size) return;
    const s = fling.current;
    if (!dragged.current || e.timeStamp - s.t > 60 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let t = performance.now();
    const glide = (n: number) => {
      const dt = Math.min(40, n - t); t = n;
      s.vx *= 0.995 ** dt; s.vy *= 0.995 ** dt;
      const c = cam.current;
      move({ x: c.x - (s.vx * dt) / c.z, y: c.y - (s.vy * dt) / c.z });
      if (Math.hypot(s.vx, s.vy) > 0.02) s.raf = requestAnimationFrame(glide);
    };
    s.raf = requestAnimationFrame(glide);
  };

  // ---------- what is on the wall
  const pull = useCallback(async () => {
    try {
      const next = await list();
      setItems((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
      setState("ready");
      return next;
    } catch {
      setState((s) => (s === "ready" ? s : "down"));
      return null;
    }
  }, []);
  useEffect(() => {
    setMine(kept("wall.mine", {}));
    setMe(kept("wall.me", NOBODY));
    setOwner(!!kept("wall.owner", ""));
    void pull();
    const t = setInterval(() => { if (!document.hidden) void pull(); }, 12000);
    const key = location.hash.match(/^#owner=(.+)$/)?.[1];
    if (key) {
      history.replaceState(null, "", location.pathname);
      claim(key).then(
        () => { keep("wall.owner", key); setOwner(true); setNote({ text: "벽 관리자로 들어왔어요. 어떤 작업물이든 눌러서 뗄 수 있어요." }); },
        (e: Error) => setNote({ text: e.message, bad: true }),
      );
    }
    return () => clearInterval(t);
  }, [pull]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.action ? 9000 : 6000);
    return () => clearTimeout(t);
  }, [note]);

  // ---------- picking up a piece
  const takeUp = useCallback(async (file: File, kind?: "poster" | "sticker") => {
    const n = ++job.current;
    setBusy(true);
    setNote(null);
    try {
      const source = await open(file);
      const k = kind ?? (source.clear ? "sticker" : "poster");
      const print = k === "poster" ? await posterPrint(source) : await stickerPrint(source, "die", false);
      if (n !== job.current) return;
      const v = view.current!, c = cam.current;
      const room = Math.min(v.clientWidth * 0.62, ((v.clientHeight - 250) * 0.8) / print.ratio) / c.z;
      const w = clamp(Math.min(room, k === "poster" ? 400 / Math.sqrt(Math.max(1, print.ratio / 1.42)) : 230 / Math.sqrt(print.ratio)), 60, 1000);
      setDraft({
        kind: k, source, print, finish: "tape", cut: "die", drop: false, again: false,
        x: c.x + v.clientWidth / 2 / c.z, y: c.y + (v.clientHeight - 190) / 2 / c.z, w,
        rot: Math.round((Math.random() * 2 - 1) * (k === "poster" ? 4 : 14)),
      });
    } catch (e) {
      setNote({ text: (e as Error).message, bad: true });
    } finally {
      if (n === job.current) setBusy(false);
    }
  }, []);
  const choose = (kind: "poster" | "sticker") => {
    picking.current = kind;
    pick.current!.value = "";
    pick.current!.click();
  };
  const recut = async (cut: Cut, drop: boolean) => {
    const d = draftRef.current;
    if (!d) return;
    setDraft({ ...d, cut, drop });
    const n = ++job.current;
    try {
      const print = await stickerPrint(d.source, cut, drop);
      if (n === job.current) setDraft((c) => (c ? { ...c, print } : c));
    } catch (e) {
      setNote({ text: (e as Error).message, bad: true });
    }
  };
  const letGo = () => { job.current++; setDraft(null); setSigning(false); setFormError(""); };

  const grab = (e: PE) => {
    if (e.button || !draft) return;
    e.stopPropagation();
    const el = e.currentTarget as HTMLElement, z = cam.current.z;
    const from = { px: e.clientX, py: e.clientY, x: draft.x, y: draft.y };
    el.setPointerCapture(e.pointerId);
    const go = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      const x = clamp(from.x + (m.clientX - from.px) / z, 0, wide.current), y = clamp(from.y + (m.clientY - from.py) / z, 0, H);
      setDraft((c) => c && { ...c, x, y });
    };
    const end = () => { el.removeEventListener("pointermove", go); };
    el.addEventListener("pointermove", go);
    el.addEventListener("pointerup", end, { once: true });
    el.addEventListener("pointercancel", end, { once: true });
  };
  const twist = (e: PE) => {
    if (e.button || !draft) return;
    e.stopPropagation();
    const el = e.currentTarget as HTMLElement, z = cam.current.z, b = view.current!.getBoundingClientRect();
    const cx = b.left + (draft.x - cam.current.x) * z, cy = b.top + (draft.y - cam.current.y) * z;
    const at = (m: { clientX: number; clientY: number }) => ({ a: Math.atan2(m.clientY - cy, m.clientX - cx), r: Math.max(8, Math.hypot(m.clientX - cx, m.clientY - cy)) });
    const a0 = at(e), { w, rot } = draft;
    el.setPointerCapture(e.pointerId);
    const go = (m: PointerEvent) => {
      const n = at(m);
      setDraft((c) => c && { ...c, w: clamp((w * n.r) / a0.r, 60, 1000), rot: Math.round(turn(rot + ((n.a - a0.a) * 180) / Math.PI)) });
    };
    const end = () => el.removeEventListener("pointermove", go);
    el.addEventListener("pointermove", go);
    el.addEventListener("pointerup", end, { once: true });
    el.addEventListener("pointercancel", end, { once: true });
  };

  const send = async (c: Credit) => {
    const d = draftRef.current;
    if (!d || busy) return;
    setBusy(true);
    setFormError("");
    const f = new FormData();
    f.set("image", d.print.blob, "piece");
    for (const [k, v] of Object.entries({ kind: d.kind, finish: d.finish, x: d.x, y: d.y, w: d.w, rot: d.rot, ratio: d.print.ratio, ...c })) f.set(k, String(v));
    try {
      const { item, token } = await stick(f);
      const tokens = { ...kept<Record<string, string>>("wall.mine", {}), [item.id]: token };
      keep("wall.mine", tokens);
      setMine(tokens);
      const saved = { name: item.name, insta: item.insta, line: item.line };
      keep("wall.me", saved);
      setMe(saved);
      setItems((o) => (o.some((i) => i.id === item.id) ? o : [...o, item]));
      setState("ready");
      setFresh(item.id);
      setDraft(null);
      setSigning(false);
      setNote({
        text: "붙였어요.",
        action: d.kind === "sticker" ? {
          label: "한 장 더 붙이기",
          run: () => { setNote(null); setDraft({ ...d, again: true, x: clamp(d.x + d.w * 0.45, 0, wide.current), y: clamp(d.y + d.w * 0.25, 0, H), rot: Math.round((Math.random() * 2 - 1) * 24) }); },
        } : undefined,
      });
    } catch (e) {
      const m = (e as Error).message;
      if (signing) setFormError(m); else setNote({ text: m, bad: true });
    } finally {
      setBusy(false);
    }
  };

  const shut = () => { setSeen(null); setEditing(false); setSure(false); setFormError(""); };
  const change = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!seen || busy) return;
    const c = credit(e);
    setBusy(true); setFormError("");
    try {
      const { item } = await amend(seen.id, c);
      setItems((o) => o.map((i) => (i.id === item.id ? item : i)));
      setSeen(item);
      setEditing(false);
    } catch (x) { setFormError((x as Error).message); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!seen || busy) return;
    setBusy(true); setFormError("");
    try {
      await peel(seen.id);
      setItems((o) => o.filter((i) => i.id !== seen.id));
      shut();
      setNote({ text: "뗐어요." });
    } catch (x) { setFormError((x as Error).message); } finally { setBusy(false); }
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]") || (e.target as HTMLElement).closest?.("input")) return;
      const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (s) {
        e.preventDefault();
        if (draftRef.current) setDraft((c) => c && { ...c, x: clamp(c.x + s[0] * 12, 0, wide.current), y: clamp(c.y + s[1] * 12, 0, H) });
        else move({ x: cam.current.x + s[0] * 160, y: cam.current.y + s[1] * 160 });
      } else if (e.key === "Escape" && draftRef.current) letGo();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [move]);

  const tap = (p: Item | Sample) => { if (!dragged.current && !draftRef.current) setSeen(p); };
  const focusIn = (p: { x: number; y: number }, el: HTMLElement) => { if (el.matches(":focus-visible")) lookAt(p.x, p.y); };
  const newest = items[items.length - 1];
  const real = seen && "seq" in seen ? seen : null;
  const canChange = !!real && (!!mine[real.id] || owner);

  return (
    <main>
      <div ref={view} className={`view${up ? " up" : ""}${draft ? " holding" : ""}`}
        onPointerDown={down} onPointerMove={drag} onPointerUp={lift} onPointerCancel={lift}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && !busy) void takeUp(f); }}>
        <div ref={world} className="world" style={{ width: W, height: H }}>
          <h1><span>덕지</span><span>덕지</span></h1>
          <div className="plate">
            <b>벽보 부착 환영</b>
            <p>디자이너라면 누구나 작업물을 붙일 수 있는 벽입니다. 남의 것 위에 겹쳐 붙여도 됩니다. 붙은 작업물을 누르면 만든 사람을 볼 수 있습니다.</p>
          </div>
          <span className="scrap s1" /><span className="scrap s2" /><span className="scrap s3" /><span className="scrap s4" />
          {samples.map((p, i) => (
            <button key={p.id} type="button" className="spot" style={place(p)} aria-label={`예시 작업물: ${p.title}`}
              tabIndex={draft ? -1 : 0} onClick={() => tap(p)} onFocus={(e) => focusIn(p, e.currentTarget)}>
              <Piece kind={p.kind} finish={p.finish} seed={i}>{p.art}</Piece>
            </button>
          ))}
          {items.map((p) => (
            <button key={p.id} type="button" className={`spot${p.id === fresh ? " fresh" : ""}`} style={place(p)}
              aria-label={`${p.name}의 ${p.kind === "poster" ? "포스터" : "스티커"}`} tabIndex={draft ? -1 : 0}
              onClick={() => tap(p)} onFocus={(e) => focusIn(p, e.currentTarget)}>
              <Piece kind={p.kind} finish={p.finish} seed={p.seq}><img src={`/api/image/${p.id}`} alt="" loading="lazy" decoding="async" draggable={false} /></Piece>
            </button>
          ))}
          {draft && (
            <div className="spot draft" style={place({ ...draft, ratio: draft.print.ratio })} onPointerDown={grab}>
              <Piece kind={draft.kind} finish={draft.kind === "poster" ? draft.finish : "cut"} seed={1}>
                <img src={draft.print.url} alt="지금 들고 있는 작업물" draggable={false} />
              </Piece>
              <span className="grip" onPointerDown={twist} title="끌어서 크기와 기울기 바꾸기">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M10 7h7v7M7 10v7h7" /></svg>
              </span>
            </div>
          )}
        </div>
      </div>

      <input ref={pick} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" aria-label="작업물 이미지"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void takeUp(f, picking.current); }} />

      {!draft && (
        <nav className="dock" aria-label="붙이기">
          <button type="button" className="b-poster" disabled={busy} onClick={() => choose("poster")}>포스터 붙이기</button>
          <button type="button" className="b-sticker" disabled={busy} onClick={() => choose("sticker")}>스티커 붙이기</button>
        </nav>
      )}
      <div className="zoom">
        {newest && !draft && <button type="button" className="new" onClick={() => lookAt(newest.x, newest.y)}>최근 작업물</button>}
        <button type="button" aria-label="멀리 보기" onClick={() => zoomAt(1 / 1.35)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button>
        <button type="button" aria-label="가까이 보기" onClick={() => zoomAt(1.35)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg></button>
      </div>

      {draft && (
        <section className="tools" aria-label="붙이기 전에 맞추기">
          <div className="choices" role="group" aria-label={draft.kind === "poster" ? "붙이는 방법" : "스티커 모양"}>
            {draft.kind === "poster"
              ? ([["tape", "테이프"], ["paste", "풀칠"]] as const).map(([v, l]) => (
                <button key={v} type="button" aria-pressed={draft.finish === v} onClick={() => setDraft({ ...draft, finish: v })}>{l}</button>))
              : ([["die", "흰 테두리"], ["round", "동그랗게"], ["raw", "그대로"]] as const).map(([v, l]) => (
                <button key={v} type="button" aria-pressed={draft.cut === v} onClick={() => void recut(v, draft.drop)}>{l}</button>))}
            {draft.kind === "sticker" && !draft.source.clear && (
              <button type="button" aria-pressed={draft.drop} onClick={() => void recut(draft.cut, !draft.drop)}>배경 지우기</button>
            )}
          </div>
          <label>크기<input type="range" min={60} max={1000} value={draft.w} onChange={(e) => setDraft({ ...draft, w: +e.target.value })} /></label>
          <label>기울기<input type="range" min={-180} max={180} value={draft.rot} onChange={(e) => setDraft({ ...draft, rot: +e.target.value })} /></label>
          <div className="go">
            <button type="button" className="plain" onClick={letGo}>내려놓기</button>
            <button type="button" className="main" disabled={busy} onClick={() => (draft.again && me.name ? void send(me) : setSigning(true))}>
              {busy ? "붙이는 중" : "여기에 붙이기"}
            </button>
          </div>
        </section>
      )}

      {draft && signing && (
        <Dialog label="누구의 작업물인지 적기" className="sign" onClose={() => { if (!busy) { setSigning(false); setFormError(""); } }}>
          <form onSubmit={(e) => { e.preventDefault(); void send(credit(e)); }}>
            <h2>누구의 작업물인가요?</h2>
            <CreditFields start={me} />
            {formError && <p role="alert" className="bad">{formError}</p>}
            <div className="go">
              <button type="button" className="plain" disabled={busy} onClick={() => setSigning(false)}>자리 다시 잡기</button>
              <button type="submit" className="main" disabled={busy}>{busy ? "붙이는 중" : "붙이기"}</button>
            </div>
          </form>
        </Dialog>
      )}

      {seen && (
        <Dialog label={real ? `${real.name}의 작업물` : "예시 작업물"} className="look" onClose={shut}>
          <div className="work" style={{ "--r": 1 / seen.ratio } as CSSProperties}>
            {"art" in seen ? seen.art : <img src={`/api/image/${seen.id}`} alt={`${seen.name}의 작업물`} />}
          </div>
          <div className="card">
            {editing && real ? (
              <form onSubmit={(e) => void change(e)}>
                <CreditFields start={real} />
                {formError && <p role="alert" className="bad">{formError}</p>}
                <div className="go">
                  <button type="button" className="plain" onClick={() => { setEditing(false); setFormError(""); }}>그만두기</button>
                  <button type="submit" className="main" disabled={busy}>고치기</button>
                </div>
              </form>
            ) : (
              <>
                <h2>{real ? real.name : "title" in seen ? seen.title : ""}</h2>
                {real?.insta && <a href={`https://www.instagram.com/${encodeURIComponent(real.insta)}/`} target="_blank" rel="noopener noreferrer nofollow">@{real.insta}</a>}
                {real?.line && <p className="line">{real.line}</p>}
                {real ? <time dateTime={new Date(real.at).toISOString()}>{new Intl.DateTimeFormat("ko-KR", { dateStyle: "long" }).format(real.at)}에 붙임</time>
                  : <p>벽이 비어 보이지 않게 붙여둔 예시입니다. 진짜 작업물이 {SAMPLES_UNTIL}개 모이면 사라집니다.</p>}
                {formError && <p role="alert" className="bad">{formError}</p>}
                {canChange && (sure ? (
                  <div className="go">
                    <button type="button" className="plain" onClick={() => setSure(false)}>그대로 두기</button>
                    <button type="button" className="main red" disabled={busy} onClick={() => void remove()}>완전히 떼기</button>
                  </div>
                ) : (
                  <div className="go">
                    <button type="button" className="plain" onClick={() => setSure(true)}>떼기</button>
                    <button type="button" className="plain" onClick={() => setEditing(true)}>정보 고치기</button>
                  </div>
                ))}
              </>
            )}
          </div>
          <button type="button" className="close" aria-label="닫기" onClick={shut}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
        </Dialog>
      )}

      <div className="notes" role="status">
        {note ? (
          <p className={note.bad ? "bad" : ""}>{note.text}{note.action && <button type="button" onClick={note.action.run}>{note.action.label}</button>}</p>
        ) : state === "down" ? (
          <p className="bad">붙어 있는 작업물을 불러오지 못했어요.<button type="button" onClick={() => void pull()}>다시 불러오기</button></p>
        ) : busy && !draft && !seen ? <p>이미지를 준비하고 있어요.</p> : null}
      </div>
    </main>
  );
}
