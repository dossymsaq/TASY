// Талдауды біріктіру: ережелер + ЖИ + әр сілтемені заңнама базасы бойынша тексеру.
const db = require('./db');
const ai = require('./ai');
const config = require('./config');
const { ruleAnalysis, verdictOf, BY_KEY } = require('./rules');

async function activeLaws() {
  return db.all(`SELECT * FROM law_articles WHERE effective_to IS NULL OR effective_to >= CURRENT_DATE ORDER BY source, ref_key`);
}

// ЖИ мәтініндегі тексерілмеген бап нөмірлерін алып тастау
function sanitizeArticleMentions(text, knownArticles, lang) {
  if (!text) return { text: '', removed: [] };
  const removed = [];
  const re = /(?:(?:стать[яиюе]й?|ст\.)\s*(\d{1,4}(?:-\d+)?))|(?:(\d{1,4}(?:-\d+)?)\s*-?\s*(?:ба[пб][а-яәғқңөұүһі]*))/gi;
  const out = text.replace(re, (m, a, b) => {
    const n = a || b;
    if (knownArticles.has(n)) return m;
    removed.push(n);
    return lang === 'ru' ? '[непроверенная ссылка удалена]' : '[тексерілмеген сілтеме алынды]';
  });
  return { text: out, removed };
}

async function analyzeCase(c, files, lang, today = new Date()) {
  const laws = await activeLaws();
  const lawByKey = new Map(laws.map((l) => [l.ref_key, l]));
  const knownArticles = new Set(laws.map((l) => l.article).filter(Boolean));
  const evidenceFiles = files.filter((f) => f.kind === 'evidence');

  const rules = ruleAnalysis({
    violationType: c.violation_type, facts: c.facts, circumstances: c.circumstances,
    evidenceCount: evidenceFiles.length, lang, appealDays: config.appealDays, today,
  });

  let grounds = [...rules.grounds];
  let summary = '';
  let questions = [];
  let risks = [];
  const missingEvidence = new Set(rules.missingEvidence);
  const removedRefs = [];
  let aiUsed = false;
  let aiNoGrounds = false;

  const aiResult = await ai.legalAnalysis({
    violationType: c.violation_type,
    facts: c.facts,
    circumstances: c.circumstances.map((k) => BY_KEY[k]?.[`label_${lang === 'ru' ? 'ru' : 'kk'}`]).filter(Boolean),
    notes: c.notes,
    documentText: files.filter((f) => f.kind === 'decree').map((f) => f.extracted_text || '').join('\n'),
    evidenceTexts: evidenceFiles.map((f) => f.extracted_text || '').filter(Boolean),
    kb: laws,
    lang,
  });

  if (aiResult) {
    aiUsed = true;
    aiNoGrounds = Boolean(aiResult.no_grounds);
    const s = sanitizeArticleMentions(String(aiResult.summary || ''), knownArticles, lang);
    summary = s.text;
    removedRefs.push(...s.removed);
    for (const g of Array.isArray(aiResult.grounds) ? aiResult.grounds : []) {
      const basedOn = (Array.isArray(g.based_on) ? g.based_on : []).map(String).filter(Boolean);
      if (!basedOn.length) continue; // дерексіз негіздер қабылданбайды
      const refs = (Array.isArray(g.refs) ? g.refs : []).map(String);
      const validRefs = refs.filter((r) => lawByKey.has(r));
      removedRefs.push(...refs.filter((r) => !lawByKey.has(r)));
      const t = sanitizeArticleMentions(String(g.text || ''), knownArticles, lang);
      const title = sanitizeArticleMentions(String(g.title || ''), knownArticles, lang);
      removedRefs.push(...t.removed, ...title.removed);
      grounds.push({
        key: null, source: 'ai', strength: g.strength === 'strong' ? 'strong' : 'medium',
        title: title.text, text: t.text, refs: validRefs, evidence: [], needs_evidence: false, based_on: basedOn,
      });
    }
    (aiResult.missing_evidence || []).forEach((e) => missingEvidence.add(String(e)));
    questions = (aiResult.questions || []).map(String);
    risks = (aiResult.risks || []).map(String);
  }

  // Сілтемелерді толық деректермен байыту (тексерілу белгісі, дереккөз)
  const citations = new Map();
  for (const g of grounds) {
    for (const r of g.refs) {
      const l = lawByKey.get(r);
      if (l) citations.set(r, citationOf(l, lang));
    }
  }
  for (const ch of rules.checks) for (const r of ch.refs) if (lawByKey.has(r)) citations.set(r, citationOf(lawByKey.get(r), lang));
  if (rules.deadline && lawByKey.has('koap-appeal-term')) citations.set('koap-appeal-term', citationOf(lawByKey.get('koap-appeal-term'), lang));

  let verdict = verdictOf(grounds);
  if (aiNoGrounds && !rules.grounds.length) verdict = 'no_grounds';

  // Ұқсас сот істері (тек базаға енгізілген нақты шешімдер)
  const similar = await db.all(
    `SELECT id,court,case_number,decision_date,article,outcome,summary_kk,summary_ru,source_url,verified FROM court_cases
     WHERE ($1::text IS NOT NULL AND article=$1) OR violation_type=$2 ORDER BY verified DESC, decision_date DESC NULLS LAST LIMIT 5`,
    [c.facts.article || null, c.violation_type],
  );

  if (!summary) summary = defaultSummary(verdict, lang);

  return {
    verdict, summary, grounds, checks: rules.checks,
    citations: [...citations.values()],
    missing_evidence: [...missingEvidence], missing_facts: rules.missingFacts,
    questions, risks, deadline: rules.deadline,
    similar_cases: similar.map((s) => ({ ...s, summary: lang === 'ru' ? s.summary_ru : s.summary_kk })),
    removed_refs: [...new Set(removedRefs)],
    engine: aiUsed ? 'ai+rules' : 'rules',
    lang, created_at: new Date().toISOString(),
  };
}

function citationOf(l, lang) {
  const ru = lang === 'ru';
  return {
    ref: l.ref_key, source: l.source, article: l.article, part: l.part,
    title: ru ? l.title_ru : l.title_kk, summary: ru ? l.summary_ru : l.summary_kk,
    url: ru ? l.source_url.replace('/kaz/', '/rus/') : l.source_url,
    edition_date: l.edition_date, verified: l.verified,
  };
}

function defaultSummary(verdict, lang) {
  const kk = {
    grounds: 'Сіз көрсеткен мән-жайлар мен дәлелдемелер негізінде қаулыны шағымдануға заңды негіздер бар. Шағымның нәтижесі уәкілетті органның немесе соттың шешіміне байланысты — айыппұлдың күшін жою кепілдендірілмейді.',
    weak: 'Шағымдануға ықтимал негіздер бар, бірақ оларды дәлелдемелермен растау қажет. Төмендегі тізім бойынша дәлелдер қосып, талдауды қайта іске қосыңыз.',
    no_grounds: 'Ұсынылған мәліметтер бойынша айыппұлды шағымдануға заңды негіз табылмады. Егер сізде қосымша мән-жайлар немесе дәлелдер болса, оларды қосып, талдауды қайталаңыз.',
  };
  const ru = {
    grounds: 'На основании указанных вами обстоятельств и доказательств имеются законные основания для обжалования постановления. Результат зависит от решения уполномоченного органа или суда — отмена штрафа не гарантируется.',
    weak: 'Есть возможные основания для обжалования, но их нужно подтвердить доказательствами. Добавьте доказательства по списку ниже и повторите анализ.',
    no_grounds: 'По представленным сведениям законных оснований для обжалования штрафа не найдено. Если у вас есть дополнительные обстоятельства или доказательства, добавьте их и повторите анализ.',
  };
  return (lang === 'ru' ? ru : kk)[verdict];
}

module.exports = { analyzeCase, sanitizeArticleMentions, activeLaws, citationOf };
