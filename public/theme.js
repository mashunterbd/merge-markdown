// Light and dark theme. Follows the system until the visitor picks one; only that choice is kept, in this browser.
const root = document.documentElement;
let saved = null;
try { saved = localStorage.getItem('theme'); } catch { /* storage blocked */ }
root.dataset.theme = saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

addEventListener('DOMContentLoaded', () => {
  document.getElementById('theme').onclick = () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* storage blocked */ }
  };
});
