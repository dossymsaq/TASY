// Баға мен нөмірді өзгерту панелі. Құқықты осы файл емес, сақтайтын жақ тексереді:
//  - өз серверіңізде (server.js): құпиясөз;
//  - Claude бетінде: сайт иесінің аккаунты.
{
  const $ = (s) => document.querySelector(s);
  const dlg = $('#admin');
  const msg = $('#a-msg');
  const say = (kk, bad) => { msg.textContent = t(kk); msg.className = bad ? 'bad' : ''; };
  $('#a-pass-row').hidden = !SETTINGS.server;
  if (SETTINGS.static) $('#admin-open').hidden = true; // Netlify архиві: сақтайтын сервер жоқ

  function open() {
    for (const s of CONFIG.services) $('#a-' + s.id).value = s.price;
    $('#a-phone').value = '+' + CONFIG.phone;
    $('#a-pass').value = '';
    say('');
    if (!dlg.open) dlg.showModal();
  }
  $('#admin-open').addEventListener('click', open);
  $('#a-close').addEventListener('click', () => dlg.close());
  addEventListener('hashchange', () => { if (location.hash === '#admin' && !SETTINGS.static) open(); });
  if (location.hash === '#admin' && !SETTINGS.static) open();

  function read() {
    let phone = $('#a-phone').value.replace(/\D/g, '');
    if (phone.length === 11 && phone[0] === '8') phone = '7' + phone.slice(1);
    if (phone.length === 10) phone = '7' + phone;
    if (!/^7\d{10}$/.test(phone)) throw 'Нөмірді толық жазыңыз: +7 және 10 цифр.';
    const prices = {};
    for (const s of CONFIG.services) {
      const n = Number($('#a-' + s.id).value);
      if (!Number.isInteger(n) || n < 1 || n > 1e6) throw 'Әр бағаға 1-ден 1 000 000-ға дейін сан жазыңыз.';
      prices[s.id] = n;
    }
    return { phone, prices };
  }

  async function save(data) {
    if (SETTINGS.server) {
      const r = await fetch('api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: $('#a-pass').value, ...data }) });
      if (r.status === 401) throw 'Құпиясөз қате.';
      if (r.status === 429) throw 'Тым көп қате әрекет. 15 минуттан кейін қайталаңыз.';
      if (!r.ok) throw new Error(r.status);
      return;
    }
    const owner = 'Бағаны тек сайт иесі өзгерте алады. Claude аккаунтыңызға кіріп, сайтты сол жерден ашыңыз.';
    const artifact = await window.claude?.use('artifact');
    if (!artifact) throw owner;
    // page.txt: index.html көшірмесі, ішіне жаңа баптаулар жазылады
    const r = await fetch('page.txt', { cache: 'no-store' });
    const page = await r.text();
    const mark = /(<script id="settings" type="application\/json">)[^<]*(<\/script>)/;
    if (!r.ok || !mark.test(page)) throw new Error('page.txt');
    const html = page.replace(mark, (_, a, b) => a + JSON.stringify(data) + b);
    try { await artifact.publish(html); } catch (e) {
      if (['not_writer', 'not_granted', 'consent_required', 'not_declared', 'capability_disabled'].includes(e?.code)) throw owner;
      throw e;
    }
  }

  const NOTE = 'aclass-saved';
  $('#a-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#a-save');
    try {
      const data = read();
      btn.disabled = true;
      say('Сақталуда…');
      try { sessionStorage.setItem(NOTE, '1'); } catch { /* қолжетімсіз */ }
      await save(data);
      applySettings(data);
      say('Сақталды. Жаңа бағалар сайтта тұр.');
    } catch (err) {
      try { sessionStorage.removeItem(NOTE); } catch { /* қолжетімсіз */ }
      say(typeof err === 'string' ? err : 'Сақталмады. Интернетті тексеріп, қайта басыңыз.', true);
    }
    btn.disabled = false;
  });
  // Claude бетінде сақтаған соң бет өзі қайта ашылады: нәтижесін сонда көрсетеміз
  try {
    if (sessionStorage.getItem(NOTE)) { sessionStorage.removeItem(NOTE); open(); say('Сақталды. Жаңа бағалар сайтта тұр.'); }
  } catch { /* қолжетімсіз */ }
}
