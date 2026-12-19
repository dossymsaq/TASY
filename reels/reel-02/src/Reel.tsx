import React from 'react';
import '@fontsource/fira-sans-extra-condensed/800.css';
import '@fontsource/fira-sans-extra-condensed/900.css';
import '@fontsource/montserrat/600.css';
import '@fontsource/montserrat/700.css';
import '@fontsource/montserrat/800.css';
import {AbsoluteFill, Audio, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {CHUNKS, SFX, SHOTS, Shot, TOP_H, W} from './data';
import {CARDS, TOP} from './shots';
import {BODY, beigeBg, redBg} from './ui';

const BOTTOM_H = 1920 - TOP_H;

const Speaker: React.FC<{shot: Shot; full?: boolean}> = ({shot, full}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const len = (shot.to - shot.from) * fps;
	const s = full ? 1.12 + 0.1 * Math.min(1, frame / len) : 1.12;
	const w = W * s;
	const h = 1920 * s;
	return (
		<OffthreadVideo
			src={staticFile('speaker.mp4')}
			startFrom={Math.round(shot.from * fps)}
			muted
			style={{position: 'absolute', width: w, height: h, left: (W - w) / 2, top: full ? 0 : -0.06 * h, maxWidth: 'none'}}
		/>
	);
};

const ShotView: React.FC<{shot: Shot}> = ({shot}) => {
	if (shot.layout === 'speaker') {
		return (
			<AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
				<Speaker shot={shot} full />
			</AbsoluteFill>
		);
	}
	if (shot.layout.startsWith('card')) {
		const C = CARDS[shot.kind];
		return (
			<AbsoluteFill style={shot.layout === 'card-red' ? redBg : beigeBg}>
				<C base={shot.from} />
			</AbsoluteFill>
		);
	}
	const T = TOP[shot.kind];
	return (
		<AbsoluteFill>
			<div style={{position: 'absolute', left: 0, top: 0, width: W, height: TOP_H, overflow: 'hidden', ...redBg}}>
				<T base={shot.from} />
			</div>
			<div style={{position: 'absolute', left: 0, top: TOP_H, width: W, height: BOTTOM_H, overflow: 'hidden', background: '#000'}}>
				<Speaker shot={shot} />
				<div style={{position: 'absolute', inset: 0, boxShadow: 'inset 0 30px 40px -20px rgba(0,0,0,.6)'}} />
			</div>
		</AbsoluteFill>
	);
};

const Captions: React.FC = () => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const t = frame / fps;
	const shot = SHOTS.find((s) => t >= s.from && t < s.to) ?? SHOTS[SHOTS.length - 1];
	if (shot.layout.startsWith('card')) return null;
	const c = CHUNKS.find((k) => t >= k.from && t < k.to);
	if (!c) return null;
	const p = spring({frame: frame - Math.round(c.from * fps), fps, config: {damping: 12, stiffness: 260, mass: 0.6}});
	const y = shot.layout === 'split' ? TOP_H : 1290;
	return (
		<div style={{position: 'absolute', left: 0, right: 0, top: y, transform: 'translateY(-50%)', display: 'flex', justifyContent: 'center'}}>
			<div
				style={{
					fontFamily: BODY,
					fontWeight: 800,
					fontSize: 66,
					color: '#fff',
					textTransform: 'lowercase',
					textShadow: '0 4px 14px rgba(0,0,0,.85), 0 0 3px rgba(0,0,0,.9)',
					transform: `scale(${0.75 + 0.25 * p})`,
					whiteSpace: 'nowrap',
				}}
			>
				{c.text}
			</div>
		</div>
	);
};

export const Reel: React.FC = () => {
	const {fps} = useVideoConfig();
	return (
		<AbsoluteFill style={{background: '#000'}}>
			{SHOTS.map((s, i) => (
				<Sequence key={i} from={Math.round(s.from * fps)} durationInFrames={Math.round((s.to - s.from) * fps) + 1}>
					<ShotView shot={s} />
				</Sequence>
			))}
			<Captions />
			<Audio src={staticFile('speaker.mp4')} />
			{SFX.map(([t, file, vol], i) => (
				<Sequence key={'s' + i} from={Math.max(0, Math.round(t * fps))} durationInFrames={20}>
					<Audio src={staticFile(file)} volume={vol} />
				</Sequence>
			))}
		</AbsoluteFill>
	);
};
