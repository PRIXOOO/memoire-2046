// Navigation clavier légère partagée uniquement par les pages 1, 2 et 3 (jamais essentiel.html).
const PAGES = ['index.html', 'salle-artefact.html', 'transmission.html', 'essentiel.html'] as const;
let bound = false;

export function initNavKeys(): void {
  if (bound) return;
  bound = true;

  document.querySelectorAll<HTMLAnchorElement>('.steps a').forEach(a => {
    if (!a.title) a.title = 'Raccourcis clavier : ← → entre les salles · Échap : mode sobre';
  });
  const foot = document.querySelector<HTMLElement>('.footer');
  if (foot && !foot.querySelector('.kb-hint')) {
    const hint = document.createElement('span');
    hint.className = 'kb-hint';
    hint.style.opacity = '.68';
    hint.textContent = '← → Salles · Échap : sobre';
    foot.append(hint);
  }

  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;

    const raw = location.pathname.split('/').pop() || 'index.html';
    const page = raw.endsWith('.html') ? raw : `${raw}.html`;
    const idx = PAGES.indexOf(page as (typeof PAGES)[number]);

    if (e.key === 'ArrowRight' && idx >= 0 && idx < PAGES.length - 1) {
      e.preventDefault();
      location.href = `./${PAGES[idx + 1]}`;
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      location.href = `./${PAGES[idx - 1]}`;
    } else if (e.key === 'Escape') {
      // Laisse les popovers/modales ouverts se fermer en priorité.
      if (document.querySelector('.qr-modal:not([hidden]), .gif-pop:not([hidden]), .nick-pop:not([hidden])')) return;
      if (page === 'index.html') {
        const sc = document.getElementById('scrolly');
        if (sc) {
          const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
          window.scrollTo({ top: sc.offsetTop + Math.max(1, sc.offsetHeight - innerHeight) * 0.96, behavior: reduced ? 'auto' : 'smooth' });
        }
      } else if (page === 'salle-artefact.html') {
        const cloud = document.getElementById('sw-cloud') as HTMLInputElement | null;
        if (cloud?.checked) {
          cloud.checked = false;
          cloud.dispatchEvent(new Event('change'));
        }
      }
    }
  });
}
