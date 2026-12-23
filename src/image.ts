// Everything here runs in the browser: the chosen picture is shrunk and, for
// stickers, cut out before it is uploaded.
export type Cut = "die" | "raw" | "round";
export type Source = { canvas: HTMLCanvasElement; clear: boolean };
export type Print = { blob: Blob; url: string; ratio: number };

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext("2d", { willReadFrequently: true })!] as const;
}

export async function open(file: File): Promise<Source> {
  if (file.size > 40 * 1024 * 1024) throw new Error("40MB보다 작은 이미지를 골라주세요.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error("이 파일은 열 수 없어요. PNG, JPG, WebP, SVG로 다시 골라주세요.");
    });
    const nw = img.naturalWidth || 800, nh = img.naturalHeight || 800;
    const s = Math.min(file.type === "image/svg+xml" ? 1600 / Math.max(nw, nh) : 1, 1600 / Math.max(nw, nh));
    const [c, g] = canvas(nw * s, nh * s);
    g.drawImage(img, 0, 0, c.width, c.height);
    return { canvas: c, clear: hasClear(c) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function hasClear(c: HTMLCanvasElement) {
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 128) n++;
  return n > d.length / 28 / 100;
}

// Clears the flat backdrop that touches the picture's edge, leaving the same
// colour inside the drawing alone.
function dropBackdrop(src: HTMLCanvasElement) {
  const [c, g] = canvas(src.width, src.height);
  g.drawImage(src, 0, 0);
  const { width: w, height: h } = c;
  const im = g.getImageData(0, 0, w, h), d = im.data;
  const base = [d[0], d[1], d[2]];
  const near = (p: number) =>
    Math.abs(d[p * 4] - base[0]) + Math.abs(d[p * 4 + 1] - base[1]) + Math.abs(d[p * 4 + 2] - base[2]) < 72;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (p: number) => {
    if (!seen[p] && near(p)) { seen[p] = 1; stack.push(p); }
  };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop()!, x = p % w;
    d[p * 4 + 3] = 0;
    if (x) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (p >= w) push(p - w);
    if (p < w * (h - 1)) push(p + w);
  }
  g.putImageData(im, 0, 0);
  return c;
}

function trim(src: HTMLCanvasElement) {
  const { width: w, height: h } = src;
  const d = src.getContext("2d")!.getImageData(0, 0, w, h).data;
  let l = w, t = h, r = -1, b = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 12) {
        if (x < l) l = x;
        if (x > r) r = x;
        if (y < t) t = y;
        b = y;
      }
  if (r < l) return src;
  const [c, g] = canvas(r - l + 1, b - t + 1);
  g.drawImage(src, -l, -t);
  return c;
}

const toBlob = (c: HTMLCanvasElement, type: string, q: number) =>
  new Promise<Blob | null>((done) => c.toBlob(done, type, q));

// The wall stores at most 950 KB per picture (MAX_BYTES in worker/rules.ts).
const ROOM = 900_000;

async function finish(c: HTMLCanvasElement, clear: boolean): Promise<Print> {
  let k = 1;
  for (let turn = 0; turn < 8; turn++) {
    const [out, g] = canvas(c.width * k, c.height * k);
    g.drawImage(c, 0, 0, out.width, out.height);
    let blob = await toBlob(out, "image/webp", 0.88);
    // Safari ignores the WebP request and answers with a PNG.
    if (blob?.type !== "image/webp") blob = await toBlob(out, clear ? "image/png" : "image/jpeg", 0.88);
    if (!blob) break;
    if (blob.size <= ROOM) return { blob, url: URL.createObjectURL(blob), ratio: c.height / c.width };
    k *= Math.min(0.9, Math.sqrt(ROOM / blob.size));
  }
  throw new Error("이미지를 준비하지 못했어요. 다른 파일로 해주세요.");
}

export async function posterPrint(s: Source) {
  const k = Math.min(1, 1300 / Math.max(s.canvas.width, s.canvas.height));
  const [c, g] = canvas(s.canvas.width * k, s.canvas.height * k);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(s.canvas, 0, 0, c.width, c.height);
  return finish(c, false);
}

export async function stickerPrint(s: Source, cut: Cut, drop: boolean) {
  let art = s.canvas;
  if (drop && !s.clear) art = dropBackdrop(art);
  if (cut !== "round") art = trim(art);
  const max = 620;
  let w: number, h: number;
  if (cut === "round") w = h = max;
  else {
    const k = Math.min(1, max / Math.max(art.width, art.height));
    w = art.width * k;
    h = art.height * k;
  }
  const edge = cut === "raw" ? 0 : Math.max(5, Math.max(w, h) * 0.032);
  const pad = Math.ceil(edge + 12);
  const [shape, sg] = canvas(w + pad * 2, h + pad * 2);
  if (cut === "round") {
    sg.beginPath();
    sg.arc(pad + w / 2, pad + h / 2, w / 2, 0, Math.PI * 2);
    sg.fillStyle = "#fff";
    sg.fill();
    sg.clip();
    const k = Math.max(w / art.width, h / art.height);
    sg.drawImage(art, pad + (w - art.width * k) / 2, pad + (h - art.height * k) / 2, art.width * k, art.height * k);
  } else sg.drawImage(art, pad, pad, w, h);

  const [out, og] = canvas(shape.width, shape.height);
  const [flat, fg] = canvas(shape.width, shape.height);
  if (edge) {
    const [white, wg] = canvas(shape.width, shape.height);
    wg.drawImage(shape, 0, 0);
    wg.globalCompositeOperation = "source-in";
    wg.fillStyle = "#fff";
    wg.fillRect(0, 0, white.width, white.height);
    for (const r of [edge, edge / 2])
      for (let i = 0; i < 40; i++)
        fg.drawImage(white, Math.cos((i / 20) * Math.PI) * r, Math.sin((i / 20) * Math.PI) * r);
  }
  fg.drawImage(shape, 0, 0);
  og.shadowColor = "rgba(10,18,24,.42)";
  og.shadowBlur = 6;
  og.shadowOffsetX = 2;
  og.shadowOffsetY = 4;
  og.drawImage(flat, 0, 0);
  return finish(out, true);
}
