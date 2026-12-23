import type { ReactNode } from "react";

// House-made example pieces, so a new wall does not open bare. They always lie
// underneath, and leave once the visitor has stuck enough of their own (see SAMPLES_UNTIL).
export const SAMPLES_UNTIL = 20;

export type Sample = {
  id: string;
  kind: "poster" | "sticker";
  finish: "tape" | "paste" | "cut";
  x: number; y: number; w: number; ratio: number; rot: number;
  title: string;
  art: ReactNode;
};

const D = "'Gasoek One', sans-serif";
const B = "'Gothic A1', sans-serif";
const P = ({ bg, children }: { bg: string; children: ReactNode }) => (
  <svg viewBox="0 0 300 424" aria-hidden="true">
    <rect width="300" height="424" fill={bg} />
    {children}
  </svg>
);
const seeds = [[96, 226, -20], [128, 262, -8], [166, 240, 6], [204, 262, 14], [226, 222, 24], [150, 210, 0], [186, 212, 8], [112, 296, -12], [156, 302, 2], [196, 298, 12]];
const grid = [0, 34, 70, 104, 130, 148, 160, 168, 176, 188, 206, 234, 268, 300];
const rows = Array.from({ length: 14 }, (_, i) => i * 31);

const melon = (
  <P bg="#ffcfd8">
    <path d="M-30 176H330A180 196 0 0 1-30 176Z" fill="#0f7a43" />
    <path d="M-10 176H310A160 174 0 0 1-10 176Z" fill="#d9f0b4" />
    <path d="M6 176H294A144 156 0 0 1 6 176Z" fill="#ef2f3c" />
    {seeds.map(([x, y, r]) => (
      <ellipse key={`${x}${y}`} cx={x} cy={y - 14} rx="4.5" ry="8" fill="#23130f" transform={`rotate(${r} ${x} ${y - 14})`} />
    ))}
    <text x="14" y="132" fontFamily={D} fontSize="142" textLength="272" lengthAdjust="spacingAndGlyphs" fill="#ef2f3c">수박</text>
    <text x="18" y="404" fontFamily={B} fontWeight="800" fontSize="17" fill="#0f7a43">한 통 사면 반은 나눠 먹기</text>
  </P>
);
const hangul = (
  <P bg="#ffd21a">
    <path d="M22 24H190V192H142V72H22Z" fill="#16130c" />
    <path d="M110 214 206 384H150L110 306 70 384H14Z" fill="#16130c" />
    <circle cx="238" cy="260" r="33" fill="none" stroke="#e5311d" strokeWidth="24" />
    <rect x="214" y="24" width="24" height="120" fill="#16130c" />
    <rect x="238" y="72" width="38" height="24" fill="#16130c" />
    <text x="22" y="408" fontFamily={B} fontWeight="800" fontSize="15" fill="#16130c">기역 시옷 이응 아</text>
  </P>
);
const sound = (
  <P bg="#1733c9">
    <g fill="none" stroke="#fff">
      {Array.from({ length: 15 }, (_, i) => (
        <circle key={i} cx={150 + i * 4.5} cy={196 - i * 3} r={8 + i * 13} strokeWidth={9 - i * 0.52} />
      ))}
    </g>
    <circle cx="150" cy="196" r="15" fill="#ff5a36" />
    <rect y="330" width="300" height="94" fill="#1733c9" />
    <text x="16" y="394" fontFamily={D} fontSize="66" fill="#fff">큰 소리</text>
  </P>
);
const chair = (
  <P bg="#e9e4dc">
    <rect y="300" width="300" height="124" fill="#d6cdbf" />
    <path d="M70 372 120 340H262L226 380Z" fill="#b5a996" />
    <path d="M96 66 188 54 196 208 104 222Z" fill="#e5311d" />
    <path d="M104 222 196 208 238 236 140 256Z" fill="#ff6a4d" />
    <path d="M140 256 238 236V248L140 269 104 234V222Z" fill="#a81c0d" />
    <path d="M104 234 113 240V358H104ZM140 269 150 267V380H140ZM228 250 238 248V350H228ZM188 258 196 256V318H188Z" fill="#a81c0d" />
    <text x="18" y="410" fontFamily={B} fontWeight="800" fontSize="19" fill="#2a221a">앉지 말고 보기만 하는 의자</text>
  </P>
);
const night = (
  <P bg="#123b4a">
    <circle cx="206" cy="104" r="58" fill="#ffe89a" />
    <path d="M0 236C60 190 110 214 160 234S260 206 300 226V424H0Z" fill="#1d5a63" />
    <path d="M0 288C70 250 130 300 190 282S270 254 300 270V424H0Z" fill="#0d2c38" />
    <path d="M146 424C152 372 196 352 168 322S186 296 190 284L198 284C200 300 194 312 206 326S232 372 214 424Z" fill="#ffe89a" />
    <path d="M52 300V262M52 262C38 262 34 240 52 222 70 240 66 262 52 262ZM262 292V250M262 250C246 250 242 224 262 206 282 224 278 250 262 250Z" fill="#071c25" stroke="#071c25" strokeWidth="5" />
    <text fontFamily={D} fontSize="54" fill="#fff"><tspan x="22" y="70">밤</tspan><tspan x="22" y="128">산</tspan><tspan x="22" y="186">책</tspan></text>
  </P>
);
const square = (
  <P bg="#fff">
    {rows.map((y, r) => grid.slice(0, -1).map((x, c) => (r + c) % 2 ? null : (
      <rect key={`${r}-${c}`} x={x} y={y} width={grid[c + 1] - x} height="31" fill="#111" />
    )))}
    <circle cx="172" cy="282" r="52" fill="#ff3d7f" />
    <text x="172" y="291" textAnchor="middle" fontFamily={D} fontSize="25" fill="#fff">네모네모</text>
  </P>
);
const rice = (
  <P bg="#0b8f55">
    <text x="150" y="306" textAnchor="middle" fontFamily={D} fontSize="318" fill="#fff">쌀</text>
    <rect y="352" width="300" height="72" fill="#fff" />
    <text x="18" y="398" fontFamily={B} fontWeight="800" fontSize="25" fill="#0b8f55">오늘 지은 밥이 제일</text>
  </P>
);

// Die-cut stickers: the outer shape carries the white border.
const S = ({ vb, children }: { vb: string; children: ReactNode }) => (
  <svg viewBox={vb} aria-hidden="true" className="cut">{children}</svg>
);
const star = (n: number, a: number, b: number) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const t = (i * Math.PI) / n, r = i % 2 ? b : a;
    return `${(100 + r * Math.sin(t)).toFixed(1)},${(100 - r * Math.cos(t)).toFixed(1)}`;
  }).join(" ");
const W = { stroke: "#fff", strokeWidth: 12, strokeLinejoin: "round" as const, paintOrder: "stroke" };

const fresh = (
  <S vb="0 0 200 200">
    <polygon points={star(16, 92, 76)} fill="#e5311d" {...W} />
    <text x="100" y="124" textAnchor="middle" fontFamily={D} fontSize="66" fill="#ffe14a">새것</text>
  </S>
);
const smile = (
  <S vb="0 0 200 200">
    <path d="M100 10C158 6 194 46 190 102S150 194 96 190 8 150 10 98 46 14 100 10Z" fill="#ffd21a" {...W} />
    <ellipse cx="72" cy="78" rx="10" ry="18" fill="#1b1503" /><ellipse cx="124" cy="74" rx="10" ry="18" fill="#1b1503" />
    <path d="M46 112C62 162 136 164 156 106 120 128 80 130 46 112Z" fill="#1b1503" />
    <path d="M84 143C98 133 118 133 126 139 112 149 98 150 84 143Z" fill="#ff5a6a" />
  </S>
);
const care = (
  <S vb="0 0 300 150">
    <rect x="8" y="8" width="284" height="134" rx="6" fill="#ff6b1a" {...W} />
    <path d="M8 8H292V34H8ZM8 116H292V142H8Z" fill="#1b1410" />
    <text x="150" y="97" textAnchor="middle" fontFamily={D} fontSize="58" fill="#1b1410">취급주의</text>
  </S>
);
const tangerine = (
  <S vb="0 0 200 200">
    <path d="M100 48C160 36 192 74 188 118S146 190 100 190 14 162 12 118 40 36 100 48Z" fill="#ff8a1f" {...W} />
    <path d="M100 52C104 26 134 8 164 18 158 44 128 58 100 52Z" fill="#168a4a" {...W} strokeWidth={10} />
    <path d="M34 108C36 84 50 72 66 68" stroke="#ffc27d" strokeWidth="9" strokeLinecap="round" fill="none" />
    <text x="100" y="146" textAnchor="middle" fontFamily={D} fontSize="50" fill="#fff">감귤</text>
  </S>
);
const plus = (
  <S vb="0 0 260 160">
    <ellipse cx="130" cy="80" rx="122" ry="72" fill="#1733c9" {...W} />
    <text x="130" y="108" textAnchor="middle" fontFamily={D} fontSize="80" fill="#fff">1+1</text>
  </S>
);
const flower = (
  <S vb="0 0 200 200">
    <g stroke="#fff" strokeWidth="24">{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="100" cy="54" rx="33" ry="42" transform={`rotate(${a} 100 100)`} />)}</g>
    <g fill="#ff5fa2">{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="100" cy="54" rx="33" ry="42" transform={`rotate(${a} 100 100)`} />)}</g>
    <circle cx="100" cy="100" r="25" fill="#ffe14a" />
    <circle cx="92" cy="96" r="3.5" /><circle cx="108" cy="96" r="3.5" /><path d="M91 105Q100 114 109 105" fill="none" stroke="#000" strokeWidth="3" />
  </S>
);
const bolt = (
  <S vb="0 0 160 220">
    <path d="M94 10 18 122H70L52 208 142 86H86Z" fill="#12c2b0" {...W} />
  </S>
);
const eye = (
  <S vb="0 0 240 150">
    <path d="M10 75C50 8 190 8 230 75 190 142 50 142 10 75Z" fill="#fff" stroke="#fff" strokeWidth="14" />
    <path d="M10 75C50 8 190 8 230 75 190 142 50 142 10 75Z" fill="#fff" stroke="#111" strokeWidth="9" />
    <circle cx="128" cy="75" r="42" fill="#7a3cff" /><circle cx="128" cy="75" r="20" fill="#111" /><circle cx="142" cy="60" r="9" fill="#fff" />
  </S>
);

const A = 424 / 300;
const poster = (id: string, title: string, art: ReactNode, x: number, y: number, w: number, rot: number, finish: "tape" | "paste"): Sample =>
  ({ id: `ex-${id}`, kind: "poster", finish, x, y, w, ratio: A, rot, title, art });
const sticker = (id: string, title: string, art: ReactNode, ratio: number, x: number, y: number, w: number, rot: number): Sample =>
  ({ id: `ex-${id}`, kind: "sticker", finish: "cut", x, y, w, ratio, rot, title, art });

export const SAMPLES: Sample[] = [
  poster("night", "밤산책", night, 1530, 330, 350, 3, "paste"),
  poster("rice", "쌀", rice, 1010, 1010, 390, -2, "paste"),
  poster("melon", "수박", melon, 905, 385, 430, -4, "tape"),
  poster("square", "네모네모", square, 1370, 850, 400, 5, "paste"),
  poster("hangul", "기역 시옷 이응 아", hangul, 1260, 380, 370, 2.5, "tape"),
  poster("chair", "앉지 말고 보기만 하는 의자", chair, 1790, 900, 410, -3.5, "tape"),
  poster("sound", "큰 소리", sound, 1880, 390, 420, 4, "tape"),
  sticker("fresh", "새것", fresh, 1, 1095, 610, 190, -14),
  sticker("care", "취급주의", care, 0.5, 1590, 640, 290, -9),
  sticker("smile", "웃는 얼굴", smile, 1, 1170, 760, 170, 12),
  sticker("tangerine", "감귤", tangerine, 1, 594, 706, 150, -10),
  sticker("plus", "1+1", plus, 160 / 260, 1235, 1160, 220, 8),
  sticker("flower", "꽃", flower, 1, 1690, 560, 165, 14),
  sticker("bolt", "번개", bolt, 220 / 160, 2085, 720, 120, 11),
  sticker("eye", "눈", eye, 150 / 240, 1010, 700, 180, 7),
  sticker("eye2", "눈", eye, 150 / 240, 128, 742, 130, -12),
  sticker("smile2", "웃는 얼굴", smile, 1, 2060, 600, 110, -16),
  sticker("fresh2", "새것", fresh, 1, 1600, 1120, 150, 18),
  sticker("tangerine2", "감귤", tangerine, 1, 1255, 690, 105, 22),
];
