export const FPS = 30;
export const DURATION_S = 28.16;
export const W = 1080;
export const H = 1920;
export const TOP_H = 864; // 45%

export const PRICE = '14 990 ₸';
export const ARTICLE = '50-БАП';
// Put the cover image at public/cover.png and set this to true.
export const HAS_COVER = true;

export type Layout = 'split' | 'speaker' | 'card-red' | 'card-beige';
export type Shot = {from: number; to: number; layout: Layout; kind: string};

export const SHOTS: Shot[] = [
	{from: 0.0, to: 2.0, layout: 'split', kind: 'price'},
	{from: 2.0, to: 3.2, layout: 'split', kind: 'map'},
	{from: 3.2, to: 4.9, layout: 'card-red', kind: 'queue'},
	{from: 4.9, to: 6.0, layout: 'speaker', kind: 'speaker'},
	{from: 6.0, to: 7.3, layout: 'split', kind: 'progress'},
	{from: 7.3, to: 9.1, layout: 'speaker', kind: 'speaker'},
	{from: 9.1, to: 11.6, layout: 'split', kind: 'plot'},
	{from: 11.6, to: 13.4, layout: 'card-beige', kind: 'law'},
	{from: 13.4, to: 15.7, layout: 'split', kind: 'doc'},
	{from: 15.7, to: 17.4, layout: 'split', kind: 'book'},
	{from: 17.4, to: 19.9, layout: 'split', kind: 'phone'},
	{from: 19.9, to: 21.2, layout: 'split', kind: 'pages'},
	{from: 21.2, to: 23.0, layout: 'card-red', kind: 'guide'},
	{from: 23.0, to: 25.2, layout: 'split', kind: 'dm'},
	{from: 25.2, to: DURATION_S, layout: 'split', kind: 'cta'},
];

// Whisper large-v3 word timestamps, text corrected by hand.
export const WORDS: [number, string][] = [
	[0.0, '14 990'], [1.12, 'теңгеге'], [2.04, 'енді'], [2.52, 'мемлекеттен'],
	[3.24, 'кезексіз'], [3.88, 'жер'], [4.18, 'алуға'], [4.5, 'болады'],
	[4.92, 'қалай'], [5.36, 'екенін'], [5.66, 'осы'], [6.06, 'видеоның'],
	[6.54, 'соңында'], [6.84, 'айтамын'], [7.34, 'иә,'], [7.52, 'достар,'],
	[7.9, 'сіздер'], [8.34, 'мемлекеттен'], [9.14, 'кезексіз'], [9.84, 'жер'],
	[10.36, 'алуларыңызға'], [11.14, 'болады'], [11.62, 'заң'], [11.76, 'бойынша'],
	[12.14, 'Қазақстан'], [12.8, 'Республикасы'], [13.44, 'Жер'], [13.72, 'кодексінің'],
	[14.62, '50-бабы'], [15.74, 'ол'], [15.96, 'жерді'], [16.38, 'алу'], [16.5, 'үшін'],
	[16.84, 'мына'], [17.5, 'көрсетілген'], [18.28, 'электрондық'], [18.92, 'кітапты'],
	[19.2, 'сатып аласыз'], [19.96, 'бұл'], [20.22, 'жерде'], [20.52, 'мен'],
	[20.62, 'толық'], [21.2, 'барлық'], [22.02, 'нұсқаулықты'], [22.62, 'жаздым'],
	[23.08, 'кітапты'], [23.56, 'алу'], [23.92, 'үшін'], [24.04, 'маған'],
	[24.32, 'директке'], [24.78, 'жазыңыз'], [25.22, 'немесе'], [25.7, 'төмендегі'],
	[26.28, 'сілтеме'], [26.72, 'арқылы'], [27.14, 'өтіңіз'],
];

// Group into caption chunks of 1–2 words (short words join the next one).
export type Chunk = {from: number; to: number; text: string};
export const CHUNKS: Chunk[] = (() => {
	const out: Chunk[] = [];
	let i = 0;
	while (i < WORDS.length) {
		let text = WORDS[i][1];
		let j = i + 1;
		if (j < WORDS.length && (text.length <= 4 || WORDS[j][1].length <= 3) && !/[.,]$/.test(text) && !/^[0-9]/.test(text) && (text + WORDS[j][1]).length <= 14) {
			text += ' ' + WORDS[j][1];
			j++;
		}
		const to = j < WORDS.length ? WORDS[j][0] : DURATION_S;
		out.push({from: WORDS[i][0], to, text});
		i = j;
	}
	return out;
})();

// Sound effects: [time, file, volume]
export const SFX: [number, string, number][] = [
	...SHOTS.slice(1).map((s) => [s.from - 0.12, 'whoosh.wav', 0.35] as [number, string, number]),
	[0.3, 'pop.wav', 0.5], [2.5, 'pop.wav', 0.5], [3.5, 'scratch.wav', 0.6],
	[6.3, 'pop.wav', 0.5], [10.1, 'pop.wav', 0.5], [14.62, 'pop.wav', 0.5],
	[18.28, 'pop.wav', 0.5], [19.2, 'pop.wav', 0.5], [24.78, 'click.wav', 0.8],
	[26.0, 'click.wav', 0.9], [26.4, 'pop.wav', 0.5],
];
