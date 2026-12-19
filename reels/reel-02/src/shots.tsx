import React from 'react';
import {Img, interpolate, staticFile} from 'remotion';
import kz from './kz.json';
import {ARTICLE, HAS_COVER, PRICE} from './data';
import {BEIGE, BLUE, BODY, Center, Check, Cursor, HEAD, Kinetic, Pill, Plane, RED, useT} from './ui';

type P = {base: number};

/* ---------- 1. price counter ---------- */
export const Price: React.FC<P> = ({base}) => {
	const {lin, pop} = useT(base);
	const n = Math.round(14990 * lin(0.1, 0.85));
	const pulse = 1 + 0.06 * Math.sin(Math.min(1, lin(1.12, 0.3)) * Math.PI);
	const s = n.toLocaleString('ru-RU').replace(/\u00a0/g, ' ');
	return (
		<Center style={{gap: 28, paddingTop: 30}}>
			<Pill scale={pop(0.3)} size={50}>енді</Pill>
			<div
				style={{
					fontFamily: HEAD,
					fontWeight: 900,
					fontSize: 250,
					color: '#fff',
					lineHeight: 1,
					transform: `scale(${pop(0.0, 14) * pulse})`,
					textShadow: '0 14px 40px rgba(0,0,0,.45)',
					fontVariantNumeric: 'tabular-nums',
				}}
			>
				{s} ₸
			</div>
			<div style={{fontFamily: BODY, fontWeight: 800, fontSize: 40, color: '#ffd9d9', opacity: lin(1.1, 0.3)}}>
				ғана
			</div>
		</Center>
	);
};

/* ---------- 2. Kazakhstan map ---------- */
export const KzMap: React.FC<P> = ({base}) => {
	const {lin, pop} = useT(base);
	const draw = lin(2.0, 0.7);
	const fill = lin(2.35, 0.5);
	const pin = pop(2.55, 9);
	const [ax, ay] = kz.astana;
	return (
		<Center style={{gap: 10, paddingTop: 20}}>
			<Pill scale={pop(2.5)} size={46}>мемлекеттен</Pill>
			<div style={{position: 'relative', width: kz.w, height: kz.h, transform: `scale(${0.92 + 0.08 * lin(2.0, 1.2)})`}}>
				<svg width={kz.w} height={kz.h} style={{overflow: 'visible'}}>
					<path
						d={kz.d}
						fill={`rgba(255,255,255,${0.18 * fill})`}
						stroke="#fff"
						strokeWidth={4}
						strokeLinejoin="round"
						pathLength={1}
						strokeDasharray={1}
						strokeDashoffset={1 - draw}
					/>
				</svg>
				<div
					style={{
						position: 'absolute',
						left: ax - 40,
						top: ay - 100,
						transform: `translateY(${(1 - pin) * -120}px)`,
						opacity: Math.min(1, pin * 2),
					}}
				>
					<svg width={80} height={100} viewBox="0 0 24 30">
						<path d="M12 0C5.4 0 0 5.2 0 11.7 0 20.5 12 30 12 30s12-9.5 12-18.3C24 5.2 18.6 0 12 0z" fill="#fff" />
						<circle cx={12} cy={11.5} r={4.6} fill={RED} />
					</svg>
				</div>
			</div>
		</Center>
	);
};

/* ---------- 3. card: queue struck out ---------- */
export const QueueCard: React.FC<P> = ({base}) => {
	const {pop, lin} = useT(base);
	const strike = lin(3.45, 0.25);
	return (
		<Center style={{gap: 70}}>
			<Kinetic lines={['КЕЗЕКСІЗ', 'ЖЕР']} color="#fff" starts={[3.75, 3.95]} base={base} size={230} />
			<div style={{position: 'relative', opacity: 1 - 0.45 * lin(3.75, 0.3)}}>
				<Pill scale={pop(3.2)} size={90}>кезек</Pill>
				<div
					style={{
						position: 'absolute',
						left: -20,
						top: '50%',
						height: 14,
						width: `calc(${strike * 100}% + 40px)`,
						background: RED,
						border: '4px solid #fff',
						borderRadius: 8,
						transform: 'translateY(-50%) rotate(-6deg)',
					}}
				/>
			</div>
		</Center>
	);
};

/* ---------- 5. progress bar → end of video ---------- */
export const Progress: React.FC<P> = ({base}) => {
	const {lin, pop} = useT(base);
	const p = interpolate(lin(6.5, 0.5, (x) => x), [0, 1], [0.12, 1]);
	return (
		<Center style={{gap: 40, paddingTop: 30}}>
			<div
				style={{
					width: 820,
					height: 440,
					borderRadius: 34,
					background: '#120808',
					boxShadow: '0 30px 60px rgba(0,0,0,.5)',
					position: 'relative',
					overflow: 'hidden',
					transform: `scale(${0.9 + 0.1 * pop(6.0, 14)})`,
					border: '3px solid rgba(255,255,255,.15)',
				}}
			>
				<Center>
					<div style={{width: 130, height: 130, borderRadius: 999, background: BLUE, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
						<svg width={60} height={60} viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" fill="#fff" /></svg>
					</div>
				</Center>
				<div style={{position: 'absolute', left: 40, right: 40, bottom: 44, height: 14, borderRadius: 7, background: 'rgba(255,255,255,.25)'}}>
					<div style={{width: `${p * 100}%`, height: '100%', borderRadius: 7, background: '#ff2b3a'}} />
					<div style={{position: 'absolute', left: `calc(${p * 100}% - 16px)`, top: -9, width: 32, height: 32, borderRadius: 99, background: '#fff'}} />
				</div>
			</div>
			<Pill scale={pop(6.3)} size={48}>соңында айтамын ↓</Pill>
		</Center>
	);
};

/* ---------- 7. land plot drawing ---------- */
export const Plot: React.FC<P> = ({base}) => {
	const {lin, pop} = useT(base);
	const draw = lin(9.2, 0.9);
	const pts = '150,330 330,120 640,170 690,420 300,470';
	return (
		<Center style={{gap: 26, paddingTop: 30}}>
			<div
				style={{
					width: 840,
					height: 560,
					borderRadius: 30,
					background: '#F7F2EE',
					backgroundImage:
						'linear-gradient(rgba(138,7,16,.12) 2px, transparent 2px), linear-gradient(90deg, rgba(138,7,16,.12) 2px, transparent 2px)',
					backgroundSize: '56px 56px',
					boxShadow: '0 30px 60px rgba(0,0,0,.45)',
					position: 'relative',
					transform: `rotate(${-2 + 2 * lin(9.1, 1)}deg) scale(${0.92 + 0.08 * pop(9.1, 14)})`,
				}}
			>
				<svg width={840} height={560} style={{position: 'absolute', inset: 0}}>
					<polygon points={pts} fill={`rgba(46,160,67,${0.35 * lin(9.9, 0.4)})`} stroke={RED} strokeWidth={7} strokeLinejoin="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - draw} />
					{pts.split(' ').map((p, i) => {
						const [x, y] = p.split(',').map(Number);
						return <circle key={i} cx={x} cy={y} r={12 * Math.min(1, draw * 5 - i * 0.8 > 0 ? 1 : 0)} fill={RED} />;
					})}
				</svg>
				<div style={{position: 'absolute', left: 300, top: 205, transform: `scale(${pop(10.1, 9)})`}}>
					<Pill size={42} dark>сіздің жеріңіз</Pill>
				</div>
			</div>
			<Pill scale={pop(10.5)} size={44}>
				<Check size={42} /> кезексіз
			</Pill>
		</Center>
	);
};

/* ---------- 8. card: law ---------- */
export const LawCard: React.FC<P> = ({base}) => (
	<Center>
		<Kinetic lines={['ЗАҢ', 'БОЙЫНША']} color={RED} starts={[11.62, 11.78]} base={base} size={210} lh={1.25} />
	</Center>
);

/* ---------- 9. land code document ---------- */
export const Doc: React.FC<P> = ({base}) => {
	const {lin, pop} = useT(base);
	const hl = lin(14.7, 0.6);
	const line = (w: number, i: number, highlight = false) => (
		<div key={i} style={{position: 'relative', height: 18, width: w, marginBottom: 20}}>
			{highlight && (
				<div style={{position: 'absolute', left: -8, top: -9, height: 36, width: (w + 16) * hl, background: 'rgba(255,214,0,.75)', borderRadius: 6}} />
			)}
			<div style={{position: 'absolute', inset: 0, borderRadius: 9, background: '#c9c2bf'}} />
		</div>
	);
	return (
		<Center style={{paddingTop: 30}}>
			<div
				style={{
					width: 660,
					height: 720,
					background: '#fff',
					borderRadius: 18,
					padding: '50px 56px',
					boxShadow: '0 30px 70px rgba(0,0,0,.5)',
					transform: `rotate(-3deg) translateY(${(1 - pop(13.4, 14)) * 300}px)`,
					position: 'relative',
				}}
			>
				<div style={{fontFamily: HEAD, fontWeight: 800, fontSize: 36, color: '#555', letterSpacing: 1, textAlign: 'center'}}>ҚАЗАҚСТАН РЕСПУБЛИКАСЫНЫҢ</div>
				<div style={{fontFamily: HEAD, fontWeight: 900, fontSize: 74, color: RED, textAlign: 'center', marginBottom: 34}}>ЖЕР КОДЕКСІ</div>
				{[520, 548, 480, 548, 500].map((w, i) => line(w, i, i === 1 || i === 2))}
				{[548, 430, 548, 380].map((w, i) => line(w, i + 10))}
				<div style={{position: 'absolute', right: -50, top: 300, transform: `rotate(6deg) scale(${pop(14.62, 8)})`}}>
					<Pill size={80} dark>{ARTICLE}</Pill>
				</div>
			</div>
		</Center>
	);
};

/* ---------- book cover ---------- */
export const Cover: React.FC<{w: number; h: number}> = ({w, h}) =>
	HAS_COVER ? (
		<Img src={staticFile('cover.png')} style={{width: w, height: h, objectFit: 'cover'}} />
	) : (
		<div
			style={{
				width: w,
				height: h,
				background: `linear-gradient(160deg, #B00A16 0%, ${RED} 50%, #3A0304 100%)`,
				display: 'flex',
				flexDirection: 'column',
				justifyContent: 'space-between',
				padding: w * 0.09,
				boxSizing: 'border-box',
				color: '#fff',
			}}
		>
			<div style={{fontFamily: BODY, fontWeight: 800, fontSize: w * 0.06, opacity: 0.8, letterSpacing: 2}}>ЭЛЕКТРОНДЫҚ КІТАП</div>
			<div style={{fontFamily: HEAD, fontWeight: 900, fontSize: w * 0.15, lineHeight: 0.95}}>
				МЕМЛЕКЕТТЕН КЕЗЕКСІЗ ЖЕР АЛУ
			</div>
			<div style={{fontFamily: BODY, fontWeight: 800, fontSize: w * 0.065, background: BEIGE, color: RED, borderRadius: 99, padding: `${w * 0.02}px ${w * 0.05}px`, alignSelf: 'flex-start'}}>
				толық нұсқаулық
			</div>
		</div>
	);

/* ---------- 10. book flies in (user's mockup, public/book.png) ---------- */
export const Book: React.FC<P> = ({base}) => {
	const {pop, lin} = useT(base);
	const p = pop(15.75, 13);
	const nudge = Math.sin(Math.max(0, lin(16.84, 0.5)) * Math.PI) * 30;
	const float = Math.sin(lin(15.7, 1.7, (x) => x) * Math.PI) * 10;
	const h = 760;
	return (
		<Center style={{paddingTop: 20}}>
			<Img
				src={staticFile('book.png')}
				style={{
					height: h,
					filter: 'drop-shadow(0 30px 40px rgba(0,0,0,.55))',
					transform: `translateX(${(1 - p) * 800 - nudge}px) translateY(${-float}px) rotate(${(1 - p) * 18}deg) scale(${0.85 + 0.15 * p})`,
				}}
			/>
		</Center>
	);
};

/* ---------- 11. phone with the e-book ---------- */
export const Phone: React.FC<P> = ({base}) => {
	const {pop} = useT(base);
	return (
		<Center style={{flexDirection: 'row', gap: 40, paddingTop: 20}}>
			<div
				style={{
					width: 360,
					height: 740,
					borderRadius: 56,
					background: '#111',
					padding: 14,
					boxShadow: '0 30px 70px rgba(0,0,0,.55)',
					transform: `translateY(${(1 - pop(17.4, 14)) * 400}px) rotate(-4deg)`,
				}}
			>
				<div style={{width: '100%', height: '100%', borderRadius: 44, overflow: 'hidden', background: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 70, gap: 30}}>
					<div style={{borderRadius: 10, overflow: 'hidden', boxShadow: '0 12px 24px rgba(0,0,0,.3)'}}>
						<Cover w={240} h={330} />
					</div>
					<div style={{fontFamily: HEAD, fontWeight: 900, fontSize: 38, color: '#fff', background: RED, borderRadius: 16, padding: '12px 30px'}}>САТЫП АЛУ</div>
				</div>
			</div>
			<div style={{display: 'flex', flexDirection: 'column', gap: 30, alignItems: 'flex-start'}}>
				<Pill scale={pop(18.28)} size={44}>электрондық<br />кітап</Pill>
				<Pill scale={pop(19.2)} size={64} dark>{PRICE}</Pill>
			</div>
		</Center>
	);
};

/* ---------- 12. pages flipping ---------- */
export const Pages: React.FC<P> = ({base}) => {
	const {f, fps, pop} = useT(base);
	const t = Math.max(0, f(19.9)) / fps;
	const page = (i: number) => {
		const start = 0.15 + i * 0.28;
		const k = Math.min(1, Math.max(0, (t - start) / 0.35));
		return -180 * k;
	};
	const sheet = (title: string) => (
		<div style={{padding: 40, boxSizing: 'border-box', height: '100%'}}>
			<div style={{fontFamily: HEAD, fontWeight: 900, fontSize: 44, color: RED, marginBottom: 26}}>{title}</div>
			{[300, 320, 260, 320, 290, 310, 200].map((w, i) => (
				<div key={i} style={{height: 14, width: w, borderRadius: 7, background: '#d3cbc8', marginBottom: 18, filter: 'blur(1px)'}} />
			))}
		</div>
	);
	return (
		<Center style={{perspective: 2000, paddingTop: 20}}>
			<div style={{position: 'relative', width: 800, height: 560, transform: `scale(${0.9 + 0.1 * pop(19.9, 14)})`}}>
				<div style={{position: 'absolute', left: 0, top: 0, width: 400, height: 560, background: '#fbf8f6', borderRadius: '18px 0 0 18px', boxShadow: '0 30px 60px rgba(0,0,0,.45)'}}>{sheet('1-ҚАДАМ')}</div>
				<div style={{position: 'absolute', left: 400, top: 0, width: 400, height: 560, background: '#fff', borderRadius: '0 18px 18px 0', boxShadow: '0 30px 60px rgba(0,0,0,.45)'}}>{sheet('5-ҚАДАМ')}</div>
				{[0, 1, 2].map((i) => (
					<div
						key={i}
						style={{
							position: 'absolute',
							left: 400,
							top: 0,
							width: 400,
							height: 560,
							background: i % 2 ? '#fff' : '#fbf8f6',
							borderRadius: '0 18px 18px 0',
							transformOrigin: 'left center',
							transform: `rotateY(${page(i)}deg)`,
							backfaceVisibility: 'hidden',
							boxShadow: 'inset 12px 0 20px rgba(0,0,0,.08)',
							zIndex: 10 - i,
						}}
					>
						{sheet(`${i + 2}-ҚАДАМ`)}
					</div>
				))}
				<div style={{position: 'absolute', left: 398, top: 0, width: 4, height: 560, background: 'rgba(0,0,0,.15)', zIndex: 20}} />
			</div>
		</Center>
	);
};

/* ---------- 13. card: full guide ---------- */
export const GuideCard: React.FC<P> = ({base}) => (
	<Center>
		<Kinetic lines={['ТОЛЫҚ', 'НҰСҚАУЛЫҚ']} color="#fff" starts={[21.2, 22.02]} base={base} size={168} />
	</Center>
);

/* ---------- 14. direct message chat ---------- */
export const Dm: React.FC<P> = ({base}) => {
	const {lin, pop, f, fps} = useT(base);
	const msg = 'Сәлеметсіз бе! Кітап керек';
	const typed = msg.slice(0, Math.round(msg.length * lin(23.3, 1.2, (x) => x)));
	const sent = f(24.78) >= 0;
	const sp = pop(24.78, 13);
	const dots = Math.floor((Math.max(0, f(25.0)) / fps) * 4) % 3;
	return (
		<Center style={{gap: 26, paddingTop: 30}}>
			<div style={{width: 820, height: 560, borderRadius: 34, background: '#fff', boxShadow: '0 30px 70px rgba(0,0,0,.5)', overflow: 'hidden', display: 'flex', flexDirection: 'column', transform: `scale(${0.9 + 0.1 * pop(23.0, 14)})`}}>
				<div style={{height: 110, display: 'flex', alignItems: 'center', gap: 20, padding: '0 34px', borderBottom: '2px solid #eee'}}>
					<div style={{width: 66, height: 66, borderRadius: 99, background: `linear-gradient(135deg, ${RED}, #ff6a3d)`}} />
					<div style={{fontFamily: BODY, fontWeight: 800, fontSize: 34, color: '#111'}}>Директ</div>
				</div>
				<div style={{flex: 1, padding: 34, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 18}}>
					{sent && (
						<div style={{alignSelf: 'flex-end', background: RED, color: '#fff', fontFamily: BODY, fontWeight: 700, fontSize: 36, padding: '22px 30px', borderRadius: '30px 30px 8px 30px', transform: `translateY(${(1 - sp) * 60}px)`, opacity: sp}}>
							{msg}
						</div>
					)}
					{f(25.0) >= 0 && (
						<div style={{alignSelf: 'flex-start', background: '#efefef', borderRadius: 30, padding: '24px 30px', display: 'flex', gap: 12}}>
							{[0, 1, 2].map((i) => (
								<div key={i} style={{width: 16, height: 16, borderRadius: 99, background: i === dots ? '#555' : '#bbb'}} />
							))}
						</div>
					)}
				</div>
				<div style={{height: 110, margin: '0 26px 26px', borderRadius: 55, background: '#f2f2f2', display: 'flex', alignItems: 'center', padding: '0 34px', justifyContent: 'space-between'}}>
					<div style={{fontFamily: BODY, fontWeight: 600, fontSize: 32, color: sent || typed ? '#111' : '#999'}}>{sent ? 'Хабарлама…' : typed || 'Хабарлама…'}</div>
					<div style={{transform: `scale(${sent ? 1 + 0.25 * Math.sin(Math.min(1, lin(24.78, 0.25)) * Math.PI) : 1})`}}>
						<Plane size={50} />
					</div>
				</div>
			</div>
			<Pill scale={pop(24.32)} size={46}>директке жаз</Pill>
		</Center>
	);
};

/* ---------- 15. CTA with cursor click ---------- */
export const Cta: React.FC<P> = ({base}) => {
	const {lin, pop, f, fps} = useT(base);
	const move = lin(25.45, 0.5, (x) => 1 - Math.pow(1 - x, 3));
	const press = f(26.0) >= 0 && f(26.0) < 0.2 * fps ? 0.93 : 1;
	const ripple = lin(26.0, 0.5);
	const bounce = Math.abs(Math.sin((Math.max(0, f(25.7)) / fps) * Math.PI * 2.2)) * 18;
	return (
		<Center style={{gap: 14, paddingTop: 10}}>
			<div style={{position: 'relative', transform: `scale(${pop(25.2, 12) * press * 0.9})`}}>
				<div style={{display: 'flex', alignItems: 'center', gap: 24, background: '#fff', borderRadius: 34, padding: '34px 64px', boxShadow: '0 20px 50px rgba(0,0,0,.45)', border: `6px solid ${RED}`}}>
					<Plane size={80} />
					<div style={{fontFamily: HEAD, fontWeight: 900, fontSize: 112, color: RED, lineHeight: 1}}>ДИРЕКТКЕ ЖАЗ</div>
				</div>
				{ripple > 0 && ripple < 1 && (
					<div style={{position: 'absolute', left: 620 - 150 * ripple, top: 110 - 150 * ripple, width: 300 * ripple, height: 300 * ripple, borderRadius: 999, border: `6px solid rgba(255,255,255,${1 - ripple})`}} />
				)}
				<div style={{position: 'absolute', left: interpolate(move, [0, 1], [900, 600]), top: interpolate(move, [0, 1], [420, 100]), opacity: Math.min(1, move * 3), transform: `scale(${press})`}}>
					<Cursor size={110} />
				</div>
			</div>
			<div style={{fontFamily: HEAD, fontWeight: 900, fontSize: 110, color: '#fff', transform: `translateY(${bounce}px)`, opacity: lin(25.7, 0.2), lineHeight: 1}}>↓</div>
			<Img src={staticFile('banner.png')} style={{width: 760, transform: `scale(${pop(26.4, 12)})`, filter: 'drop-shadow(0 16px 30px rgba(0,0,0,.5))'}} />
		</Center>
	);
};

export const TOP: Record<string, React.FC<P>> = {
	price: Price,
	map: KzMap,
	progress: Progress,
	plot: Plot,
	doc: Doc,
	book: Book,
	phone: Phone,
	pages: Pages,
	dm: Dm,
	cta: Cta,
};
export const CARDS: Record<string, React.FC<P>> = {queue: QueueCard, law: LawCard, guide: GuideCard};
