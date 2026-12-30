// Нижняя панель демо: переключение ролей, окна вместо confirm/prompt, отключённые звонки и сообщения
{
  const ROLES = [['Сатушы', '77000000004', 'seller123'], ['Курьер', '77000000003', 'courier123'], ['Сатып алушы', '77000000005', 'client123'], ['Әкімші, CRM', '77000000001', 'admin123'], ['Қолдау', '77000000002', 'support123']];
  const bar = document.createElement('nav');
  bar.id = 'demoBar'; bar.setAttribute('aria-label', 'Демо рөлдері');
  bar.innerHTML = `<span><b>Демо.</b> Деректер ойдан алынған<i>, тек осы браузерде сақталады</i>.</span>
    <div><a href="index.html">Сайт</a>${ROLES.map(([t], i) => `<button data-role="${i}">${t}</button>`).join('')}<button data-reset>Қайта бастау</button></div>`;
  document.body.append(bar);
  bar.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.reset !== undefined) { if (await demoConfirm('Демо деректерін бастапқы күйіне қайтарасыз ба?')) demoReset(); return; }
    const [, phone, password] = ROLES[b.dataset.role];
    try {
      J.store.token = (await J.api('POST', '/auth/login', { phone, password })).token;
      if (window.demoStart) { document.getElementById('dlg').close(); window.demoStart(); } else location.href = 'app.html';
    } catch (err) { J.toast(err.message); }
  });
  window.demoMark = (phone) => bar.querySelectorAll('[data-role]').forEach((b) => b.classList.toggle('on', ROLES[b.dataset.role][1] === phone));

  const ask = (text, input) => new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'demoAsk';
    d.innerHTML = `<form method="dialog" class="card stack"><b></b>${input ? '<input aria-label="Себебі" maxlength="200">' : ''}<div class="row"><button class="btn" value="ok">${input ? 'Растау' : 'Иә'}</button><button class="btn ghost" value="no">${input ? 'Болдырмау' : 'Жоқ'}</button></div></form>`;
    d.querySelector('b').textContent = text;
    d.addEventListener('close', () => { const ok = d.returnValue === 'ok'; resolve(input ? (ok ? d.querySelector('input').value : null) : ok); d.remove(); });
    document.body.append(d); d.showModal();
  });
  window.demoConfirm = (t) => ask(t, false);
  window.demoPrompt = (t) => ask(t, true);

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="tel:"], a[href*="//wa.me/"], a[href*="//t.me/"]');
    if (a) { e.preventDefault(); J.toast('Демо: нөмірлер ойдан алынған, қоңырау мен хабарлама өшірулі'); }
  }, true);
}
