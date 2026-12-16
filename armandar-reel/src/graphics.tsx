import React from "react";
import { Easing, interpolate, random, useCurrentFrame } from "remotion";
import { loadFont as loadOswald } from "@remotion/google-fonts/Oswald";
import { loadFont as loadMontserrat } from "@remotion/google-fonts/Montserrat";

export const { fontFamily: TITLE_FONT } = loadOswald("normal", {
  weights: ["700"],
  subsets: ["cyrillic", "cyrillic-ext", "latin"],
});
export const { fontFamily: BODY_FONT } = loadMontserrat("normal", {
  weights: ["600", "800", "900"],
  subsets: ["cyrillic", "cyrillic-ext", "latin"],
});

export const CL = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const OUT = Easing.bezier(0.16, 1, 0.3, 1);

export const YELLOW = "#FFD23F";
export const ORANGE = "#FF7A1A";
export const RED = "#F2471C";
export const GRADIENT = `linear-gradient(180deg, ${YELLOW} 0%, ${ORANGE} 55%, ${RED} 100%)`;

const gradientText: React.CSSProperties = {
  backgroundImage: GRADIENT,
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
};

/** Огромное слово, которое «собирается» по буквам с пиксельным глитчем. */
export const GlitchWord: React.FC<{
  text: string;
  delay?: number;
  size: number;
  perLetter?: number;
  seed?: string;
}> = ({ text, delay = 0, size, perLetter = 2, seed = "g" }) => {
  const frame = useCurrentFrame() - delay;
  const letters = text.split("");
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        fontFamily: TITLE_FONT,
        fontWeight: 700,
        fontSize: size,
        lineHeight: 0.9,
        letterSpacing: -2,
        filter: "drop-shadow(0 0 28px rgba(255,110,0,0.55)) drop-shadow(0 8px 18px rgba(0,0,0,0.45))",
      }}
    >
      {letters.map((ch, i) => {
        const appear = i * perLetter;
        const local = frame - appear;
        const visible = local >= 0;
        const glitching = local >= 0 && local < 4;
        const jx = glitching ? (random(`${seed}-x-${i}-${local}`) - 0.5) * 30 : 0;
        const jy = glitching ? (random(`${seed}-y-${i}-${local}`) - 0.5) * 16 : 0;
        return (
          <span key={i} style={{ position: "relative", display: "inline-block" }}>
            <span
              style={{
                ...gradientText,
                opacity: visible ? 1 : 0,
                translate: `${jx}px ${jy}px`,
                display: "inline-block",
                whiteSpace: "pre",
              }}
            >
              {ch}
            </span>
            {glitching ? (
              <span
                style={{
                  position: "absolute",
                  left: `${random(`${seed}-b-${i}`) * 70}%`,
                  top: `${20 + random(`${seed}-c-${i}`) * 50}%`,
                  width: size * 0.16,
                  height: size * 0.16,
                  background: YELLOW,
                  opacity: 0.9,
                }}
              />
            ) : null}
          </span>
        );
      })}
    </div>
  );
};

/** Плашка с градиентом и угловыми маркерами, как выделенный объект в редакторе. */
export const SelectPlaque: React.FC<{ text: string; delay?: number; size?: number }> = ({
  text,
  delay = 0,
  size = 46,
}) => {
  const frame = useCurrentFrame() - delay;
  const reveal = interpolate(frame, [0, 12], [0, 100], { ...CL, easing: OUT });
  const dot = (pos: React.CSSProperties) => (
    <div
      style={{
        position: "absolute",
        width: 16,
        height: 16,
        borderRadius: 8,
        background: "#fff",
        boxShadow: "0 0 10px rgba(255,200,80,0.9)",
        ...pos,
      }}
    />
  );
  return (
    <div
      style={{
        position: "relative",
        display: "inline-block",
        padding: "10px 30px",
        border: "3px solid #FFE08A",
        background: `linear-gradient(90deg, ${ORANGE}, ${YELLOW})`,
        clipPath: `inset(-20px ${100 - reveal}% -20px -20px)`,
        fontFamily: BODY_FONT,
        fontWeight: 800,
        fontSize: size,
        color: "#fff",
        textShadow: "0 2px 6px rgba(150,40,0,0.6)",
        opacity: frame < 0 ? 0 : 1,
      }}
    >
      {text}
      {dot({ left: -9, top: -9 })}
      {dot({ right: -9, top: -9 })}
      {dot({ left: -9, bottom: -9 })}
      {dot({ right: -9, bottom: -9 })}
    </div>
  );
};

/** Жёлтая «пилюля» над цифрой. */
export const Pill: React.FC<{ text: string; delay?: number; size?: number }> = ({ text, delay = 0, size = 40 }) => {
  const frame = useCurrentFrame() - delay;
  return (
    <div
      style={{
        display: "inline-block",
        padding: "6px 26px",
        borderRadius: 999,
        background: `linear-gradient(180deg, #FFE45C, ${YELLOW})`,
        color: "#7A2E00",
        fontFamily: BODY_FONT,
        fontWeight: 800,
        fontSize: size,
        boxShadow: "0 0 24px rgba(255,200,40,0.6)",
        scale: interpolate(frame, [0, 10], [0, 1], { ...CL, easing: Easing.spring({ damping: 12 }), output: "perceptual-scale" }),
      }}
    >
      {text}
    </div>
  );
};

/** Мелкая белая подпись. */
export const SmallLabel: React.FC<{ text: string; delay?: number; size?: number; style?: React.CSSProperties }> = ({
  text,
  delay = 0,
  size = 44,
  style,
}) => {
  const frame = useCurrentFrame() - delay;
  return (
    <div
      style={{
        fontFamily: BODY_FONT,
        fontWeight: 600,
        fontSize: size,
        color: "#fff",
        textShadow: "0 3px 10px rgba(0,0,0,0.7)",
        opacity: interpolate(frame, [0, 8], [0, 1], CL),
        translate: interpolate(frame, [0, 10], ["0px 20px", "0px 0px"], { ...CL, easing: OUT }),
        ...style,
      }}
    >
      {text}
    </div>
  );
};

/** Две точки-акцента «••». */
export const Dots: React.FC<{ delay?: number }> = ({ delay = 0 }) => {
  const frame = useCurrentFrame() - delay;
  return (
    <div style={{ display: "flex", gap: 10 }}>
      {[0, 1].map((i) => (
        <div
          key={i}
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            background: GRADIENT,
            boxShadow: "0 0 14px rgba(255,150,0,0.8)",
            scale: interpolate(frame, [i * 3, i * 3 + 8], [0, 1], { ...CL, easing: Easing.spring({ damping: 10 }) }),
          }}
        />
      ))}
    </div>
  );
};

/** Объёмный глянцевый «+» или «×». */
export const Glossy3D: React.FC<{ kind: "plus" | "cross"; size: number; delay?: number; seed: number }> = ({
  kind,
  size,
  delay = 0,
  seed,
}) => {
  const frame = useCurrentFrame() - delay;
  const bar = (rot: number): React.CSSProperties => ({
    position: "absolute",
    left: "50%",
    top: "50%",
    width: size,
    height: size * 0.32,
    marginLeft: -size / 2,
    marginTop: -size * 0.16,
    borderRadius: size * 0.16,
    background: `linear-gradient(160deg, #FFF3B0 0%, ${YELLOW} 30%, ${ORANGE} 80%, #C9440E 100%)`,
    boxShadow: `inset 0 ${size * 0.05}px ${size * 0.06}px rgba(255,255,255,0.75), inset 0 -${size * 0.05}px ${size * 0.08}px rgba(150,40,0,0.55)`,
    rotate: `${rot}deg`,
  });
  const base = kind === "cross" ? 45 : 0;
  return (
    <div
      style={{
        position: "relative",
        width: size,
        height: size,
        filter: "drop-shadow(0 18px 22px rgba(0,0,0,0.45)) drop-shadow(0 0 20px rgba(255,170,0,0.45))",
        scale: interpolate(frame, [0, 14], [0, 1], { ...CL, easing: Easing.spring({ damping: 9 }), output: "perceptual-scale" }),
        rotate: `${Math.sin((frame + seed * 20) / 22) * 10}deg`,
        translate: `0px ${Math.sin((frame + seed * 13) / 18) * 12}px`,
      }}
    >
      <div style={bar(base)} />
      <div style={bar(base + 90)} />
    </div>
  );
};

const formatNumber = (n: number) =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** Счётчик цифр с RGB-сдвигом. */
export const Counter: React.FC<{
  from: number;
  to: number;
  duration: number;
  size: number;
  delay?: number;
  noFormat?: boolean;
}> = ({ from, to, duration, size, delay = 0, noFormat }) => {
  const frame = useCurrentFrame() - delay;
  const value = interpolate(frame, [0, duration], [from, to], { ...CL, easing: Easing.bezier(0.1, 0.7, 0.2, 1) });
  const settling = frame < duration + 6;
  const shift = settling ? 6 + Math.abs(Math.sin(frame * 1.7)) * 6 : Math.max(0, Math.sin(frame / 5)) * 4;
  return (
    <div
      style={{
        fontFamily: TITLE_FONT,
        fontWeight: 700,
        fontSize: size,
        lineHeight: 0.95,
        letterSpacing: -2,
        whiteSpace: "nowrap",
        filter: `drop-shadow(${shift}px 0 0 rgba(255,0,70,0.55)) drop-shadow(${-shift}px 0 0 rgba(0,120,255,0.5)) drop-shadow(0 0 30px rgba(255,120,0,0.6))`,
        opacity: interpolate(frame, [0, 4], [0, 1], CL),
        scale: interpolate(frame, [0, 10], [1.25, 1], { ...CL, easing: OUT }),
      }}
    >
      <span style={gradientText}>{noFormat ? Math.round(value).toString() : formatNumber(value)}</span>
    </div>
  );
};

/** Стеклянная 3D-карточка с цифрой. */
export const GlassCard: React.FC<{ label: string; size: number; delay?: number; fontScale?: number }> = ({
  label,
  size,
  delay = 0,
  fontScale = 0.7,
}) => {
  const frame = useCurrentFrame() - delay;
  const ry = interpolate(frame, [0, 18], [-70, -14], { ...CL, easing: OUT }) + Math.sin(frame / 20) * 6;
  return (
    <div style={{ perspective: 1200 }}>
      <div
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.22,
          background: "linear-gradient(145deg, rgba(255,230,150,0.85), rgba(255,140,40,0.55) 60%, rgba(230,80,20,0.7))",
          border: "3px solid rgba(255,255,255,0.55)",
          boxShadow: "inset 0 10px 30px rgba(255,255,255,0.5), 0 30px 60px rgba(0,0,0,0.45), 0 0 40px rgba(255,140,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: TITLE_FONT,
          fontWeight: 700,
          fontSize: size * fontScale,
          color: "#fff",
          textShadow: "0 6px 0 rgba(170,170,190,0.9), 0 10px 20px rgba(0,0,0,0.35)",
          transform: `rotateY(${ry}deg) rotateX(10deg) rotateZ(${interpolate(frame, [0, 18], [-20, -8], { ...CL, easing: OUT })}deg)`,
          scale: interpolate(frame, [0, 12], [0.3, 1], { ...CL, easing: Easing.spring({ damping: 11 }), output: "perceptual-scale" }),
        }}
      >
        {label}
      </div>
    </div>
  );
};

/** Полутоновая сетка из точек (для входа). SVG-паттерн: CSS-вариант ломает растеризацию Chromium. */
export const Halftone: React.FC<{ opacity: number; color?: string; dot?: number }> = ({
  opacity,
  color = YELLOW,
  dot = 14,
}) =>
  opacity <= 0 ? null : (
    <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity }}>
      <defs>
        <pattern id="halftone" width={dot} height={dot} patternUnits="userSpaceOnUse">
          <circle cx={dot / 2} cy={dot / 2} r={dot * 0.32} fill={color} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#halftone)" />
    </svg>
  );
