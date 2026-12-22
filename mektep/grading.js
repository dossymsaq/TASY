// Таза функциялар: жауапты тексеру және ұпай есептеу.
const normNumber = (v) => {
  const s = String(v ?? '').trim().replace(/[\s\u00a0]/g, '').replace(',', '.').replace(/[−–]/g, '-');
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
};
const normText = (v) => String(v ?? '').trim().toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ');

function isAnswered(v) { return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && String(v).trim() !== ''; }

function isCorrect(question, given) {
  if (!isAnswered(given)) return false;
  switch (question.type) {
    case 'single': return Number(given) === question.answer[0];
    case 'multi': {
      if (!Array.isArray(given)) return false;
      const g = [...new Set(given.map(Number))].sort();
      const a = [...question.answer].sort();
      return g.length === a.length && g.every((x, i) => x === a[i]);
    }
    case 'number': { const n = normNumber(given); return n !== null && question.answer.some((a) => normNumber(a) === n); }
    case 'text': return question.answer.some((a) => normText(a) === normText(given));
    default: return false;
  }
}
function grade(paper, answers) {
  let score = 0, max = 0;
  for (const item of paper) { max += item.points; if (isCorrect(item, answers[item.id])) score += item.points; }
  const round = (x) => Math.round(x * 100) / 100;
  return { score: round(score), max: round(max) };
}
function byTopic(paper, answers) {
  const m = new Map();
  for (const item of paper) {
    const key = item.subject + '\u0000' + item.topic;
    const t = m.get(key) || { subject: item.subject, topic: item.topic, total: 0, correct: 0, skipped: 0 };
    t.total++;
    if (isCorrect(item, answers[item.id])) t.correct++;
    else if (!isAnswered(answers[item.id])) t.skipped++;
    m.set(key, t);
  }
  return [...m.values()].sort((a, b) => a.correct / a.total - b.correct / b.total);
}
module.exports = { isCorrect, isAnswered, grade, byTopic, normNumber };
