import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Video } from "@remotion/media";
import {
  BODY_FONT,
  CL,
  Counter,
  Dots,
  GlassCard,
  GlitchWord,
  Glossy3D,
  GRADIENT,
  OUT,
  Pill,
  SelectPlaque,
  SmallLabel,
  TITLE_FONT,
  YELLOW,
} from "./graphics";

export const P_FPS = 30;
export const P_OUTRO = 36;
const s = (sec: number) => Math.round(sec * P_FPS);

export type PWord = { t: string; s: number; e: number; key?: boolean; big?: boolean };
type Range = readonly [number, number];

// Центр колонки текста: левее, чтобы не заходить в правые 15% кадра.
const COLUMN_RIGHT_PAD = 150;

// ───────── Общие элементы ─────────
const Beat: React.FC<{ range: Range; children: React.ReactNode }> = ({ range, children }) => (
  <Sequence from={range[0]} durationInFrames={range[1] - range[0]} layout="absolute-fill">
    <BeatInner duration={range[1] - range[0]}>{children}</BeatInner>
  </Sequence>
);

const BeatInner: React.FC<{ duration: number; children: React.ReactNode }> = ({ duration, children }) => {
  const frame = useCurrentFrame();
  const exit = interpolate(frame, [duration - 5, duration], [0, 1], CL);
  return (
    <AbsoluteFill
      style={{
        opacity: 1 - exit,
        translate: `${exit > 0 ? Math.sin(frame * 3) * 30 * exit : 0}px ${-24 * exit}px`,
        filter: exit > 0 ? `blur(${exit * 8}px)` : undefined,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

/** Колонка заголовков над постоянной шапкой (не касается головы). */
const Zone: React.FC<{ bottom: number; children: React.ReactNode }> = ({ bottom, children }) => (
  <AbsoluteFill
    style={{
      top: 0,
      height: bottom,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "flex-end",
      paddingRight: COLUMN_RIGHT_PAD,
      paddingBottom: 12,
    }}
  >
    {children}
  </AbsoluteFill>
);

const Row: React.FC<{ width: number; children: React.ReactNode }> = ({ width, children }) => (
  <div style={{ width, display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 2 }}>{children}</div>
);

const RgbWord: React.FC<{ text: string; size: number; delay?: number; seed: string }> = ({ text, size, delay = 0, seed }) => {
  const frame = useCurrentFrame() - delay;
  const shift = frame < 14 ? 10 - frame * 0.4 : 3 + Math.max(0, Math.sin(frame / 6)) * 5;
  return (
    <div style={{ filter: `drop-shadow(${shift}px 0 0 rgba(255,0,70,0.5)) drop-shadow(${-shift}px 0 0 rgba(0,140,255,0.45))` }}>
      <GlitchWord text={text} size={size} delay={delay} seed={seed} />
    </div>
  );
};

const RgbCounter: React.FC<{ to: number; size: number; delay?: number }> = ({ to, size, delay = 0 }) => (
  <Counter from={0} to={to} duration={s(0.7)} size={size} delay={delay} />
);

const Float: React.FC<{ x: number; y: number; children: React.ReactNode }> = ({ x, y, children }) => (
  <div style={{ position: "absolute", left: x, top: y }}>{children}</div>
);

// ───────── Постоянная шапка «СЕНІҢ ҚАРЫЗЫҢДЫ БІЗ ЖАБАМЫЗ» ─────────
const Headline: React.FC<{ bottom: number }> = ({ bottom }) => {
  const frame = useCurrentFrame();
  const local = frame - 10;
  const shine = ((frame % 90) / 90) * 160 - 30;
  return (
    <AbsoluteFill
      style={{
        top: 0,
        height: bottom,
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-end",
        paddingRight: COLUMN_RIGHT_PAD,
      }}
    >
      <div
        style={{
          position: "relative",
          padding: "12px 34px 16px",
          borderRadius: 28,
          background: "rgba(22,8,0,0.62)",
          border: "3px solid rgba(255,200,80,0.85)",
          boxShadow: "0 10px 30px rgba(0,0,0,0.35), 0 0 26px rgba(255,150,0,0.45)",
          textAlign: "center",
          fontFamily: TITLE_FONT,
          fontWeight: 700,
          lineHeight: 1.02,
          opacity: interpolate(local, [0, 5], [0, 1], CL),
          scale: interpolate(local, [0, 12], [0.6, 1], { ...CL, easing: Easing.spring({ damping: 10 }), output: "perceptual-scale" }),
          overflow: "hidden",
        }}
      >
        <div style={{ fontSize: 70, color: "#fff", letterSpacing: 1 }}>СЕНІҢ ҚАРЫЗЫҢДЫ</div>
        <div
          style={{
            fontSize: 92,
            letterSpacing: 1,
            backgroundImage: GRADIENT,
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
          }}
        >
          БІЗ ЖАБАМЫЗ
        </div>
        {/* Блик, пробегающий по плашке */}
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: `${shine}%`,
            width: "18%",
            background: "linear-gradient(90deg, transparent, rgba(255,240,200,0.28), transparent)",
            rotate: "15deg",
          }}
        />
      </div>
    </AbsoluteFill>
  );
};

// ───────── Вход: силуэт в полутоновой сетке + круг из точек ─────────
const DotHalo: React.FC<{ head: { x: number; y: number } }> = ({ head }) => {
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
        left: head.x - r,
        top: head.y - r - 40,
        opacity,
        scale: interpolate(frame, [0, 14], [0.7, 1], { ...CL, easing: Easing.spring({ damping: 12 }) }),
        filter: "drop-shadow(0 0 14px rgba(255,170,0,0.9))",
      }}
    >
      <defs>
        <radialGradient id="pHaloFade">
          <stop offset="55%" stopColor="#fff" stopOpacity="1" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <mask id="pHaloMask">
          <circle cx={r} cy={r} r={r} fill="url(#pHaloFade)" />
        </mask>
        <pattern id="pHaloDots" width="26" height="26" patternUnits="userSpaceOnUse">
          <circle cx="13" cy="13" r="6" fill={YELLOW} />
        </pattern>
      </defs>
      <circle cx={r} cy={r} r={r} fill="url(#pHaloDots)" mask="url(#pHaloMask)" />
    </svg>
  );
};

const SilhouetteFill: React.FC<{ fg: (f: number) => string }> = ({ fg }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 6, 15], [1, 0.95, 0], { ...CL, easing: Easing.bezier(0.4, 0, 0.6, 1) });
  if (opacity <= 0) return null;
  const mask = `url(${fg(frame)})`;
  return (
    <AbsoluteFill style={{ opacity, WebkitMaskImage: mask, maskImage: mask, WebkitMaskSize: "100% 100%", maskSize: "100% 100%" }}>
      <AbsoluteFill style={{ background: "linear-gradient(180deg,#FFC21A,#F7A200)" }} />
      <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
        <defs>
          <pattern id="pFillDots" width="12" height="12" patternUnits="userSpaceOnUse">
            <circle cx="6" cy="6" r="3.4" fill="#B86A00" fillOpacity="0.55" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#pFillDots)" />
      </svg>
    </AbsoluteFill>
  );
};

// ───────── Пословные субтитры ─────────
const chunkWords = (words: PWord[]) => {
  const out: PWord[][] = [];
  let cur: PWord[] = [];
  for (const w of words) {
    cur.push(w);
    if (cur.length === 3 || /[?!.,]$/.test(w.t) || w.big) {
      out.push(cur);
      cur = [];
    }
  }
  if (cur.length) out.push(cur);
  return out;
};

const Captions: React.FC<{ words: PWord[]; hidden: [number, number][] }> = ({ words, hidden }) => {
  const frame = useCurrentFrame();
  const chunks = React.useMemo(() => chunkWords(words), [words]);
  if (hidden.some(([a, b]) => frame >= a && frame < b)) return null;
  const t = frame / P_FPS;
  const idx = chunks.findIndex((c, i) => t >= c[0].s && t < (chunks[i + 1]?.[0].s ?? c[c.length - 1].e + 0.5));
  if (idx < 0) return null;
  const chunk = chunks[idx];
  if (t > chunk[chunk.length - 1].e + 0.5) return null;
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 450, paddingRight: 90 }}>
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
          const local = frame - w.s * P_FPS;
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

// ───────── Финал: жидкий оранжевый фон + стеклянная «7» ─────────
const LiquidBg: React.FC = () => {
  const frame = useCurrentFrame();
  const a = frame * 2.4;
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at ${40 + Math.sin(a / 30) * 22}% ${45 + Math.cos(a / 25) * 16}%, #FFC24A 0%, transparent 45%),
          radial-gradient(circle at ${68 + Math.cos(a / 20) * 16}% ${72 + Math.sin(a / 22) * 12}%, #FF8A2A 0%, transparent 50%),
          radial-gradient(circle at ${20 + Math.cos(a / 27) * 10}% ${85 + Math.sin(a / 19) * 8}%, #FFB347 0%, transparent 35%),
          linear-gradient(160deg, #E8511C, #9E260B)`,
      }}
    />
  );
};

const CommentIcon: React.FC<{ delay: number; size?: number }> = ({ delay, size = 96 }) => {
  const frame = useCurrentFrame() - delay;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      style={{
        scale: interpolate(frame, [0, 10], [0, 1], { ...CL, easing: Easing.spring({ damping: 9 }) }),
        rotate: `${Math.sin(frame / 5) * 8}deg`,
        filter: "drop-shadow(0 0 12px rgba(255,170,0,0.9))",
      }}
    >
      <path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill={YELLOW} stroke="#fff" strokeWidth="1.2" />
    </svg>
  );
};

type FinaleText = { top: string; card: string; bottom: string; cardFontScale?: number; icon?: boolean };

const Finale: React.FC<{ head: { x: number; y: number }; text: FinaleText }> = ({ head, text }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ clipPath: `circle(${interpolate(frame, [0, 9], [0, 150], { ...CL, easing: OUT })}% at ${head.x}px ${head.y}px)` }}>
      <LiquidBg />
      <AbsoluteFill style={{ top: 760, alignItems: "center", justifyContent: "flex-start", gap: 26, paddingRight: COLUMN_RIGHT_PAD }}>
        <SmallLabel text={text.top} size={60} delay={4} style={{ fontWeight: 800 }} />
        <GlassCard label={text.card} size={300} delay={6} fontScale={text.cardFontScale} />
        <SmallLabel text={text.bottom} size={60} delay={14} style={{ fontWeight: 800 }} />
      </AbsoluteFill>
      {text.icon === false ? null : (
        <Float x={70} y={1060}>
          <CommentIcon delay={18} size={110} />
        </Float>
      )}
      <Float x={740} y={1240}>
        <Glossy3D kind="plus" size={110} delay={12} seed={9} />
      </Float>
      <Float x={60} y={1330}>
        <Glossy3D kind="cross" size={90} delay={16} seed={10} />
      </Float>
    </AbsoluteFill>
  );
};

// ───────── Сборка ─────────
type Cfg = {
  dir: string;
  videoFrames: number;
  head: { x: number; y: number; top: number };
  words: PWord[];
  finaleFrom: number;
  finale?: FinaleText;
  /** Несколько финальных вставок (жидкий фон); по умолчанию одна — от finaleFrom до конца. */
  finales?: { from: number; to?: number; text: FinaleText }[];
  /** false — без постоянной шапки над головой. */
  headline?: boolean;
  /** Нижняя граница зоны больших слов (по умолчанию — над шапкой). */
  zoneBottom?: number;
  zooms: [number, number][];
  behind: (zoneBottom: number) => React.ReactNode;
  front: React.ReactNode;
};

const PersonaBase: React.FC<{ cfg: Cfg }> = ({ cfg }) => {
  const frame = useCurrentFrame();
  const headlineBottom = cfg.head.top - 14;
  const zoneBottom = cfg.zoneBottom ?? headlineBottom - 210;
  const total = cfg.videoFrames + P_OUTRO;
  const finales = cfg.finales ?? [
    { from: cfg.finaleFrom, text: cfg.finale ?? { top: "комментарийге", card: "7", bottom: "санын қалдырыңыз" } },
  ];
  const fg = (f: number) => staticFile(`${cfg.dir}/fg/${String(Math.min(f, cfg.videoFrames - 1)).padStart(4, "0")}.webp`);

  let i = 0;
  while (i + 1 < cfg.zooms.length && frame >= cfg.zooms[i + 1][0]) i++;
  const zoom = interpolate(frame, [cfg.zooms[i][0], cfg.zooms[i][0] + 7], [cfg.zooms[Math.max(0, i - 1)][1], cfg.zooms[i][1]], {
    ...CL,
    easing: OUT,
  });
  // Зум к голове: шапка над головой остаётся на месте, поэтому зум мягкий.
  const layer: React.CSSProperties = { scale: zoom, transformOrigin: `${cfg.head.x}px ${cfg.head.top}px` };

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <Sequence durationInFrames={cfg.videoFrames} layout="absolute-fill">
        {/* Видео без цветокоррекции */}
        <AbsoluteFill style={layer}>
          <Video src={staticFile(`${cfg.dir}/source.mp4`)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </AbsoluteFill>
        {/* Лёгкое затемнение только неба (заканчивается выше головы) для читаемости заголовков */}
        <AbsoluteFill
          style={{ height: Math.min(zoneBottom + 60, cfg.head.top - 10), background: "linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.18) 70%, transparent 100%)" }}
        />
        <DotHalo head={cfg.head} />
        {cfg.behind(zoneBottom)}
        <AbsoluteFill style={layer}>
          <Img src={fg(frame)} style={{ width: "100%", height: "100%" }} />
        </AbsoluteFill>
        <SilhouetteFill fg={fg} />
        {cfg.front}
      </Sequence>

      {finales.map((f, k) => (
        <Sequence key={k} from={f.from} durationInFrames={(f.to ?? total) - f.from} layout="absolute-fill">
          <Finale head={cfg.head} text={f.text} />
        </Sequence>
      ))}

      {cfg.headline === false ? null : <Headline bottom={headlineBottom} />}
      <Captions words={cfg.words} hidden={finales.map((f) => [f.from, f.to ?? total] as [number, number])} />
    </AbsoluteFill>
  );
};

// ═════════ Видео 1 ═════════
const W1: PWord[] = [
  { t: "500", s: 0.0, e: 0.72, key: true },
  { t: "адам", s: 0.72, e: 1.4 },
  { t: "күніне", s: 1.4, e: 1.96 },
  { t: "мың", s: 1.96, e: 2.3, key: true },
  { t: "теңгеден.", s: 2.3, e: 2.78 },
  { t: "Ортақ", s: 3.08, e: 3.42 },
  { t: "мақсат —", s: 3.42, e: 4.02, key: true },
  { t: "бір-біріміздің", s: 4.02, e: 4.86 },
  { t: "қарызымызды", s: 4.86, e: 5.54, key: true },
  { t: "жеңілдету.", s: 5.54, e: 6.22, big: true },
  { t: "Толық", s: 6.5, e: 6.98 },
  { t: "жарна", s: 6.98, e: 7.26, key: true },
  { t: "жиналғанда", s: 7.26, e: 8.0 },
  { t: "бір", s: 8.0, e: 8.3 },
  { t: "қатысушыға", s: 8.3, e: 9.18 },
  { t: "500", s: 9.18, e: 9.54, key: true },
  { t: "мың", s: 9.54, e: 9.8, key: true },
  { t: "теңгелік", s: 9.8, e: 10.14 },
  { t: "көмек", s: 10.14, e: 10.44, key: true },
  { t: "беріледі.", s: 10.44, e: 11.0 },
  { t: "Бұл", s: 11.02, e: 11.42 },
  { t: "«Демеу»", s: 11.42, e: 11.82, key: true },
  { t: "әлеуметтік", s: 11.82, e: 12.28 },
  { t: "жобасы.", s: 12.28, e: 12.82 },
  { t: "Жоба", s: 12.94, e: 13.34 },
  { t: "бойынша", s: 13.34, e: 13.64 },
  { t: "толық", s: 13.64, e: 14.04 },
  { t: "ақпарат", s: 14.04, e: 14.46, key: true },
  { t: "алу үшін", s: 14.46, e: 14.76 },
];

const P1_FRAMES = 499;
const B1 = {
  people: [s(0.3), s(3.0)],
  goal: [s(3.0), s(6.4)],
  fee: [s(6.4), s(9.1)],
  help: [s(9.1), s(11.0)],
  demeu: [s(11.0), s(12.9)],
  info: [s(12.9), s(15.25)],
} as const;

export const P1_TOTAL = P1_FRAMES + P_OUTRO;

export const Persona1: React.FC = () => (
  <PersonaBase
    cfg={{
      dir: "p1",
      videoFrames: P1_FRAMES,
      head: { x: 600, y: 900, top: 725 },
      words: W1,
      finaleFrom: s(15.25),
      zooms: [
        [0, 1.0],
        [B1.goal[0], 1.05],
        [B1.fee[0], 1.0],
        [B1.help[0], 1.06],
        [B1.demeu[0], 1.0],
        [B1.info[0], 1.05],
      ],
      behind: (zb) => (
        <>
          <Beat range={B1.people}>
            <Zone bottom={zb}>
              <SelectPlaque text="күніне мың теңгеден" delay={s(1.66)} size={40} />
              <div style={{ height: 8 }} />
              <RgbCounter to={500} size={210} delay={2} />
              <Row width={560}>
                <SmallLabel text="адам" size={42} delay={s(0.45)} />
                <Dots delay={s(0.7)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B1.goal}>
            <Zone bottom={zb}>
              <Pill text="ортақ" />
              <GlitchWord text="МАҚСАТ" size={210} delay={s(0.35)} seed="p1a" />
              <Row width={640}>
                <SmallLabel text="қарызды жеңілдету" size={40} delay={s(1.9)} />
                <Dots delay={s(2.3)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B1.fee}>
            <Zone bottom={zb}>
              <SelectPlaque text="жиналғанда" delay={s(0.85)} size={40} />
              <div style={{ height: 8 }} />
              <GlitchWord text="ЖАРНА" size={220} delay={s(0.55)} seed="p1b" />
              <Row width={600}>
                <SmallLabel text="толық" size={40} delay={2} />
                <Dots delay={s(0.4)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B1.help}>
            <Zone bottom={zb}>
              <Pill text="бір қатысушыға" />
              <RgbCounter to={500000} size={190} delay={2} />
              <Row width={660}>
                <SmallLabel text="теңгелік көмек" size={40} delay={s(0.9)} />
                <SmallLabel text="₸" size={64} delay={s(1.1)} style={{ fontWeight: 900, color: YELLOW }} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B1.demeu}>
            <Zone bottom={zb}>
              <Pill text="әлеуметтік жоба" delay={s(0.85)} />
              <RgbWord text="ДЕМЕУ" size={230} delay={s(0.4)} seed="p1c" />
            </Zone>
          </Beat>
          <Beat range={B1.info}>
            <Zone bottom={zb}>
              <SelectPlaque text="жоба бойынша толық" delay={2} size={40} />
              <div style={{ height: 8 }} />
              <GlitchWord text="АҚПАРАТ" size={200} delay={s(1.1)} seed="p1d" />
            </Zone>
          </Beat>
        </>
      ),
      front: (
        <>
          <Beat range={[B1.people[0], B1.goal[1]]}>
            <Float x={40} y={880}>
              <Glossy3D kind="plus" size={150} delay={8} seed={1} />
            </Float>
            <Float x={790} y={1230}>
              <Glossy3D kind="cross" size={100} delay={16} seed={2} />
            </Float>
          </Beat>
          <Beat range={B1.help}>
            <Float x={50} y={900}>
              <Glossy3D kind="plus" size={130} delay={4} seed={3} />
            </Float>
          </Beat>
          <Beat range={B1.info}>
            <Float x={60} y={920}>
              <CommentIcon delay={s(1.4)} />
            </Float>
            <Float x={790} y={1230}>
              <Glossy3D kind="cross" size={100} delay={s(0.8)} seed={4} />
            </Float>
          </Beat>
        </>
      ),
    }}
  />
);

// ═════════ Видео 2 ═════════
const W2: PWord[] = [
  { t: "Күндіз", s: 0.0, e: 0.7, key: true },
  { t: "күліп", s: 0.7, e: 1.0 },
  { t: "жүресің,", s: 1.0, e: 1.46 },
  { t: "түнде", s: 1.6, e: 2.14, key: true },
  { t: "қарызыңды", s: 2.14, e: 2.72, key: true },
  { t: "ойлап", s: 2.72, e: 3.06 },
  { t: "ұйықтай", s: 3.06, e: 3.52 },
  { t: "алмайсың.", s: 3.52, e: 4.2 },
  { t: "Осы", s: 4.3, e: 4.66 },
  { t: "сезім", s: 4.66, e: 5.06, key: true },
  { t: "қаншама", s: 5.06, e: 5.46 },
  { t: "адамға", s: 5.46, e: 6.0 },
  { t: "таныс.", s: 6.0, e: 6.44 },
  { t: "Сол", s: 6.62, e: 6.92 },
  { t: "үшін", s: 6.92, e: 7.26 },
  { t: "біз", s: 7.26, e: 7.66 },
  { t: "«Демеу»", s: 7.66, e: 8.04, key: true },
  { t: "әлеуметтік", s: 8.04, e: 8.62 },
  { t: "жобасын", s: 8.62, e: 9.14 },
  { t: "құрдық.", s: 9.14, e: 9.6 },
  { t: "Бір-бірімізге", s: 9.76, e: 10.5 },
  { t: "демеу", s: 10.5, e: 10.92, key: true },
  { t: "болайық.", s: 10.92, e: 11.34, big: true },
  { t: "Бір-біріміздің", s: 11.38, e: 12.36 },
  { t: "қарызымызды", s: 12.36, e: 13.06, key: true },
  { t: "жабуға", s: 13.06, e: 13.54 },
  { t: "көмек", s: 13.54, e: 13.9, key: true },
  { t: "берейік.", s: 13.9, e: 14.32 },
  { t: "Жоба", s: 14.46, e: 14.9 },
  { t: "бойынша", s: 14.9, e: 15.26 },
  { t: "толық", s: 15.26, e: 15.68 },
  { t: "ақпарат", s: 15.68, e: 16.1, key: true },
  { t: "алу үшін", s: 16.1, e: 16.44 },
];

const P2_FRAMES = 564;
const B2 = {
  day: [s(0.3), s(1.55)],
  night: [s(1.55), s(4.25)],
  feel: [s(4.25), s(6.55)],
  demeu: [s(6.55), s(9.7)],
  together: [s(9.7), s(11.36)],
  help: [s(11.36), s(14.4)],
  info: [s(14.4), s(16.45)],
} as const;

export const P2_TOTAL = P2_FRAMES + P_OUTRO;

export const Persona2: React.FC = () => (
  <PersonaBase
    cfg={{
      dir: "p2",
      videoFrames: P2_FRAMES,
      head: { x: 660, y: 920, top: 750 },
      words: W2,
      finaleFrom: s(16.45),
      zooms: [
        [0, 1.0],
        [B2.night[0], 1.05],
        [B2.feel[0], 1.0],
        [B2.demeu[0], 1.05],
        [B2.together[0], 1.0],
        [B2.help[0], 1.06],
        [B2.info[0], 1.0],
      ],
      behind: (zb) => (
        <>
          <Beat range={B2.day}>
            <Zone bottom={zb}>
              <GlitchWord text="КҮНДІЗ" size={220} delay={2} seed="p2a" />
              <Row width={620}>
                <SmallLabel text="күліп жүресің" size={40} delay={s(0.4)} />
                <Dots delay={s(0.6)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B2.night}>
            <Zone bottom={zb}>
              <SelectPlaque text="ұйықтай алмайсың" delay={s(1.5)} size={40} />
              <div style={{ height: 8 }} />
              <GlitchWord text="ТҮНДЕ" size={230} delay={2} seed="p2b" />
              <Row width={600}>
                <SmallLabel text="қарызыңды ойлап" size={40} delay={s(0.6)} />
                <Dots delay={s(0.9)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B2.feel}>
            <Zone bottom={zb}>
              <Pill text="қаншама адамға таныс" delay={s(0.8)} />
              <GlitchWord text="СЕЗІМ" size={230} delay={s(0.35)} seed="p2c" />
            </Zone>
          </Beat>
          <Beat range={B2.demeu}>
            <Zone bottom={zb}>
              <SelectPlaque text="әлеуметтік жоба" delay={s(1.5)} size={40} />
              <div style={{ height: 8 }} />
              <RgbWord text="ДЕМЕУ" size={230} delay={s(1.1)} seed="p2d" />
              <Row width={600}>
                <SmallLabel text="сол үшін біз" size={40} delay={2} />
                <Dots delay={s(0.5)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B2.together}>
            <Zone bottom={zb}>
              <Pill text="бір-бірімізге демеу" />
              <GlitchWord text="БОЛАЙЫҚ" size={200} delay={s(0.7)} seed="p2e" />
            </Zone>
          </Beat>
          <Beat range={B2.help}>
            <Zone bottom={zb}>
              <SelectPlaque text="қарызымызды жабуға" delay={s(1.0)} size={40} />
              <div style={{ height: 8 }} />
              <RgbWord text="КӨМЕК" size={220} delay={s(2.15)} seed="p2f" />
              <Row width={600}>
                <SmallLabel text="бір-біріміздің" size={40} delay={2} />
                <SmallLabel text="берейік" size={40} delay={s(2.5)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B2.info}>
            <Zone bottom={zb}>
              <Pill text="жоба бойынша" />
              <GlitchWord text="АҚПАРАТ" size={200} delay={s(1.25)} seed="p2g" />
              <Row width={600}>
                <SmallLabel text="толық" size={40} delay={s(0.85)} />
                <Dots delay={s(1.0)} />
              </Row>
            </Zone>
          </Beat>
        </>
      ),
      front: (
        <>
          <Beat range={[B2.day[0], B2.night[1]]}>
            <Float x={40} y={900}>
              <Glossy3D kind="plus" size={150} delay={8} seed={1} />
            </Float>
            <Float x={800} y={1240}>
              <Glossy3D kind="cross" size={100} delay={16} seed={2} />
            </Float>
          </Beat>
          <Beat range={B2.together}>
            <Float x={50} y={920}>
              <Glossy3D kind="plus" size={130} delay={4} seed={3} />
            </Float>
          </Beat>
          <Beat range={B2.help}>
            <Float x={800} y={1240}>
              <Glossy3D kind="plus" size={100} delay={s(2.2)} seed={5} />
            </Float>
          </Beat>
          <Beat range={B2.info}>
            <Float x={60} y={940}>
              <CommentIcon delay={s(1.2)} />
            </Float>
          </Beat>
        </>
      ),
    }}
  />
);

// ═════════ Видео 3 ═════════
const W3: PWord[] = [
  { t: "Жаңа", s: 0.0, e: 0.46, key: true },
  { t: "жылды", s: 0.46, e: 0.72, key: true },
  { t: "тағы", s: 0.72, e: 1.06 },
  { t: "да", s: 1.06, e: 1.16 },
  { t: "қарызбен", s: 1.16, e: 1.68, key: true },
  { t: "қарсы", s: 1.68, e: 2.1 },
  { t: "аласың ба?", s: 2.1, e: 2.64 },
  { t: "Балаларыңа", s: 2.94, e: 3.44, key: true },
  { t: "көбірек", s: 3.44, e: 3.88 },
  { t: "көңіл", s: 3.88, e: 4.24 },
  { t: "бөліп,", s: 4.24, e: 4.54 },
  { t: "қарыздан", s: 4.6, e: 5.16, key: true },
  { t: "арылғың", s: 5.16, e: 5.66 },
  { t: "келе ме?", s: 5.66, e: 6.04 },
  { t: "Бір-бірімізге", s: 6.22, e: 6.96 },
  { t: "қолдау", s: 6.96, e: 7.32, key: true },
  { t: "көрсетейік.", s: 7.32, e: 7.94, big: true },
  { t: "2027", s: 8.24, e: 8.96, key: true },
  { t: "жылға", s: 8.96, e: 9.58 },
];

const P3_FRAMES = 348;
const B3 = {
  newYear: [s(0.3), s(1.15)],
  debt: [s(1.15), s(2.9)],
  kids: [s(2.9), s(4.58)],
  free: [s(4.58), s(6.15)],
  support: [s(6.15), s(8.15)],
  year: [s(8.15), s(9.85)],
} as const;

export const P3_TOTAL = P3_FRAMES + P_OUTRO;

export const Persona3: React.FC = () => (
  <PersonaBase
    cfg={{
      dir: "p3",
      videoFrames: P3_FRAMES,
      head: { x: 620, y: 900, top: 725 },
      words: W3,
      finaleFrom: s(9.85),
      finale: { top: "жаңа үмітпен", card: "2027", bottom: "қадам басайық", cardFontScale: 0.36, icon: false },
      zooms: [
        [0, 1.0],
        [B3.debt[0], 1.05],
        [B3.kids[0], 1.0],
        [B3.free[0], 1.05],
        [B3.support[0], 1.0],
        [B3.year[0], 1.06],
      ],
      behind: (zb) => (
        <>
          <Beat range={B3.newYear}>
            <Zone bottom={zb}>
              <GlitchWord text="ЖАҢА ЖЫЛ" size={160} delay={2} perLetter={1} seed="p3a" />
              <Row width={640}>
                <SmallLabel text="тағы да" size={40} delay={s(0.45)} />
                <Dots delay={s(0.55)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B3.debt}>
            <Zone bottom={zb}>
              <SelectPlaque text="қарсы аласың ба?" delay={s(0.6)} size={40} />
              <div style={{ height: 8 }} />
              <GlitchWord text="ҚАРЫЗБЕН" size={175} delay={2} perLetter={1} seed="p3b" />
            </Zone>
          </Beat>
          <Beat range={B3.kids}>
            <Zone bottom={zb}>
              <Pill text="көбірек көңіл бөліп" delay={s(0.55)} />
              <GlitchWord text="БАЛАЛАРЫҢА" size={150} delay={2} perLetter={1} seed="p3c" />
            </Zone>
          </Beat>
          <Beat range={B3.free}>
            <Zone bottom={zb}>
              <SelectPlaque text="арылғың келе ме?" delay={s(0.6)} size={40} />
              <div style={{ height: 8 }} />
              <GlitchWord text="ҚАРЫЗДАН" size={175} delay={2} perLetter={1} seed="p3d" />
            </Zone>
          </Beat>
          <Beat range={B3.support}>
            <Zone bottom={zb}>
              <Pill text="бір-бірімізге" />
              <RgbWord text="ҚОЛДАУ" size={210} delay={s(0.8)} seed="p3e" />
              <Row width={620}>
                <SmallLabel text="көрсетейік" size={40} delay={s(1.2)} />
                <Dots delay={s(1.4)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B3.year}>
            <Zone bottom={zb}>
              <Counter from={2000} to={2027} duration={s(0.7)} size={230} delay={s(0.1)} noFormat />
              <Row width={560}>
                <SmallLabel text="жылға" size={42} delay={s(0.8)} />
                <Dots delay={s(1.0)} />
              </Row>
            </Zone>
          </Beat>
        </>
      ),
      front: (
        <>
          <Beat range={[B3.newYear[0], B3.debt[1]]}>
            <Float x={40} y={880}>
              <Glossy3D kind="plus" size={150} delay={8} seed={1} />
            </Float>
            <Float x={790} y={1230}>
              <Glossy3D kind="cross" size={100} delay={16} seed={2} />
            </Float>
          </Beat>
          <Beat range={B3.support}>
            <Float x={50} y={900}>
              <Glossy3D kind="plus" size={130} delay={s(0.8)} seed={3} />
            </Float>
            <Float x={800} y={1240}>
              <Glossy3D kind="plus" size={90} delay={s(1.1)} seed={4} />
            </Float>
          </Beat>
        </>
      ),
    }}
  />
);

// ═════════ Видео 4 (жер, 14 990 ₸) ═════════
const W4: PWord[] = [
  { t: "2027", s: 0.0, e: 0.72, key: true },
  { t: "жылы,", s: 0.72, e: 1.9 },
  { t: "сіз", s: 1.92, e: 2.16 },
  { t: "мемлекеттен", s: 2.16, e: 3.04 },
  { t: "кезексіз", s: 3.04, e: 3.54, key: true },
  { t: "жерді", s: 3.54, e: 4.1, key: true },
  { t: "14 990", s: 4.1, e: 5.54, key: true },
  { t: "теңгеге", s: 5.54, e: 5.98 },
  { t: "ала", s: 5.98, e: 6.22 },
  { t: "аласыз.", s: 6.22, e: 6.66, big: true },
  { t: "Иә,", s: 6.88, e: 7.04 },
  { t: "достар,", s: 7.16, e: 7.5 },
  { t: "кезек", s: 7.76, e: 8.02, key: true },
  { t: "күтпей", s: 8.02, e: 8.44, key: true },
  { t: "14 990", s: 8.44, e: 9.7, key: true },
  { t: "теңгеге", s: 9.7, e: 10.26 },
  { t: "Қазақстанның", s: 10.26, e: 11.04 },
  { t: "кез келген", s: 11.04, e: 11.6, key: true },
  { t: "облысынан,", s: 11.6, e: 12.24 },
  { t: "кез келген", s: 12.28, e: 12.84, key: true },
  { t: "ауданнан", s: 12.84, e: 13.4 },
  { t: "жер", s: 13.4, e: 13.7, key: true },
  { t: "алуға", s: 13.7, e: 14.16 },
  { t: "болады.", s: 14.16, e: 14.6, big: true },
  { t: "Жер", s: 14.78, e: 15.08, key: true },
  { t: "бойынша", s: 15.08, e: 15.44 },
  { t: "толық", s: 15.44, e: 15.86 },
  { t: "ақпарат", s: 15.86, e: 16.24, key: true },
  { t: "алу үшін", s: 16.24, e: 16.66 },
  { t: "комментарийге", s: 16.66, e: 17.46 },
  { t: "«жер»", s: 17.46, e: 17.7, key: true },
  { t: "сөзін,", s: 17.7, e: 18.32 },
  { t: "немесе", s: 18.52, e: 18.88 },
  { t: "маған", s: 18.88, e: 19.26 },
  { t: "директке", s: 19.26, e: 19.76, key: true },
  { t: "жазыңыз.", s: 19.76, e: 20.06, big: true },
];

const P4_FRAMES = 610;
const B4 = {
  year: [s(0.3), s(1.9)],
  noQueue: [s(1.9), s(4.05)],
  price: [s(4.05), s(6.8)],
  wait: [s(6.8), s(8.4)],
  price2: [s(8.4), s(10.2)],
  region: [s(10.2), s(12.25)],
  land: [s(12.25), s(14.7)],
  info: [s(14.7), s(16.65)],
  direct: [s(18.5), P4_FRAMES],
} as const;

export const P4_TOTAL = P4_FRAMES + P_OUTRO;

const ZB4 = 450; // нижняя граница больших слов: голова (верх ≈354 px) перекрывает их низ

export const Persona4: React.FC = () => (
  <PersonaBase
    cfg={{
      dir: "p4",
      videoFrames: P4_FRAMES,
      head: { x: 480, y: 560, top: 354 },
      headline: false,
      zoneBottom: ZB4,
      words: W4,
      finaleFrom: s(16.65),
      finales: [
        { from: s(16.65), to: s(18.5), text: { top: "комментарийге", card: "ЖЕР", bottom: "сөзін қалдырыңыз", cardFontScale: 0.42 } },
        { from: P4_FRAMES, text: { top: "комментарийге «жер»", card: "ЖЕР", bottom: "немесе директке жазыңыз", cardFontScale: 0.42 } },
      ],
      zooms: [
        [0, 1.0],
        [B4.noQueue[0], 1.05],
        [B4.price[0], 1.0],
        [B4.wait[0], 1.05],
        [B4.price2[0], 1.0],
        [B4.region[0], 1.05],
        [B4.land[0], 1.0],
        [B4.info[0], 1.05],
        [B4.direct[0], 1.0],
      ],
      behind: (zb) => (
        <>
          <Beat range={B4.year}>
            <Zone bottom={zb}>
              <Counter from={2000} to={2027} duration={s(0.6)} size={250} delay={2} noFormat />
              <Row width={860}>
                <SmallLabel text="жылы" size={42} delay={s(0.5)} />
                <Dots delay={s(0.7)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B4.noQueue}>
            <Zone bottom={zb}>
              <SelectPlaque text="мемлекеттен" delay={s(0.25)} size={40} />
              <div style={{ height: 8 }} />
              <GlitchWord text="КЕЗЕКСІЗ" size={200} delay={s(1.1)} perLetter={1} seed="p4a" />
              <Row width={860}>
                <SmallLabel text="жер" size={42} delay={s(1.65)} />
                <Dots delay={s(1.8)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B4.price}>
            <Zone bottom={zb}>
              <Pill text="жерді" />
              <RgbCounter to={14990} size={220} delay={2} />
              <Row width={860}>
                <SmallLabel text="теңгеге" size={42} delay={s(1.5)} />
                <SmallLabel text="₸" size={66} delay={s(1.6)} style={{ fontWeight: 900, color: YELLOW }} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B4.wait}>
            <Zone bottom={zb}>
              <SelectPlaque text="иә, достар" delay={2} size={40} />
              <div style={{ height: 8 }} />
              <Pill text="кезек" delay={s(0.9)} />
              <GlitchWord text="КҮТПЕЙ" size={220} delay={s(1.2)} perLetter={1} seed="p4b" />
            </Zone>
          </Beat>
          <Beat range={B4.price2}>
            <Zone bottom={zb}>
              <Pill text="кезек күтпей" />
              <RgbCounter to={14990} size={220} delay={2} />
              <Row width={860}>
                <SmallLabel text="теңгеге" size={42} delay={s(1.3)} />
                <Dots delay={s(1.4)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B4.region}>
            <Zone bottom={zb}>
              <Pill text="Қазақстанның" />
              <GlitchWord text="КЕЗ КЕЛГЕН" size={170} delay={s(0.8)} perLetter={1} seed="p4c" />
              <Row width={860}>
                <SmallLabel text="облысынан" size={42} delay={s(1.4)} />
                <Dots delay={s(1.6)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B4.land}>
            <Zone bottom={zb}>
              <SelectPlaque text="кез келген ауданнан" delay={2} size={40} />
              <div style={{ height: 8 }} />
              <RgbWord text="ЖЕР" size={270} delay={s(1.1)} seed="p4d" />
              <Row width={860}>
                <SmallLabel text="алуға" size={42} delay={s(1.45)} />
                <SmallLabel text="болады" size={42} delay={s(1.9)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B4.info}>
            <Zone bottom={zb}>
              <Pill text="жер бойынша" />
              <GlitchWord text="АҚПАРАТ" size={210} delay={s(1.1)} perLetter={1} seed="p4e" />
              <Row width={860}>
                <SmallLabel text="толық" size={42} delay={s(0.75)} />
                <Dots delay={s(0.9)} />
              </Row>
            </Zone>
          </Beat>
          <Beat range={B4.direct}>
            <Zone bottom={zb}>
              <SelectPlaque text="немесе маған" delay={2} size={40} />
              <div style={{ height: 8 }} />
              <RgbWord text="ДИРЕКТКЕ" size={190} delay={s(0.7)} seed="p4f" />
              <Row width={860}>
                <SmallLabel text="жазыңыз" size={42} delay={s(1.2)} />
                <Dots delay={s(1.3)} />
              </Row>
            </Zone>
          </Beat>
        </>
      ),
      front: (
        <>
          <Beat range={[B4.year[0], B4.price[1]]}>
            <Float x={40} y={760}>
              <Glossy3D kind="plus" size={150} delay={8} seed={1} />
            </Float>
            <Float x={790} y={1010}>
              <Glossy3D kind="cross" size={100} delay={16} seed={2} />
            </Float>
          </Beat>
          <Beat range={B4.region}>
            <Float x={50} y={780}>
              <Glossy3D kind="plus" size={130} delay={4} seed={3} />
            </Float>
          </Beat>
          <Beat range={B4.land}>
            <Float x={800} y={1020}>
              <Glossy3D kind="plus" size={100} delay={s(1.1)} seed={4} />
            </Float>
          </Beat>
          <Beat range={B4.direct}>
            <Float x={60} y={800}>
              <CommentIcon delay={s(0.6)} />
            </Float>
          </Beat>
        </>
      ),
    }}
  />
);
