// GitHub Pages has no server, so every piece lives in this browser's IndexedDB.
export type Item = {
  seq: number; id: string; kind: "poster" | "sticker"; finish: "tape" | "paste" | "cut";
  x: number; y: number; w: number; ratio: number; rot: number;
  name: string; insta: string; line: string; at: number;
};
export type Credit = { name: string; insta: string; line: string };
type Row = Omit<Item, "seq"> & { seq?: number; picture: Blob };

export function keep<T>(key: string, value: T) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}
export function kept<T>(key: string, other: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? other; } catch { return other; }
}

const done = <T,>(r: IDBRequest<T>) =>
  new Promise<T>((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });

let opened: Promise<IDBDatabase> | undefined;
function db() {
  opened ??= new Promise<IDBDatabase>((yes, no) => {
    const r = indexedDB.open("deokji-wall", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("items", { keyPath: "seq", autoIncrement: true }).createIndex("id", "id", { unique: true });
    };
    r.onsuccess = () => yes(r.result);
    r.onerror = () => no(r.error);
  }).catch((e) => { opened = undefined; throw e; });
  return opened;
}

// Waits for the whole transaction, so a piece shown as stuck is really on disk.
async function work<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => Promise<T>): Promise<T> {
  const t = (await db()).transaction("items", mode);
  const end = new Promise<void>((yes, no) => {
    t.oncomplete = () => yes();
    t.onabort = t.onerror = () => no(t.error);
  });
  const [out] = await Promise.all([run(t.objectStore("items")), end]);
  return out;
}

const urls = new Map<string, string>();
export const urlOf = (id: string) => urls.get(id) ?? "";
function show({ picture, ...item }: Row): Item {
  if (!urls.has(item.id)) urls.set(item.id, URL.createObjectURL(picture));
  return item as Item;
}

function check(c: Credit): Credit {
  const name = c.name.trim();
  const line = c.line.trim();
  const insta = c.insta.trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/[/?#].*$/, "")
    .replace(/^@/, "");
  if (!name) throw new Error("이름을 적어주세요.");
  if (insta && !/^[A-Za-z0-9._]{1,30}$/.test(insta))
    throw new Error("인스타그램 아이디는 영문, 숫자, 마침표, 밑줄만 쓸 수 있어요.");
  return { name, insta, line };
}

export const list = () => work("readonly", (s) => done(s.getAll() as IDBRequest<Row[]>)).then((r) => r.map(show));

export async function stick(piece: Omit<Item, "seq" | "id" | "at" | keyof Credit>, credit: Credit, picture: Blob): Promise<Item> {
  const row: Row = { ...piece, ...check(credit), id: crypto.randomUUID(), at: Date.now(), picture };
  try {
    row.seq = (await work("readwrite", (s) => done(s.add(row)))) as number;
  } catch (e) {
    throw new Error((e as Error)?.name === "QuotaExceededError"
      ? "이 브라우저의 저장 공간이 가득 찼어요. 몇 개를 떼고 다시 붙여주세요."
      : "이 브라우저에 저장하지 못했어요. 시크릿 창이라면 일반 창에서 열어주세요.");
  }
  // Asks the browser not to clear the wall when it runs low on space.
  void navigator.storage?.persist?.().catch(() => false);
  return show(row);
}

const find = async (s: IDBObjectStore, id: string) => {
  const row = await done(s.index("id").get(id) as IDBRequest<Row | undefined>);
  if (!row) throw new Error("이미 떼어진 작업물이에요.");
  return row;
};
export function amend(id: string, c: Credit): Promise<Item> {
  const credit = check(c);
  return work("readwrite", async (s) => {
    const row = { ...(await find(s, id)), ...credit };
    await done(s.put(row));
    return show(row);
  });
}
export async function peel(id: string) {
  await work("readwrite", async (s) => { await done(s.delete((await find(s, id)).seq!)); });
  URL.revokeObjectURL(urlOf(id));
  urls.delete(id);
}
