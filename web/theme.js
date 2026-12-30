// Тема: выбор пользователя, иначе как в системе. Подключается в <head>, чтобы страница не мигала
window.theme = {
  get dark() { let t; try { t = localStorage.getItem('jt_theme'); } catch {} return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; },
  set dark(v) { try { localStorage.setItem('jt_theme', v ? 'dark' : 'light'); } catch {} this.apply(); },
  apply() { document.documentElement.classList.toggle('dark', this.dark); },
};
theme.apply();
