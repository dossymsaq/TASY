// Жүктелген файлдардан мәтін алу және деректерді тану.
const mammoth = require('mammoth');
const pdfParse = require('pdf-parse');
const ai = require('./ai');
const { FACT_KEYS } = require('./rules');

const ALLOWED = {
  'application/pdf': 'pdf',
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/webp': 'image',
  'image/heic': 'image',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

async function fileText(buffer, mime) {
  const kind = ALLOWED[mime];
  try {
    if (kind === 'pdf') return (await pdfParse(buffer)).text || '';
    if (kind === 'docx') return (await mammoth.extractRawText({ buffer })).value || '';
    if (kind === 'image' && mime !== 'image/heic') return (await ai.ocrImage(buffer, mime)) || '';
  } catch (e) {
    console.error('[extract] failed:', e.message);
  }
  return '';
}

// ЖИ қолжетімсіз болғанда қарапайым үлгілер арқылы тану
function toIso(d) {
  const m = /(\d{2})[./](\d{2})[./](\d{4})/.exec(d);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function heuristicFacts(text) {
  const t = text.replace(/ /g, ' ');
  const out = {};
  const num = /(?:№|N|No\.?)\s*([A-ZА-Я0-9][\w\-/]{4,})/i.exec(t);
  if (num) out.decree_number = num[1];
  const dates = [...t.matchAll(/\b\d{2}[./]\d{2}[./]\d{4}\b/g)].map((m) => toIso(m[0])).filter(Boolean);
  if (dates[0]) out.decree_date = dates[0];
  const art = /(?:стать[яиюе]|ст\.|бап)\s*(\d{3}(?:-\d)?)/i.exec(t) || /(\d{3}(?:-\d)?)\s*-?\s*бап/i.exec(t);
  if (art) out.article = art[1];
  const part = /(?:част[ьи]|ч\.|бөлі[гк]\w*)\s*(\d{1,2}(?:-\d)?)/i.exec(t);
  if (part) out.article_part = part[1];
  const amount = /(\d{1,3}(?:[ \d]{3})*(?:[.,]\d+)?)\s*(?:тг|тенге|теңге|₸|KZT)/i.exec(t);
  if (amount) out.fine_amount = amount[1].replace(/\s/g, '').replace(/[.,]\d+$/, '');
  const plate = /\b(\d{3}\s?[A-Z]{2,3}\s?\d{2})\b/.exec(t.toUpperCase());
  if (plate) out.vehicle_plate = plate[1].replace(/\s/g, '');
  const speed = /(\d{2,3})\s*км\/ч.*?(\d{2,3})\s*км\/ч/i.exec(t);
  if (speed) { out.measured_speed = speed[1]; out.allowed_speed = speed[2]; }
  return out;
}

async function recognize(texts) {
  const joined = texts.filter(Boolean).join('\n\n---\n\n');
  if (!joined.trim()) return { facts: {}, method: 'none' };
  const aiFacts = await ai.extractFacts(joined, FACT_KEYS);
  if (aiFacts) return { facts: aiFacts, method: 'ai' };
  return { facts: heuristicFacts(joined), method: 'heuristic' };
}

module.exports = { ALLOWED, fileText, heuristicFacts, recognize };
