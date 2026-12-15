import React from "react";
import { AbsoluteFill, Easing, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Video } from "@remotion/media";
import { buildChunks } from "./captions";
import {
  BODY_FONT,
  CL,
  Counter,
  Dots,
  GlassCard,
  GlitchWord,
  Glossy3D,
  GRADIENT,
  Halftone,
  OUT,
  Pill,
  SelectPlaque,
  SmallLabel,
  YELLOW,
} from "./graphics";

export const FPS = 30;
export const VIDEO_SECONDS = 26;
export const OUTRO_FRAMES = 45;
export const TOTAL_FRAMES = VIDEO_SECONDS * FPS + OUTRO_FRAMES;

const s = (sec: number) => Math.round(sec * FPS);

// Сцены (биты) по речи: [начало, конец) в кадрах.
const BEATS = {
  hook: [0, s(3.7)],
  card: [s(3.9), s(6.3)],
  year: [s(6.3), s(8.75)],
  money: [s(8.8), s(11.58)],
  colors: [s(11.6), s(17.15)],
  extras: [s(17.18), s(22.28)],
  cta: [s(22.28), s(VIDEO_SECONDS)],
} as const;

// «Джамп-зум»: на каждом бите камера чуть меняет крупность.
const ZOOMS: [number, number][] = [
  [0, 1.0],
  [BEATS.card[0], 1.08],
  [BEATS.year[0], 1.0],
  [BEATS.money[0], 1.1],
  [BEATS.colors[0], 1.0],
  [BEATS.extras[0], 1.07],
  [BEATS.cta[0], 1.0],
];

const zoomAt = (frame: number) => {
  let current = ZOOMS[0];
  let prev = ZOOMS[0];
  for (let i = 0; i < ZOOMS.length; i++) {
    if (frame >= ZOOMS[i][0]) {
      prev = ZOOMS[Math.max(0, i - 1)];
      current = ZOOMS[i];
    }
  }
  return interpolate(frame, [current[0], current[0] + 6], [prev[1], current[1]], { ...CL, easing: OUT });
};

/** Обёртка бита: быстрый глитч-выход в последних кадрах. */
const Beat: React.FC<{ range: readonly [number, number]; children: React.ReactNode }> = ({ range, children }) => (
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
        translate: `${exit > 0 ? Math.sin(frame * 3) * 24 * exit : 0}px ${-40 * exit}px`,
        filter: exit > 0 ? `blur(${exit * 8}px)` : undefined,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

/** Верхняя зона заголовков (над лицом, на потолке салона). */
const Top: React.FC<{ top?: number; children: React.ReactNode }> = ({ top = 110, children }) => (
  <AbsoluteFill style={{ top, display: "flex", flexDirection: "column", alignItems: "center" }}>{children}</AbsoluteFill>
);

const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const chunks = React.useMemo(() => buildChunks(), []);
  const chunk = chunks.find((c, i) => t >= c.start && t < (chunks[i + 1]?.start ?? c.end + 0.4));
  if (!chunk || t > chunk.end + 0.6) return null;
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 430 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "baseline",
          gap: "4px 26px",
          maxWidth: 900,
          fontFamily: BODY_FONT,
          fontWeight: 800,
          textAlign: "center",
        }}
      >
        {chunk.words.map((w, i) => {
          const local = frame - w.start * FPS;
          if (local < 0) return null;
          const active = t >= w.start && t < w.end;
          return (
            <span
              key={i}
              style={{
                fontSize: w.key ? 74 : 60,
                color: w.key ? YELLOW : "#fff",
                textShadow: "0 0 3px rgba(0,0,0,0.9), 0 4px 14px rgba(0,0,0,0.75)",
                display: "inline-block",
                scale: interpolate(local, [0, 5], [0.6, active ? 1.04 : 1], {
                  ...CL,
                  easing: Easing.spring({ damping: 12 }),
                }),
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const Swatch: React.FC<{ color: string; delay: number }> = ({ color, delay }) => {
  const frame = useCurrentFrame() - delay;
  return (
    <div
      style={{
        width: 110,
        height: 110,
        borderRadius: 30,
        background: color,
        border: "5px solid #fff",
        boxShadow: "0 12px 30px rgba(0,0,0,0.4), 0 0 26px rgba(255,180,60,0.6)",
        scale: interpolate(frame, [0, 10], [0, 1], { ...CL, easing: Easing.spring({ damping: 10 }), output: "perceptual-scale" }),
        rotate: `${interpolate(frame, [0, 12], [-30, 0], { ...CL, easing: OUT })}deg`,
      }}
    />
  );
};

const Arrow: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        width: 130,
        height: 130,
        borderRadius: 65,
        background: GRADIENT,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 0 40px rgba(255,140,0,0.7), 0 14px 30px rgba(0,0,0,0.4)",
        translate: `0px ${Math.abs(Math.sin(frame / 6)) * 30}px`,
        scale: interpolate(frame, [0, 10], [0, 1], { ...CL, easing: Easing.spring({ damping: 10 }) }),
      }}
    >
      <svg width="70" height="70" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 4v15M5 12l7 7 7-7" />
      </svg>
    </div>
  );
};

const Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const a = frame * 2.2;
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at ${40 + Math.sin(a / 30) * 20}% ${35 + Math.cos(a / 25) * 15}%, #FFC24A 0%, transparent 45%),
          radial-gradient(circle at ${70 + Math.cos(a / 20) * 15}% ${70 + Math.sin(a / 22) * 10}%, #FF8A2A 0%, transparent 50%),
          linear-gradient(160deg, #E8511C, #B8300F)`,
        alignItems: "center",
        justifyContent: "center",
        gap: 40,
        opacity: interpolate(frame, [0, 6], [0, 1], CL),
      }}
    >
      <GlassCard label="2027" size={360} delay={2} />
      <div style={{ fontFamily: BODY_FONT, fontWeight: 900, fontSize: 86, color: "#fff", textShadow: "0 6px 20px rgba(0,0,0,0.35)", textAlign: "center", lineHeight: 1.05 }}>
        АРМАНДАР
        <br />
        КАРТАСЫ
      </div>
      <SmallLabel text="тапсырыс — төмендегі нөмір бойынша" size={42} delay={10} />
    </AbsoluteFill>
  );
};

export const Reel: React.FC = () => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const videoEnd = s(VIDEO_SECONDS);

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {/* Исходное видео + тёплая цветокоррекция + джамп-зумы */}
      <Sequence durationInFrames={videoEnd} layout="absolute-fill">
        <AbsoluteFill style={{ scale: zoomAt(frame), transformOrigin: "72% 38%" }}>
          <Video
            src={staticFile("source.mp4")}
            style={{ width, height: "100%", objectFit: "cover", filter: "saturate(1.15) contrast(1.07) sepia(0.12) brightness(0.98)" }}
          />
        </AbsoluteFill>
        <AbsoluteFill style={{ background: "rgba(255,110,20,0.10)", mixBlendMode: "soft-light" }} />
        <AbsoluteFill
          style={{
            background:
              "linear-gradient(180deg, rgba(25,6,0,0.72) 0%, rgba(25,6,0,0.35) 22%, transparent 36%, transparent 62%, rgba(20,5,0,0.55) 100%), radial-gradient(ellipse at 55% 45%, transparent 55%, rgba(40,10,0,0.45) 100%)",
          }}
        />
      </Sequence>

      {/* Вход: жёлтая полутоновая заливка + вспышка */}
      <Halftone opacity={interpolate(frame, [0, 14], [0.9, 0], CL)} dot={16} />
      <AbsoluteFill style={{ background: "#fff", opacity: interpolate(frame, [0, 4], [0.7, 0], CL) }} />

      {/* 1. Хук */}
      <Beat range={BEATS.hook}>
        <Top top={100}>
          <SelectPlaque text="сатылымға шықты!" delay={58} size={44} />
          <div style={{ height: 14 }} />
          <GlitchWord text="АРМАНДАР" size={190} delay={4} seed="a" />
          <GlitchWord text="КАРТАСЫ" size={190} delay={18} seed="b" />
          <div style={{ display: "flex", width: 760, justifyContent: "space-between", marginTop: 6 }}>
            <SmallLabel text="жаңа" size={40} delay={30} />
            <Dots delay={34} />
          </div>
        </Top>
        <div style={{ position: "absolute", left: 40, top: 640 }}>
          <Glossy3D kind="plus" size={170} delay={24} seed={1} />
        </div>
        <div style={{ position: "absolute", left: 150, top: 1000 }}>
          <Glossy3D kind="cross" size={110} delay={32} seed={2} />
        </div>
      </Beat>

      {/* 2. Что внутри: карта желаний */}
      <Beat range={BEATS.card}>
        <Top top={150}>
          <SmallLabel text="бұл картада" size={46} />
          <div style={{ height: 18 }} />
          <SelectPlaque text="✓ армандар картасы" delay={8} size={62} />
        </Top>
        <div style={{ position: "absolute", left: 40, top: 560 }}>
          <Glossy3D kind="plus" size={120} delay={10} seed={3} />
        </div>
      </Beat>

      {/* 3. План на 2027 */}
      <Beat range={BEATS.year}>
        <Top top={110}>
          <Pill text="+ жоспар" />
          <Counter from={2000} to={2027} duration={22} size={300} noFormat />
          <div style={{ display: "flex", width: 640, justifyContent: "space-between", alignItems: "center" }}>
            <SmallLabel text="жылға" size={46} delay={8} />
            <Dots delay={12} />
          </div>
        </Top>
      </Beat>

      {/* 4. Копилка на 1 000 000 ₸ */}
      <Beat range={BEATS.money}>
        <Top top={120}>
          <Pill text="копилка" />
          <Counter from={0} to={1000000} duration={34} size={235} />
          <div style={{ width: 900, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <SmallLabel text="теңгеге арналған" size={44} delay={10} />
            <SmallLabel text="₸" size={70} delay={14} style={{ fontWeight: 900, color: YELLOW }} />
          </div>
        </Top>
      </Beat>

      {/* 5. Три цвета */}
      <Beat range={BEATS.colors}>
        <Top top={120}>
          <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
            <GlassCard label="3" size={230} delay={2} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
              <GlitchWord text="ТҮСТІ" size={170} delay={10} seed="c" />
              <SmallLabel text="нұсқасы бар" size={46} delay={22} />
            </div>
          </div>
        </Top>
        <AbsoluteFill style={{ top: 470, flexDirection: "row", justifyContent: "flex-start", paddingLeft: 60, gap: 24 }}>
          <Swatch color="linear-gradient(135deg,#FFFFFF,#F5D3E3)" delay={s(14.2 - 11.6)} />
          <Swatch color="linear-gradient(135deg,#E3D7FA,#B9A3EA)" delay={s(14.2 - 11.6) + 8} />
          <Swatch color="linear-gradient(135deg,#FCE1EC,#F49DC0)" delay={s(14.2 - 11.6) + 16} />
        </AbsoluteFill>
      </Beat>

      {/* 6. В комплекте: готовые картинки + копилка */}
      <Beat range={BEATS.extras}>
        <Top top={120}>
          <SmallLabel text="картаға қоса беріледі" size={46} />
          <div style={{ height: 12 }} />
          <GlitchWord text="ДАЙЫН" size={180} delay={s(1.6)} seed="d" />
          <GlitchWord text="СУРЕТТЕР" size={150} delay={s(2.0)} seed="e" />
          <div style={{ height: 22 }} />
          <SelectPlaque text="+ копилка" delay={s(4.0)} size={58} />
        </Top>
        <div style={{ position: "absolute", left: 40, top: 760 }}>
          <Glossy3D kind="plus" size={130} delay={s(4.0)} seed={4} />
        </div>
      </Beat>

      {/* 7. CTA */}
      <Beat range={BEATS.cta}>
        <Top top={110}>
          <GlitchWord text="ТАПСЫРЫС" size={200} delay={4} seed="f" />
          <div style={{ height: 18 }} />
          <SelectPlaque text="төмендегі нөмірге жазыңыз" delay={s(1.6)} size={42} />
        </Top>
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 620 }}>
          <Sequence from={s(2.2)} layout="none">
            <Arrow />
          </Sequence>
        </AbsoluteFill>
      </Beat>

      <Sequence durationInFrames={videoEnd} layout="absolute-fill">
        <Captions />
      </Sequence>

      <Sequence from={videoEnd} durationInFrames={OUTRO_FRAMES} layout="absolute-fill">
        <Outro />
      </Sequence>
    </AbsoluteFill>
  );
};
