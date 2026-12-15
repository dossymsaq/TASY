// Транскрипт (казахский), выверенный вручную по распознаванию Whisper.
// start/end — секунды в исходном видео.
export type Segment = { start: number; end: number; text: string };

export const SEGMENTS: Segment[] = [
  { start: 0.0, end: 3.56, text: "Қыздар, бізде осындай армандар картасы сатылымға шықты." },
  { start: 3.92, end: 8.56, text: "Бұл картада армандар картасы бар, және 2027 жылға жоспар бар." },
  { start: 8.8, end: 11.54, text: "Және де бір миллион теңгеге арналған копилка бар." },
  { start: 11.6, end: 13.96, text: "Қазір бізде үш түсті нұсқасы бар." },
  { start: 14.22, end: 16.94, text: "Міне осындай түсте бар, және осындай түсте бар." },
  { start: 17.18, end: 22.28, text: "Және де армандар картасына осындай дайын суреттер беріледі, және копилка беріледі." },
  { start: 22.28, end: 25.72, text: "Армандар картасына тапсырыс беру үшін төмендегі нөмірге жазыңыз." },
];

// Слова, которые выделяются крупнее и цветом.
export const KEYWORDS = [
  "армандар",
  "картасы",
  "картасына",
  "2027",
  "жоспар",
  "миллион",
  "копилка",
  "үш",
  "түсті",
  "дайын",
  "суреттер",
  "тапсырыс",
  "нөмірге",
];

export type Word = { text: string; start: number; end: number; key: boolean };
export type Chunk = { words: Word[]; start: number; end: number };

const norm = (w: string) => w.toLowerCase().replace(/[.,!?]/g, "");

// Делим каждую фразу на слова (время пропорционально длине слова),
// затем на куски по ≤3 слова для пословных субтитров.
export const buildChunks = (): Chunk[] => {
  const chunks: Chunk[] = [];
  for (const seg of SEGMENTS) {
    const raw = seg.text.split(" ");
    const weights = raw.map((w) => norm(w).length + 2);
    const total = weights.reduce((a, b) => a + b, 0);
    let t = seg.start;
    const words: Word[] = raw.map((w, i) => {
      const d = ((seg.end - seg.start) * weights[i]) / total;
      const word = { text: w, start: t, end: t + d, key: KEYWORDS.includes(norm(w)) };
      t += d;
      return word;
    });
    for (let i = 0; i < words.length; i += 3) {
      const part = words.slice(i, i + 3);
      chunks.push({ words: part, start: part[0].start, end: part[part.length - 1].end });
    }
  }
  return chunks;
};
