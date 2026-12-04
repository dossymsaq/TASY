// OpenAI API интеграциясы. Кілт орнатылмаса, барлық функциялар null қайтарады
// және жүйе ережелерге негізделген режимде жұмыс істейді.
const config = require('./config');

const enabled = () => Boolean(config.openaiKey);

async function chatJson(messages, { timeoutMs = 90e3 } = {}) {
  if (!enabled()) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${config.openaiBaseUrl}/chat/completions`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.openaiKey}` },
      body: JSON.stringify({
        model: config.openaiModel,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages,
      }),
    });
    if (!res.ok) {
      console.error('[ai] OpenAI error', res.status, (await res.text()).slice(0, 300));
      return null;
    }
    const data = await res.json();
    return JSON.parse(data.choices?.[0]?.message?.content || 'null');
  } catch (e) {
    console.error('[ai] request failed:', e.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Сурет (фото, скриншот) мәтінін тану — OCR
async function ocrImage(buffer, mime) {
  const r = await chatJson([
    { role: 'system', content: 'You are an OCR engine. Transcribe ALL text visible in the image exactly as written (Kazakh/Russian), preserving numbers and dates. Do not add anything. Reply as JSON: {"text": "..."}' },
    { role: 'user', content: [{ type: 'image_url', image_url: { url: `data:${mime};base64,${buffer.toString('base64')}` } }] },
  ]);
  return r?.text || null;
}

// Құжат мәтінінен деректерді алу (тек құжатта бар мәліметтер)
async function extractFacts(text, factKeys) {
  if (!text || !text.trim()) return null;
  const r = await chatJson([
    {
      role: 'system',
      content: `You extract data from a Kazakhstan administrative offence document (traffic fine decree / protocol / camera notice).
Return JSON with exactly these keys: ${factKeys.join(', ')}.
Rules: use ONLY information literally present in the text. If a value is absent or unreadable, use null. Never guess.
Dates as YYYY-MM-DD, time as HH:MM, fine_amount as integer tenge, article as the KoAP article number only (e.g. "592"), article_part as the part number only.`,
    },
    { role: 'user', content: text.slice(0, 20000) },
  ]);
  if (!r) return null;
  const out = {};
  for (const k of factKeys) if (r[k] !== null && r[k] !== undefined && r[k] !== '') out[k] = String(r[k]);
  return out;
}

// Заңдық талдау. ЖИ тек берілген заң базасынан (ref_key) сілтеме жасай алады.
async function legalAnalysis({ violationType, facts, circumstances, notes, documentText, evidenceTexts, kb, lang }) {
  const language = lang === 'ru' ? 'Russian' : 'Kazakh';
  const system = `You are QORGAU AI, a careful legal assistant for drivers in Kazakhstan who checks whether an administrative traffic fine can be lawfully appealed.
STRICT RULES (mandatory):
1. Never invent law articles, article numbers or court decisions. You may cite ONLY items from the provided KNOWLEDGE BASE, by their "ref" key. Do not write article numbers in text at all — refer to norms only through the refs array.
2. Never invent circumstances of the offence. Every ground must be based only on: the document text, the facts confirmed by the user, the circumstances ticked by the user, the user's notes or the evidence texts. List those sources in "based_on" (values like "document", "facts:<key>", "circumstance:<key>", "notes", "evidence").
3. If information is missing, ask for it in "questions" and list needed evidence in "missing_evidence".
4. If there are no lawful grounds to appeal, say so directly: set "no_grounds": true and explain why in "summary".
5. Never promise or guarantee cancellation of the fine.
6. Do not calculate deadlines — the server does that.
Write all human-readable text in ${language}. Reply with JSON:
{"summary": string, "no_grounds": boolean, "grounds": [{"title": string, "text": string, "strength": "strong"|"medium", "refs": [string], "based_on": [string]}], "missing_evidence": [string], "questions": [string], "risks": [string]}`;
  const user = {
    violation_type: violationType,
    confirmed_facts: facts,
    user_circumstances: circumstances,
    user_notes: notes || '',
    document_text: (documentText || '').slice(0, 15000),
    evidence_texts: (evidenceTexts || []).map((t) => t.slice(0, 4000)),
    KNOWLEDGE_BASE: kb.map((a) => ({ ref: a.ref_key, source: a.source, article: a.article, title: lang === 'ru' ? a.title_ru : a.title_kk, summary: lang === 'ru' ? a.summary_ru : a.summary_kk })),
  };
  return chatJson([{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(user) }]);
}

module.exports = { enabled, ocrImage, extractFacts, legalAnalysis };
