(() => {
  const preference = 'socialforge-theme';
  const automatic = window.matchMedia('(prefers-color-scheme: dark)');
  function apply() {
    let saved;
    try { saved = localStorage.getItem(preference); } catch {}
    const dark = saved ? saved === 'dark' : automatic.matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.getElementById('theme-toggle')?.setAttribute('aria-checked', String(dark));
  }
  apply();
  automatic.addEventListener('change', apply);
  window.addEventListener('storage', event => { if (event.key === preference) apply(); });
  document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.getElementById('theme-toggle');
    if (!toggle) return;
    apply();
    toggle.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(preference, next); } catch {}
      document.documentElement.dataset.theme = next;
      toggle.setAttribute('aria-checked', String(next === 'dark'));
    });
  });
})();
