import React from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig, Easing} from 'remotion';

export const RED = '#8A0710';
export const BEIGE = '#EDE1DE';
export const BLUE = '#1E2FD0';
export const HEAD = "'Fira Sans Extra Condensed', sans-serif";
export const BODY = "'Montserrat', sans-serif";

export const redBg: React.CSSProperties = {
	backgroundColor: '#4A0405',
	backgroundImage:
		'radial-gradient(rgba(255,255,255,0.13) 2px, transparent 2.6px), radial-gradient(circle at 50% 38%, #9A0812 0%, #5C0407 55%, #260202 100%)',
	backgroundSize: '28px 28px, 100% 100%',
};
export const beigeBg: React.CSSProperties = {
	backgroundColor: BEIGE,
	backgroundImage:
		'radial-gradient(rgba(138,7,16,0.16) 2px, transparent 2.6px), radial-gradient(circle at 50% 40%, #F6EEEC 0%, #E6D7D3 100%)',
	backgroundSize: '28px 28px, 100% 100%',
};

/** Local time helpers inside a shot. `base` = shot start (s). */
export const useT = (base: number) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const f = (abs: number) => frame - Math.round((abs - base) * fps);
	const pop = (abs: number, damping = 11) =>
		spring({frame: f(abs), fps, config: {damping, stiffness: 190, mass: 0.7}});
	const lin = (abs: number, dur: number, ease = Easing.out(Easing.cubic)) =>
		interpolate(f(abs), [0, dur * fps], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease});
	return {frame, fps, f, pop, lin};
};

export const Pill: React.FC<{
	children: React.ReactNode;
	scale?: number;
	style?: React.CSSProperties;
	size?: number;
	dark?: boolean;
}> = ({children, scale = 1, style, size = 46, dark}) => (
	<div
		style={{
			display: 'inline-flex',
			alignItems: 'center',
			gap: 14,
			padding: `${size * 0.28}px ${size * 0.7}px`,
			borderRadius: 999,
			background: dark ? RED : '#fff',
			color: dark ? '#fff' : RED,
			border: `${Math.max(3, size * 0.08)}px solid ${dark ? '#fff' : RED}`,
			fontFamily: HEAD,
			fontWeight: 800,
			fontSize: size,
			letterSpacing: 1,
			textTransform: 'uppercase',
			lineHeight: 1,
			whiteSpace: 'nowrap',
			boxShadow: '0 12px 30px rgba(0,0,0,0.35)',
			transform: `scale(${scale})`,
			opacity: Math.min(1, scale * 1.5),
			...style,
		}}
	>
		{children}
	</div>
);

export const Center: React.FC<{children: React.ReactNode; style?: React.CSSProperties}> = ({children, style}) => (
	<div
		style={{
			position: 'absolute',
			inset: 0,
			display: 'flex',
			flexDirection: 'column',
			alignItems: 'center',
			justifyContent: 'center',
			...style,
		}}
	>
		{children}
	</div>
);

/** Kinetic headline: each line slides up in turn. */
export const Kinetic: React.FC<{
	lines: string[];
	color: string;
	starts: number[]; // absolute seconds per line
	base: number;
	size?: number;
	lh?: number;
}> = ({lines, color, starts, base, size = 210, lh = 0.95}) => {
	const {pop} = useT(base);
	return (
		<div style={{display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
			{lines.map((l, i) => {
				const p = pop(starts[i], 14);
				return (
					<div
						key={i}
						style={{
							fontFamily: HEAD,
							fontWeight: 900,
							fontSize: size,
							lineHeight: lh,
							color,
							textTransform: 'uppercase',
							transform: `translateY(${(1 - p) * 60}px) scale(${0.9 + 0.1 * p})`,
							opacity: Math.min(1, p * 1.4),
							textAlign: 'center',
						}}
					>
						{l}
					</div>
				);
			})}
		</div>
	);
};

export const Check: React.FC<{size?: number; color?: string}> = ({size = 40, color = RED}) => (
	<svg width={size} height={size} viewBox="0 0 24 24">
		<path d="M4 12.5l5 5L20 6.5" fill="none" stroke={color} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" />
	</svg>
);

export const Plane: React.FC<{size?: number; color?: string}> = ({size = 40, color = RED}) => (
	<svg width={size} height={size} viewBox="0 0 24 24">
		<path d="M22 2L11 13" stroke={color} strokeWidth={2.4} strokeLinecap="round" fill="none" />
		<path d="M22 2l-7 20-4-9-9-4 20-7z" stroke={color} strokeWidth={2.4} strokeLinejoin="round" fill="none" />
	</svg>
);

export const Cursor: React.FC<{size?: number}> = ({size = 90}) => (
	<svg width={size} height={size} viewBox="0 0 24 24" style={{filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.5))'}}>
		<path d="M5 2l14 11.5-6.2.8 3.7 7.3-2.9 1.4-3.6-7.4L5 20z" fill="#fff" stroke="#111" strokeWidth={1.3} strokeLinejoin="round" />
	</svg>
);
