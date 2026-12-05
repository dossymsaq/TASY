// Жеке кабинет және айыппұлды тексеру шебері: Құжат → Талдау → Шағым.
const view = document.getElementById('view');
const S = { c: null, circs: [], labels: [], recognizeMsg: '', preview: null };

const TYPES = ['camera', 'police', 'parking', 'other'];
const DATE_FIELDS = ['decree_date', 'received_date', 'violation_date'];
const NUM_FIELDS = ['fine_amount', 'measured_speed', 'allowed_speed'];
const UPLOAD_ICON = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z"/><path d="M14 3v5h5"/><path d="M12 17v-6M9.5 13.5L12 11l2.5 2.5"/></svg>';

function header() {
  const links = Q.user
    ? `${Q.user.role === 'admin' ? '<a href="/admin" data-i18n="nav_admin"></a>' : ''}
       <a href="/app#/" data-i18n="nav_cabinet"></a>
       <button type="button" id="logout" data-i18n="nav_logout"></button>`
    : '';
  renderHeader(document.getElementById('header'), { links, onLang: async () => { await saveStep1().catch(() => {}); route(); } });
  document.getElementById('logout')?.addEventListener('click', async () => {
    await api('POST', '/api/auth/logout');
    Q.user = null;
    location.hash = '#/login';
    header();
  });
}

function busy(btn, on) {
  if (!btn) return;
  if (on) { btn.dataset.label = btn.innerHTML; btn.innerHTML = '<span class="spinner"></span>'; btn.disabled = true; }
  else { btn.innerHTML = btn.dataset.label || btn.innerHTML; btn.disabled = false; }
}

// ---------------- Маршруттар ----------------
async function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [page, id, step] = h.split('/');
  if (!Q.user && page !== 'login') return renderAuth(h || '');
  try {
    if (page === 'login') return Q.user ? (location.hash = '#/') : renderAuth('');
    if (page === 'new') return createCase();
    if (page === 'case' && id) return renderCase(Number(id), Number(step) || 1);
    return renderCabinet();
  } catch (e) {
    view.innerHTML = `<div class="panel notice bad">${esc(errText(e))}</div>`;
  }
}
window.addEventListener('hashchange', route);

// ---------------- Кіру / тіркелу ----------------
function renderAuth(next, mode = 'login') {
  const needCode = mode === 'reset' || (mode === 'register' && Q.config?.phone_verification !== false);
  const title = mode === 'reset' ? t('auth_reset') : '';
  view.innerHTML = `
    <div class="panel auth-box">
      ${mode === 'reset' ? `<h2>${title}</h2>` : `
      <div class="tabs">
        <button type="button" data-mode="login" class="${mode === 'login' ? 'active' : ''}">${t('auth_login')}</button>
        <button type="button" data-mode="register" class="${mode === 'register' ? 'active' : ''}">${t('auth_register')}</button>
      </div>`}
      <form id="auth-form">
        ${mode === 'register' ? `<label class="field"><span>${t('auth_name')}</span><input class="input" name="full_name" autocomplete="name" required></label>` : ''}
        <label class="field"><span>${t('auth_phone')}</span><input class="input" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+7 7__ ___ __ __" required></label>
        ${needCode ? `
          <button type="button" class="btn btn-light" id="send-code" style="width:100%;margin-bottom:14px">${t('auth_send_code')}</button>
          <div id="code-box" hidden>
            <label class="field"><span>${t('auth_code')}</span><input class="input" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\\d{6}"></label>
            <p class="hint" id="dev-code"></p>
          </div>` : ''}
        <label class="field"><span>${t(mode === 'reset' ? 'auth_new_password' : 'auth_password')}</span><input class="input" name="password" type="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" minlength="8" required>
          ${mode !== 'login' ? `<small class="hint">${t('auth_pw_hint')}</small>` : ''}</label>
        <button class="btn btn-dark" style="width:100%" type="submit">${mode === 'reset' ? t('save') : t(mode === 'login' ? 'auth_login' : 'auth_register')}</button>
        ${mode === 'login' ? `<p style="text-align:center;margin:14px 0 0"><a href="#" data-mode="reset">${t('auth_forgot')}</a></p>` : ''}
        ${mode === 'reset' ? `<p style="text-align:center;margin:14px 0 0"><a href="#" data-mode="login">${t('back')}</a></p>` : ''}
      </form>
    </div>`;
  view.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); renderAuth(next, b.dataset.mode); }));
  const form = view.querySelector('#auth-form');
  form.querySelector('#send-code')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    busy(btn, true);
    try {
      const r = await api('POST', '/api/auth/send-code', { phone: form.phone.value, purpose: mode === 'reset' ? 'reset' : 'register', lang: Q.lang });
      form.querySelector('#code-box').hidden = false;
      form.code.required = true;
      form.code.focus();
      form.querySelector('#dev-code').textContent = r.dev_code ? `${t('auth_dev_code')}: ${r.dev_code}` : t('auth_code_sent');
      busy(btn, false);
      btn.textContent = t('auth_resend');
    } catch (err) {
      toast(errText(err), 'error');
      busy(btn, false);
    }
  });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = ev.submitter;
    const data = Object.fromEntries(new FormData(form));
    if (needCode && !data.code) { form.querySelector('#send-code').click(); return; }
    busy(btn, true);
    try {
      const r = await api('POST', `/api/auth/${mode}`, { ...data, lang: Q.lang });
      Q.user = r.user;
      if (mode !== 'register' && r.user.lang && r.user.lang !== Q.lang) setLang(r.user.lang);
      header();
      location.hash = next && !['login', 'reset'].includes(next) ? '#/' + next : '#/';
      route();
    } catch (e) {
      toast(errText(e), 'error');
      busy(btn, false);
    }
  });
}

// ---------------- Кабинет ----------------
async function renderCabinet() {
  view.innerHTML = `<p>${t('loading')}</p>`;
  const list = await api('GET', '/api/cases');
  view.innerHTML = `
    <div class="btn-row" style="justify-content:space-between;align-items:center;margin-bottom:16px">
      <h1 style="margin:0;font-size:26px">${t('cab_title')}</h1>
      <a class="btn btn-primary" href="#/new">${t('cab_new')}</a>
    </div>
    <label class="panel" style="display:flex;gap:12px;align-items:center;cursor:pointer;padding:14px 18px">
      <input type="checkbox" id="notify" ${Q.user.notify !== false ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--navy)">
      <span>${t('cab_notify')}</span>
    </label>
    <div class="case-list">
      ${list.length ? list.map((c) => `
        <div class="panel case-item">
          <div class="grow">
            <b>${esc(t('type_' + c.violation_type))}</b>
            <div class="meta">
              ${c.decree_number ? '№ ' + esc(c.decree_number) + ' · ' : ''}${c.article ? esc(Q.lang === 'ru' ? 'ст. ' + c.article : c.article + '-бап') + ' · ' : ''}${c.fine_amount ? fmtMoney(c.fine_amount) + ' ₸ · ' : ''}${fmtDate(c.created_at)}
            </div>
            <div class="meta">${c.deadline ? `${t('cab_deadline')}: <b>${fmtDate(c.deadline)}</b>` : ''}</div>
          </div>
          <span class="badge ${esc(c.verdict || '')}">${t('verdict_' + (c.verdict || 'pending'))}</span>
          <span class="badge">${t('status_' + c.status)}</span>
          <a class="btn btn-light btn-sm" href="#/case/${c.id}/${c.status === 'draft' ? 1 : c.status === 'complaint_ready' ? 3 : 2}">${t('cab_open')}</a>
          <button class="btn btn-danger btn-sm" data-del="${c.id}">${t('cab_delete')}</button>
        </div>`).join('') : `<div class="panel empty">${t('cab_empty')}</div>`}
    </div>`;
  view.querySelector('#notify').addEventListener('change', async (e) => {
    try {
      Q.user = (await api('PATCH', '/api/me', { notify: e.target.checked })).user;
      toast(t('saved'), 'ok');
    } catch (err) { toast(errText(err), 'error'); }
  });
  view.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm(t('cab_confirm_delete'))) return;
    await api('DELETE', `/api/cases/${b.dataset.del}`);
    renderCabinet();
  }));
}

async function createCase() {
  const c = await api('POST', '/api/cases', { violation_type: 'camera', lang: Q.lang });
  location.replace(`#/case/${c.id}/1`);
}

// ---------------- Іс ----------------
async function loadCase(id) {
  S.c = await api('GET', `/api/cases/${id}`);
  [S.circs, S.labels] = await Promise.all([
    api('GET', `/api/circumstances?type=${S.c.violation_type}&lang=${Q.lang}`),
    api('GET', `/api/fact-labels?lang=${Q.lang}`),
  ]);
}

async function renderCase(id, step) {
  if (S.c?.id !== id) S.preview = null;
  if (!S.c || S.c.id !== id || step === 1) await loadCase(id);
  const c = S.c;
  const canAnalysis = Boolean(c.analysis);
  const canComplaint = canAnalysis && c.status !== 'draft' && c.verdict !== 'no_grounds';
  if (step === 3 && !canComplaint) step = canAnalysis ? 2 : 1;
  if (step === 2 && !canAnalysis) step = 1;
  const stepBtn = (n, key, enabled) => `<div class="${n < step ? 'done' : n === step ? 'current' : ''}">
      ${enabled ? `<button type="button" data-step="${n}">${t(key)}</button>` : t(key)}</div>`;
  view.innerHTML = `
    <div class="steps">${stepBtn(1, 'steps_doc', true)}${stepBtn(2, 'steps_analysis', canAnalysis)}${stepBtn(3, 'steps_complaint', canComplaint)}</div>
    <div id="step"></div>`;
  view.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', async () => {
    if (step === 1) await saveStep1().catch(() => {});
    location.hash = `#/case/${c.id}/${b.dataset.step}`;
  }));
  const box = view.querySelector('#step');
  if (step === 1) renderStep1(box);
  else if (step === 2) renderStep2(box);
  else renderStep3(box);
  window.scrollTo(0, 0);
}

function fileItems(kind) {
  return S.c.files.filter((f) => f.kind === kind).map((f) => `
    <li>📄 <a href="/api/cases/${S.c.id}/files/${f.id}" target="_blank" rel="noopener">${esc(f.original_name)}</a>
      <button type="button" title="${t('remove')}" data-rmfile="${f.id}">×</button></li>`).join('');
}

function dropzone(kind, titleKey, hintKey) {
  return `
    <div class="dropzone" data-kind="${kind}" tabindex="0" role="button">
      ${UPLOAD_ICON}
      <b>${t(titleKey)}</b>
      <small>${t(hintKey)}</small>
      <input type="file" hidden multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,application/pdf,image/*,application/vnd.openxmlformats-officedocument.wordprocessingml.document">
    </div>
    <ul class="file-list" id="files-${kind}">${fileItems(kind)}</ul>`;
}

function renderStep1(box) {
  const c = S.c;
  const f = c.facts || {};
  const fieldInput = (l) => {
    const type = DATE_FIELDS.includes(l.key) ? 'date' : l.key === 'violation_time' ? 'time' : 'text';
    const mode = NUM_FIELDS.includes(l.key) ? 'inputmode="numeric"' : '';
    return `<label class="field"><span>${esc(l.label)}</span><input class="input" type="${type}" ${mode} data-fact="${l.key}" value="${esc(f[l.key] || '')}"></label>`;
  };
  box.innerHTML = `
    <div class="panel">
      <h2>${t('type_label')}</h2>
      <div class="radio-list">
        ${TYPES.map((tp) => `<label><input type="radio" name="vtype" value="${tp}" ${c.violation_type === tp ? 'checked' : ''}> ${t('type_' + tp)}</label>`).join('')}
      </div>
      ${dropzone('decree', 's1_upload_title', 's1_upload_hint')}
      <div style="margin-top:14px">
        <button class="btn btn-dark" id="recognize" ${c.files.some((x) => x.kind === 'decree') ? '' : 'disabled'}>${t('s1_recognize')}</button>
      </div>
      ${S.recognizeMsg ? `<div class="notice ${S.recognizeMsg === 's1_recognized_ai' ? '' : 'warn'}" style="margin:14px 0 0">${t(S.recognizeMsg)}</div>` : ''}
    </div>

    <div class="panel">
      <h2>${t('s1_facts_title')}</h2>
      <p class="hint">${t('s1_facts_hint')}</p>
      <div class="fields-grid">${S.labels.map(fieldInput).join('')}</div>
    </div>

    <div class="panel">
      <h2>${t('s1_circ_title')}</h2>
      <p class="hint">${t('s1_circ_hint')}</p>
      <div class="check-list">
        ${S.circs.map((x) => `<label><input type="checkbox" data-circ="${x.key}" ${c.circumstances.includes(x.key) ? 'checked' : ''}> <span>${esc(x.label)}</span></label>`).join('')}
      </div>
    </div>

    <div class="panel">
      <h2>${t('s1_evidence_title')}</h2>
      <p class="hint">${t('s1_evidence_hint')}</p>
      ${dropzone('evidence', 's1_evidence_title', 's1_upload_hint')}
      <label class="field" style="margin-top:16px"><span>${t('s1_notes')}</span>
        <textarea class="input" id="notes" placeholder="${t('s1_notes_ph')}">${esc(c.notes)}</textarea></label>
    </div>

    <button class="btn btn-primary" id="analyze" style="width:100%">${t('s1_analyze')}</button>
    <p class="disclaimer" style="margin-top:16px">${t('disclaimer')}</p>`;

  box.querySelectorAll('input[name=vtype]').forEach((r) => r.addEventListener('change', async () => {
    await saveStep1({ violation_type: r.value });
    renderCase(c.id, 1);
  }));

  box.querySelectorAll('.dropzone').forEach((dz) => {
    const input = dz.querySelector('input');
    dz.addEventListener('click', () => input.click());
    dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') input.click(); });
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('drag'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('drag'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('drag'); upload(dz.dataset.kind, e.dataTransfer.files); });
    input.addEventListener('change', () => upload(dz.dataset.kind, input.files));
  });

  box.addEventListener('click', async (e) => {
    const rm = e.target.closest('[data-rmfile]');
    if (!rm) return;
    await saveStep1();
    await api('DELETE', `/api/cases/${c.id}/files/${rm.dataset.rmfile}`);
    renderCase(c.id, 1);
  });

  box.querySelector('#recognize').addEventListener('click', async (e) => {
    busy(e.currentTarget, true);
    try {
      await saveStep1();
      const r = await api('POST', `/api/cases/${c.id}/recognize`);
      S.recognizeMsg = !r.has_text || !Object.keys(r.recognized).length ? 's1_recognized_none' : r.method === 'ai' ? 's1_recognized_ai' : 's1_recognized_heur';
      renderCase(c.id, 1);
    } catch (err) {
      toast(errText(err), 'error');
      busy(e.currentTarget, false);
    }
  });

  box.querySelector('#analyze').addEventListener('click', async (e) => {
    busy(e.currentTarget, true);
    try {
      await saveStep1();
      S.c = { ...(await api('POST', `/api/cases/${c.id}/analyze`, { lang: Q.lang })) };
      S.recognizeMsg = '';
      location.hash = `#/case/${c.id}/2`;
    } catch (err) {
      toast(errText(err), 'error');
      busy(e.currentTarget, false);
    }
  });
}

function collectStep1() {
  const facts = {};
  view.querySelectorAll('[data-fact]').forEach((i) => { if (i.value.trim()) facts[i.dataset.fact] = i.value.trim(); });
  const circumstances = [...view.querySelectorAll('[data-circ]:checked')].map((i) => i.dataset.circ);
  const notes = view.querySelector('#notes')?.value || '';
  return { facts, circumstances, notes };
}

async function saveStep1(extra = {}) {
  if (!view.querySelector('[data-fact]')) return;
  const files = S.c.files;
  S.c = { ...(await api('PATCH', `/api/cases/${S.c.id}`, { ...collectStep1(), ...extra })), files };
}

async function upload(kind, fileList) {
  if (!fileList?.length) return;
  await saveStep1();
  const form = new FormData();
  form.append('kind', kind);
  [...fileList].forEach((f) => form.append('files', f));
  const zone = view.querySelector(`.dropzone[data-kind=${kind}] b`);
  if (zone) zone.textContent = t('loading');
  try {
    await api('POST', `/api/cases/${S.c.id}/files`, undefined, { form });
  } catch (e) {
    toast(errText(e), 'error');
  }
  renderCase(S.c.id, 1);
}

// ---------------- 2-қадам: талдау ----------------
function citationHtml(ci) {
  const name = ci.article
    ? `${ci.source === 'KoAP' ? (Q.lang === 'ru' ? 'КоАП РК, ст. ' : 'ҚР ӘҚБтК, ') : ci.source === 'PDD' ? (Q.lang === 'ru' ? 'ПДД РК, п. ' : 'ҚР ЖҚЕ, ') : ''}${esc(ci.article)}${Q.lang === 'ru' || ci.source !== 'KoAP' ? '' : '-бап'}`
    : ci.source === 'KoAP' ? (Q.lang === 'ru' ? 'КоАП РК' : 'ҚР ӘҚБтК') : ci.source === 'PDD' ? (Q.lang === 'ru' ? 'ПДД РК' : 'ҚР ЖҚЕ') : '';
  return `<div class="cite">
    <b>${name ? name + ' — ' : ''}${esc(ci.title)}</b>
    <small>${esc(ci.summary)}</small><br>
    <span class="badge ${ci.verified ? 'ok' : 'warn'}">${t(ci.verified ? 's2_verified' : 's2_unverified')}</span>
    ${ci.edition_date ? `<small> · ${t('s2_edition')} ${fmtDate(ci.edition_date)}</small>` : ''}
    ${ci.url ? `<small> · <a href="${esc(ci.url)}" target="_blank" rel="noopener">adilet.zan.kz</a></small>` : ''}
  </div>`;
}

function renderStep2(box) {
  const c = S.c;
  const a = c.analysis;
  const cites = new Map((a.citations || []).map((x) => [x.ref, x]));
  const d = a.deadline;
  const list = (title, items) => (items?.length ? `<div class="panel"><h2>${title}</h2><ul class="plain">${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '');
  box.innerHTML = `
    ${c.status === 'draft' ? `<div class="notice warn">${Q.lang === 'ru' ? 'Данные изменились после анализа — повторите анализ.' : 'Талдаудан кейін деректер өзгерді — талдауды қайталаңыз.'}</div>` : ''}
    <div class="verdict ${a.verdict}">
      <h2>${t('verdict_' + a.verdict)}</h2>
      <p>${esc(a.summary)}</p>
      <small>${t(a.engine === 'rules' ? 's2_engine_rules' : 's2_engine_ai')}</small>
    </div>

    <div class="panel">
      <h2>${t('s2_deadline')}</h2>
      ${d ? `
        <div class="deadline ${d.expired ? 'expired' : ''}">
          <div class="big">${d.expired ? '!' : d.days_left}</div>
          <div>
            <b>${d.expired ? t('s2_expired') : `${fmtDate(d.deadline)} ${t('s2_deadline_until')} · ${d.days_left} ${t('s2_days_left')}`}</b><br>
            <small class="hint">${d.days} ${Q.lang === 'ru' ? 'сут.' : 'тәулік'} ${t(d.basis === 'received_date' ? 's2_deadline_basis_received' : 's2_deadline_basis_decree')} (${fmtDate(d.start)})${d.moved_from_weekend ? '; ' + t('s2_weekend') : ''}</small>
          </div>
        </div>
        ${d.expired ? `<div class="notice warn" style="margin:14px 0 0">${t('s2_expired_hint')}</div>` : ''}
        ${cites.get('koap-appeal-term') ? citationHtml(cites.get('koap-appeal-term')) : ''}`
      : `<p class="hint">${t('s2_no_deadline')}</p>`}
    </div>

    ${a.grounds.length ? `<div class="panel"><h2>${t('s2_grounds')}</h2>
      ${a.grounds.map((g) => `
        <div class="ground">
          <div class="tags">
            <span class="badge ${g.strength === 'strong' ? 'ok' : 'warn'}">${t(g.strength === 'strong' ? 's2_strong' : 's2_medium')}</span>
            <span class="badge">${t(g.source === 'ai' ? 's2_ground_ai' : 's2_ground_rules')}</span>
            ${g.needs_evidence ? `<span class="badge bad">${t('s2_needs_evidence')}</span>` : ''}
          </div>
          <h3>${esc(g.title)}</h3>
          <p>${esc(g.text)}</p>
          ${g.refs.map((r) => cites.get(r)).filter(Boolean).map(citationHtml).join('')}
        </div>`).join('')}
    </div>` : ''}

    ${a.checks?.length ? `<div class="panel"><h2>${t('s2_checks')}</h2>${a.checks.map((ch) => `<p>${esc(ch.text)}</p>${ch.refs.map((r) => cites.get(r)).filter(Boolean).map(citationHtml).join('')}`).join('')}</div>` : ''}
    ${list(t('s2_missing_facts'), a.missing_facts?.map((m) => m.label))}
    ${list(t('s2_missing_ev'), a.missing_evidence)}
    ${list(t('s2_questions'), a.questions)}
    ${list(t('s2_risks'), a.risks)}

    <div class="panel"><h2>${t('s2_similar')}</h2>
      ${a.similar_cases?.length ? a.similar_cases.map((s) => `
        <div class="cite"><b>${esc(s.court)}, № ${esc(s.case_number)} ${s.decision_date ? '· ' + fmtDate(s.decision_date) : ''}</b>
          <span class="badge ${s.outcome === 'cancelled' ? 'ok' : s.outcome === 'upheld' ? 'bad' : 'warn'}">${t('outcome_' + s.outcome)}</span>
          <small>${esc(s.summary)}</small>
          ${s.source_url ? `<small> · <a href="${esc(s.source_url)}" target="_blank" rel="noopener">${Q.lang === 'ru' ? 'источник' : 'дереккөз'}</a></small>` : ''}</div>`).join('')
        : `<p class="hint">${t('s2_similar_none')}</p>`}
    </div>

    ${a.removed_refs?.length ? `<div class="notice warn">${t('s2_removed')}: ${a.removed_refs.map(esc).join(', ')}</div>` : ''}
    ${a.verdict === 'no_grounds' ? `<div class="notice bad">${t('s2_no_grounds_block')}</div>` : ''}

    <div class="btn-row">
      <a class="btn btn-light" href="#/case/${c.id}/1">${t('s2_edit')}</a>
      ${c.status === 'draft' ? '' : a.verdict !== 'no_grounds' ? `<a class="btn btn-primary" href="#/case/${c.id}/3">${t('s2_next')}</a>` : ''}
    </div>
    <p class="disclaimer" style="margin-top:16px">${t('disclaimer')}</p>`;
}

// ---------------- 3-қадам: шағым ----------------
function renderStep3(box) {
  const c = S.c;
  const ap = c.applicant || {};
  const price = Q.config?.tariffs.find((x) => x.code === 'complaint')?.price ?? 0;
  const inp = (k, label, extra = '') => `<label class="field"><span>${t(label)}</span><input class="input" data-ap="${k}" value="${esc(ap[k] || '')}" ${extra}></label>`;
  const d = c.analysis?.deadline;
  box.innerHTML = `
    <div class="panel">
      <h2>${t('s3_applicant')}</h2>
      <div class="fields-grid">
        ${inp('full_name', 's3_fullname', 'autocomplete="name"')}
        ${inp('iin', 's3_iin', 'inputmode="numeric" maxlength="12" pattern="\\d{12}"')}
        ${inp('address', 's3_address', 'autocomplete="street-address"')}
        ${inp('phone', 's3_phone', 'type="tel"')}
        ${inp('email', 's3_email', 'type="email"')}
      </div>
      <div class="field"><span>${t('s3_recipient_type')}</span>
        <div class="radio-list">
          <label><input type="radio" name="rtype" value="official" ${ap.recipient_type !== 'court' ? 'checked' : ''}> ${t('s3_to_official')}</label>
          <label><input type="radio" name="rtype" value="court" ${ap.recipient_type === 'court' ? 'checked' : ''}> ${t('s3_to_court')}</label>
        </div></div>
      <label class="field"><span>${t('s3_recipient')}</span><input class="input" data-ap="recipient" value="${esc(ap.recipient || '')}" placeholder="${t(ap.recipient_type === 'court' ? 's3_court_ph' : 's3_recipient_ph')}"></label>
      <label class="field"><span>${t('s3_statement')}</span><textarea class="input" data-ap="statement">${esc(ap.statement || '')}</textarea></label>
      <label class="field"><span>${t('s3_lang')}</span>
        <select class="input" id="clang"><option value="kk" ${c.complaint_lang === 'kk' ? 'selected' : ''}>${t('lang_kk')}</option><option value="ru" ${c.complaint_lang === 'ru' ? 'selected' : ''}>${t('lang_ru')}</option></select></label>
      <button class="btn btn-dark" id="preview">${t('s3_preview')}</button>
    </div>

    <div class="panel" id="preview-box" ${S.preview || c.paid ? '' : 'hidden'}>
      <div class="preview" id="preview-text" ${S.preview ? '' : 'hidden'}>${esc(S.preview || '')}</div>
      <div class="btn-row" style="margin-top:14px">
        ${c.paid || price === 0
          ? `<span class="badge ok" style="align-self:center">${t('s3_paid')}</span>
             <a class="btn btn-primary" href="/api/cases/${c.id}/complaint?format=docx">${t('s3_download_docx')}</a>
             <a class="btn btn-dark" href="/api/cases/${c.id}/complaint?format=pdf">${t('s3_download_pdf')}</a>`
          : `<button class="btn btn-primary" id="pay">${t('s3_pay')} · ${fmtMoney(price)} ₸</button>`}
      </div>
      ${!c.paid && Q.config?.payment_mode === 'mock' && price > 0 ? `<p class="hint" style="margin-top:10px">${t('s3_mock')}</p>` : ''}
      ${!c.paid && Q.config?.payment_mode !== 'mock' && price > 0 ? `<p class="hint" style="margin-top:10px">${t('s3_pending')}</p>` : ''}
    </div>

    <div class="panel">
      <h2>${t('s3_how_title')}</h2>
      <ol class="plain">
        <li>${t('s3_how1')}</li><li>${t('s3_how2')}</li><li>${t('s3_how3')}</li>
        ${d ? `<li>${t('s3_how4')} <b>${fmtDate(d.deadline)}</b></li>` : ''}
      </ol>
    </div>
    <p class="disclaimer">${t('disclaimer')}</p>`;

  const save = async () => {
    const applicant = {};
    box.querySelectorAll('[data-ap]').forEach((i) => { applicant[i.dataset.ap] = i.value; });
    applicant.recipient_type = box.querySelector('input[name=rtype]:checked')?.value || 'official';
    const files = S.c.files;
    S.c = { ...(await api('PATCH', `/api/cases/${c.id}`, { applicant, complaint_lang: box.querySelector('#clang').value })), files };
  };

  box.querySelectorAll('input[name=rtype]').forEach((r) => r.addEventListener('change', () => {
    box.querySelector('[data-ap=recipient]').placeholder = t(r.value === 'court' ? 's3_court_ph' : 's3_recipient_ph');
  }));

  box.querySelector('#preview').addEventListener('click', async (e) => {
    busy(e.currentTarget, true);
    try {
      await save();
      const r = await api('GET', `/api/cases/${c.id}/complaint`);
      S.preview = r.text;
      renderStep3(box);
      box.querySelector('#preview-box').scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      toast(errText(err), 'error');
      busy(e.currentTarget, false);
    }
  });

  box.querySelector('#pay')?.addEventListener('click', async (e) => {
    busy(e.currentTarget, true);
    try {
      await save();
      const r = await api('POST', `/api/cases/${c.id}/pay`);
      if (r.redirect_url) { location.href = r.redirect_url; return; }
      S.c.paid = true;
      toast(t('s3_paid'), 'ok');
      renderStep3(box);
    } catch (err) {
      toast(errText(err), 'error');
      busy(e.currentTarget, false);
    }
  });
}

(async () => {
  applyI18n();
  await loadMe();
  if (Q.user?.lang && !localStorage.getItem('qorgau_lang')) setLang(Q.user.lang);
  header();
  Q.config = await api('GET', '/api/config').catch(() => null);
  route();
})();
