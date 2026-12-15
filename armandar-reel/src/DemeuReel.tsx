import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  Sequence,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { Audio, Video } from "@remotion/media";
import {
  BODY_FONT,
  CL,
  Counter,
  Dots,
  GlassCard,
  GlitchWord,
  Glossy3D,
  OUT,
  Pill,
  SelectPlaque,
  SmallLabel,
  TITLE_FONT,
  YELLOW,
} from "./graphics";

export const D_FPS = 30;
export const D_VIDEO_FRAMES = 498; // 16.6 с исходника
export const D_OUTRO_FRAMES = 40;
export const D_TOTAL = D_VIDEO_FRAMES + D_OUTRO_FRAMES;

const s = (sec: number) => Math.round(sec * D_FPS);

// Центр головы спикера в кадре 1080×1920 (для круга из точек и зумов).
const HEAD = { x: 600, y: 880 };

// Одинаковая цветокоррекция для фона и вырезанного спикера.
const GRADE = "sepia(0.38) saturate(1.3) contrast(1.2) brightness(0.84) hue-rotate(-8deg)";

// ───────── Субтитры: слова с таймингами (по Whisper, текст выверен вручную) ─────────
type W = { t: string; s: number; e: number; key?: boolean; big?: boolean };
const WORDS: W[] = [
  { t: "Ай", s: 0.0, e: 0.45 },
  { t: "сайын", s: 0.45, e: 1.06 },
  { t: "несиеңді", s: 1.18, e: 1.45, key: true },
  { t: "төлеуден", s: 1.45, e: 1.7 },
  { t: "шаршадың", s: 1.7, e: 2.16 },
  { t: "ба?", s: 2.16, e: 2.3 },
  { t: "Тапқан", s: 2.3, e: 2.72 },
  { t: "ақшаң", s: 2.72, e: 3.24, key: true },
  { t: "қарыздан", s: 3.38, e: 3.72, key: true },
  { t: "артылмай", s: 3.72, e: 4.24 },
  { t: "ма?", s: 4.24, e: 4.4 },
  { t: "Біз", s: 4.46, e: 4.96 },
  { t: "«Демеу»", s: 5.1, e: 5.32, key: true },
  { t: "әлеуметтік", s: 5.32, e: 5.84 },
  { t: "жобасында", s: 5.84, e: 6.54 },
  { t: "бір-біріміздің", s: 6.54, e: 7.34 },
  { t: "қарызымызды", s: 7.34, e: 8.08, key: true },
  { t: "жабуға", s: 8.08, e: 8.52 },
  { t: "көмектесеміз", s: 8.52, e: 9.34, key: true, big: true },
  { t: "Жалғыз", s: 9.5, e: 10.02 },
  { t: "күреспе,", s: 10.02, e: 10.56, key: true },
  { t: "біздің", s: 10.74, e: 11.08 },
  { t: "қатарымызға", s: 11.08, e: 11.78 },
  { t: "қосыл!", s: 11.78, e: 12.1, key: true, big: true },
  { t: "Біздің", s: 12.26, e: 12.68 },
  { t: "жоба", s: 12.68, e: 13.06 },
  { t: "бойынша", s: 13.06, e: 13.4 },
  { t: "толық", s: 13.4, e: 13.66 },
  { t: "ақпарат", s: 13.66, e: 14.22, key: true },
  { t: "алу", s: 14.22, e: 14.42 },
  { t: "үшін", s: 14.42, e: 14.62 },
  { t: "комментарийге", s: 14.76, e: 15.38, key: true },
  { t: "«қосыламын»", s: 15.38, e: 15.96, key: true, big: true },
  { t: "деп", s: 15.96, e: 16.1 },
  { t: "жазыңыз", s: 16.1, e: 16.5 },
];

// Куски по 2–3 слова, разрыв на конце предложения.
const CHUNKS: W[][] = (() => {
  const out: W[][] = [];
  let cur: W[] = [];
  for (const w of WORDS) {
    cur.push(w);
    if (cur.length === 3 || /[?!.,]$/.test(w.t) || w.big) {
      out.push(cur);
      cur = [];
    }
  }
  if (cur.length) out.push(cur);
  return out;
})();

// ───────── Сцены ─────────
const BEATS = {
  credit: [s(0.45), s(2.3)], // «НЕСИЕ» за спикером
  money: [s(2.3), s(4.45)], // деньги «тают» до 0 ₸
  help: [s(4.45), s(9.36)], // «КӨМЕК» с RGB-сдвигом
  liquid: [s(9.36), s(10.62)], // жидкий оранжевый фон + стеклянная плашка
  join: [s(10.62), s(12.22)], // «ҚОСЫЛ»
  info: [s(12.22), s(14.7)], // «АҚПАРАТ»
  cta: [s(14.7), D_VIDEO_FRAMES], // «ҚОСЫЛАМЫН»
} as const;

const ZOOMS: [number, number][] = [
  [0, 1.0],
  [BEATS.money[0], 1.07],
  [BEATS.help[0], 1.0],
  [BEATS.join[0], 1.08],
  [BEATS.info[0], 1.0],
  [BEATS.cta[0], 1.06],
];

const zoomAt = (frame: number) => {
  let i = 0;
  while (i + 1 < ZOOMS.length && frame >= ZOOMS[i + 1][0]) i++;
  const prev = ZOOMS[Math.max(0, i - 1)][1];
  return interpolate(frame, [ZOOMS[i][0], ZOOMS[i][0] + 7], [prev, ZOOMS[i][1]], { ...CL, easing: OUT });
};

const Beat: React.FC<{ range: readonly [number, number]; children: React.ReactNode }> = ({ range, children }) => (
  <Sequence from={range[0]} durationInFrames={range[1] - range[0]} layout="absolute-fill">
    <BeatInner duration={range[1] - range[0]}>{children}</BeatInner>
  </Sequence>
);

// Выход сцены — быстрый пиксельный глитч (рывки + блюр).
const BeatInner: React.FC<{ duration: number; children: React.ReactNode }> = ({ duration, children }) => {
  const frame = useCurrentFrame();
  const exit = interpolate(frame, [duration - 5, duration], [0, 1], CL);
  return (
    <AbsoluteFill
      style={{
        opacity: 1 - exit,
        translate: `${exit > 0 ? Math.sin(frame * 3) * 30 * exit : 0}px ${-30 * exit}px`,
        filter: exit > 0 ? `blur(${exit * 8}px)` : undefined,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

/** Зона заголовков за головой спикера. bottom — нижняя граница большого слова. */
const TitleBlock: React.FC<{ top: number; children: React.ReactNode }> = ({ top, children }) => (
  <AbsoluteFill style={{ top, display: "flex", flexDirection: "column", alignItems: "center", paddingRight: 120 }}>
    {children}
  </AbsoluteFill>
);

const Row: React.FC<{ width: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ width, children, style }) => (
  <div style={{ width, display: "flex", justifyContent: "space-between", alignItems: "center", ...style }}>{children}</div>
);

/** Глитч-слово с RGB-сдвигом и свечением. */
const RgbWord: React.FC<{ text: string; size: number; delay?: number; seed: string }> = ({ text, size, delay = 0, seed }) => {
  const frame = useCurrentFrame() - delay;
  const shift = frame < 14 ? 10 - frame * 0.4 : 3 + Math.max(0, Math.sin(frame / 6)) * 5;
  return (
    <div
      style={{
        filter: `drop-shadow(${shift}px 0 0 rgba(255,0,70,0.5)) drop-shadow(${-shift}px 0 0 rgba(0,140,255,0.45))`,
      }}
    >
      <GlitchWord text={text} size={size} delay={delay} seed={seed} />
    </div>
  );
};

const Float: React.FC<{ x: number; y: number; children: React.ReactNode }> = ({ x, y, children }) => (
  <div style={{ position: "absolute", left: x, top: y }}>{children}</div>
);

// ───────── Вход: силуэт в жёлтой полутоновой сетке + круг из точек за головой ─────────
const fgSrc = (frame: number) =>
  staticFile(`demeu/fg/${String(Math.min(frame, D_VIDEO_FRAMES)).padStart(4, "0")}.webp`);

const DotHalo: React.FC = () => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 4, 18, 34], [0, 1, 1, 0], CL);
  if (opacity <= 0) return null;
  const r = 400;
  return (
    <svg
      width={r * 2}
      height={r * 2}
      style={{
        position: "absolute",
        left: HEAD.x - r,
        top: HEAD.y - r - 40,
        opacity,
        scale: interpolate(frame, [0, 14], [0.7, 1], { ...CL, easing: Easing.spring({ damping: 12 }) }),
        filter: "drop-shadow(0 0 14px rgba(255,170,0,0.9))",
      }}
    >
      <defs>
        <radialGradient id="haloFade">
          <stop offset="55%" stopColor="#fff" stopOpacity="1" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <mask id="haloMask">
          <circle cx={r} cy={r} r={r} fill="url(#haloFade)" />
        </mask>
        <pattern id="haloDots" width="26" height="26" patternUnits="userSpaceOnUse">
          <circle cx="13" cy="13" r="6" fill={YELLOW} />
        </pattern>
      </defs>
      <circle cx={r} cy={r} r={r} fill="url(#haloDots)" mask="url(#haloMask)" />
    </svg>
  );
};

const SilhouetteFill: React.FC = () => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 6, 15], [1, 0.95, 0], { ...CL, easing: Easing.bezier(0.4, 0, 0.6, 1) });
  if (opacity <= 0) return null;
  const mask = `url(${fgSrc(frame)})`;
  return (
    <AbsoluteFill
      style={{
        opacity,
        WebkitMaskImage: mask,
        maskImage: mask,
        WebkitMaskSize: "100% 100%",
        maskSize: "100% 100%",
      }}
    >
      <AbsoluteFill style={{ background: "linear-gradient(180deg,#FFC21A,#F7A200)" }} />
      <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
        <defs>
          <pattern id="fillDots" width="12" height="12" patternUnits="userSpaceOnUse">
            <circle cx="6" cy="6" r="3.4" fill="#B86A00" fillOpacity="0.55" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#fillDots)" />
      </svg>
    </AbsoluteFill>
  );
};

// ───────── Субтитры ─────────
const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / D_FPS;
  const idx = CHUNKS.findIndex((c, i) => t >= c[0].s && t < (CHUNKS[i + 1]?.[0].s ?? c[c.length - 1].e + 0.5));
  if (idx < 0) return null;
  const chunk = CHUNKS[idx];
  if (t > chunk[chunk.length - 1].e + 0.5) return null;
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 450, paddingRight: 70 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "baseline",
          gap: "4px 24px",
          maxWidth: 860,
          fontFamily: BODY_FONT,
          fontWeight: 800,
          textAlign: "center",
        }}
      >
        {chunk.map((w, i) => {
          const local = frame - w.s * D_FPS;
          if (local < 0) return null;
          return (
            <span
              key={i}
              style={{
                fontSize: w.big ? 88 : w.key ? 68 : 58,
                fontWeight: w.big ? 900 : 800,
                color: w.key || w.big ? YELLOW : "#fff",
                textShadow: "0 0 3px rgba(0,0,0,0.9), 0 4px 14px rgba(0,0,0,0.75)",
                display: "inline-block",
                scale: interpolate(local, [0, 6], [0.5, 1], { ...CL, easing: Easing.spring({ damping: 11 }) }),
                translate: interpolate(local, [0, 6], ["0px 18px", "0px 0px"], { ...CL, easing: OUT }),
              }}
            >
              {w.t}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// ───────── Жидкий оранжевый фон ─────────
const LiquidBg: React.FC = () => {
  const frame = useCurrentFrame();
  const a = frame * 2.4;
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at ${40 + Math.sin(a / 30) * 22}% ${35 + Math.cos(a / 25) * 16}%, #FFC24A 0%, transparent 45%),
          radial-gradient(circle at ${68 + Math.cos(a / 20) * 16}% ${70 + Math.sin(a / 22) * 12}%, #FF8A2A 0%, transparent 50%),
          radial-gradient(circle at ${20 + Math.cos(a / 27) * 10}% ${80 + Math.sin(a / 19) * 8}%, #FFB347 0%, transparent 35%),
          linear-gradient(160deg, #E8511C, #9E260B)`,
      }}
    />
  );
};

const LiquidScene: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        clipPath: `circle(${interpolate(frame, [0, 9], [0, 150], { ...CL, easing: OUT })}% at ${HEAD.x}px ${HEAD.y}px)`,
      }}
    >
      <LiquidBg />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingRight: 60, paddingBottom: 200 }}>
        <SmallLabel text="ЖАЛҒЫЗ" size={96} delay={3} style={{ fontFamily: TITLE_FONT, fontWeight: 700, letterSpacing: 2 }} />
        <GlassCard label="+1" size={330} delay={5} />
        <SmallLabel text="КҮРЕСПЕ" size={96} delay={18} style={{ fontFamily: TITLE_FONT, fontWeight: 700, letterSpacing: 2 }} />
      </AbsoluteFill>
      <Float x={110} y={420}>
        <Glossy3D kind="plus" size={120} delay={10} seed={7} />
      </Float>
      <Float x={760} y={1150}>
        <Glossy3D kind="cross" size={100} delay={14} seed={8} />
      </Float>
    </AbsoluteFill>
  );
};

const CommentIcon: React.FC<{ delay: number }> = ({ delay }) => {
  const frame = useCurrentFrame() - delay;
  return (
    <svg
      width="96"
      height="96"
      viewBox="0 0 24 24"
      style={{
        scale: interpolate(frame, [0, 10], [0, 1], { ...CL, easing: Easing.spring({ damping: 9 }) }),
        rotate: `${Math.sin(frame / 5) * 8}deg`,
        filter: "drop-shadow(0 0 12px rgba(255,170,0,0.9))",
      }}
    >
      <path
        d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"
        fill={YELLOW}
        stroke="#fff"
        strokeWidth="1.2"
      />
    </svg>
  );
};

const Outro: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ opacity: interpolate(frame, [0, 6], [0, 1], CL) }}>
      <LiquidBg />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 28, paddingRight: 60, paddingBottom: 220 }}>
        <SmallLabel text="комментарийге жазыңыз:" size={50} />
        <div style={{ fontFamily: TITLE_FONT, fontWeight: 700, fontSize: 150, color: "#fff", textShadow: "0 8px 30px rgba(120,30,0,0.5)" }}>
          «ҚОСЫЛАМЫН»
        </div>
        <CommentIcon delay={8} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const DemeuReel: React.FC = () => {
  const frame = useCurrentFrame();
  const zoom = zoomAt(frame);
  const layer: React.CSSProperties = { scale: zoom, transformOrigin: `${HEAD.x}px ${HEAD.y}px` };

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <Sequence durationInFrames={D_VIDEO_FRAMES} layout="absolute-fill">
        {/* 1. Фон: видео + верхнее затемнение неба */}
        <AbsoluteFill style={layer}>
          <Video src={staticFile("demeu/source.mp4")} style={{ width: "100%", height: "100%", objectFit: "cover", filter: GRADE }} />
        </AbsoluteFill>
        <AbsoluteFill
          style={{ background: "linear-gradient(180deg, rgba(25,6,0,0.82) 0%, rgba(45,12,0,0.45) 24%, rgba(60,20,0,0.12) 42%, transparent 50%)" }}
        />
        <DotHalo />

        {/* 2. Заголовки ЗА спикером */}
        <Beat range={BEATS.credit}>
          <TitleBlock top={470}>
            <SelectPlaque text="төлеуден шаршадың ба?" delay={s(1.0)} size={44} />
            <div style={{ height: 10 }} />
            <GlitchWord text="НЕСИЕ" size={300} delay={0} perLetter={3} seed="n" />
            <Row width={780} style={{ marginTop: -6 }}>
              <SmallLabel text="ай сайын" size={44} delay={6} />
              <Dots delay={14} />
            </Row>
          </TitleBlock>
        </Beat>

        <Beat range={BEATS.money}>
          <TitleBlock top={500}>
            <Pill text="тапқан ақшаң" />
            <Counter from={350000} to={0} duration={s(1.6)} size={230} />
            <Row width={820}>
              <SmallLabel text="қарыздан кейін" size={44} delay={s(1.1)} />
              <SmallLabel text="₸" size={80} delay={s(1.3)} style={{ fontWeight: 900, color: YELLOW }} />
            </Row>
          </TitleBlock>
        </Beat>

        <Beat range={BEATS.help}>
          <TitleBlock top={480}>
            <Pill text="«Демеу» әлеуметтік жобасы" delay={s(0.65)} size={38} />
            <div style={{ height: 8 }} />
            <RgbWord text="КӨМЕК" size={270} seed="k" />
            <Row width={780} style={{ marginTop: -6 }}>
              <SmallLabel text="қарызды жабуға" size={44} delay={s(2.9)} />
              <Dots delay={s(3.2)} />
            </Row>
          </TitleBlock>
        </Beat>

        <Beat range={BEATS.join}>
          <TitleBlock top={480}>
            <SelectPlaque text="біздің қатарымызға" delay={s(0.15)} size={44} />
            <div style={{ height: 10 }} />
            <GlitchWord text="ҚОСЫЛ" size={260} perLetter={2} seed="q" />
          </TitleBlock>
        </Beat>

        <Beat range={BEATS.info}>
          <TitleBlock top={500}>
            <Pill text="біздің жоба бойынша" />
            <div style={{ height: 6 }} />
            <GlitchWord text="АҚПАРАТ" size={225} delay={s(1.1)} seed="i" />
            <Row width={780}>
              <SmallLabel text="толық" size={44} delay={s(1.3)} />
              <Dots delay={s(1.6)} />
            </Row>
          </TitleBlock>
        </Beat>

        <Beat range={BEATS.cta}>
          <TitleBlock top={420}>
            <SelectPlaque text="комментарийге жазыңыз" delay={2} size={44} />
            <div style={{ height: 10 }} />
            <RgbWord text="ҚОСЫЛАМЫН" size={165} delay={s(0.6)} seed="c" />
          </TitleBlock>
        </Beat>

        {/* 3. Вырезанный спикер ПОВЕРХ заголовков */}
        <AbsoluteFill style={layer}>
          <Img src={fgSrc(frame)} style={{ width: "100%", height: "100%", filter: GRADE }} />
        </AbsoluteFill>
        <SilhouetteFill />

        {/* 4. Нижнее и боковое затемнение (над спикером, под субтитрами) */}
        <AbsoluteFill
          style={{
            background:
              "linear-gradient(180deg, transparent 62%, rgba(25,6,0,0.55) 100%), radial-gradient(ellipse at 55% 50%, transparent 60%, rgba(45,12,0,0.4) 100%)",
          }}
        />

        {/* 5. 3D-элементы перед спикером (по бокам, не на лице) */}
        <Beat range={[BEATS.credit[0], BEATS.money[1]]}>
          <Float x={40} y={900}>
            <Glossy3D kind="plus" size={170} delay={8} seed={1} />
          </Float>
          <Float x={780} y={1230}>
            <Glossy3D kind="cross" size={110} delay={16} seed={2} />
          </Float>
        </Beat>
        <Beat range={BEATS.join}>
          <Float x={50} y={900}>
            <Glossy3D kind="plus" size={150} delay={4} seed={3} />
          </Float>
          <Float x={790} y={1230}>
            <Glossy3D kind="plus" size={100} delay={10} seed={4} />
          </Float>
        </Beat>
        <Beat range={BEATS.cta}>
          <Float x={80} y={930}>
            <CommentIcon delay={s(0.9)} />
          </Float>
          <Float x={790} y={1230}>
            <Glossy3D kind="cross" size={100} delay={s(1.2)} seed={5} />
          </Float>
        </Beat>

        {/* 6. Переход: жидкий оранжевый фон + стеклянная плашка */}
        <Beat range={BEATS.liquid}>
          <LiquidScene />
        </Beat>

        <Captions />
      </Sequence>

      <Sequence from={D_VIDEO_FRAMES} durationInFrames={D_OUTRO_FRAMES} layout="absolute-fill">
        <Outro />
      </Sequence>

      {/* Музыка: спокойный бит под голосом */}
      <Audio
        src={staticFile("demeu/beat.wav")}
        volume={(f) => interpolate(f, [0, 10, D_TOTAL - 25, D_TOTAL], [0, 0.16, 0.16, 0], CL)}
      />
    </AbsoluteFill>
  );
};
