(() => {
  const root = document.documentElement;
  root.classList.add('js');

  // Phone menu
  const button = document.querySelector('.menu');
  const nav = document.getElementById('nav');
  const setMenu = open => {
    nav.classList.toggle('open', open);
    button.setAttribute('aria-expanded', open);
    button.textContent = open ? 'Close' : 'Menu';
  };
  button.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  nav.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); button.focus(); }
  });

  // Underline the menu item for the section on screen
  const marks = { projects: 'projects', dashboards: 'projects', python: 'projects', experience: 'experience', skills: 'skills', certificates: 'certificates', contact: 'contact' };
  const sections = [...document.querySelectorAll('main > section')];
  let waiting = false;
  const mark = () => {
    waiting = false;
    const line = innerHeight * 0.4;
    const atEnd = innerHeight + scrollY >= root.scrollHeight - 4;
    const here = atEnd ? sections.at(-1) : sections.filter(s => s.getBoundingClientRect().top <= line).pop();
    const id = here && marks[here.id];
    nav.querySelectorAll('a[href^="#"]').forEach(a => {
      if (a.hash === '#' + id) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  };
  addEventListener('scroll', () => { if (!waiting) { waiting = true; requestAnimationFrame(mark); } }, { passive: true });
  mark();

  // Bring content in as it is reached
  if (!('IntersectionObserver' in window)) return;
  const seen = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting || e.boundingClientRect.top < 0) { e.target.classList.add('seen'); seen.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.figures dl > div, .about > *, .head, .project > *, .sub, .card, .job, .skill-grid > div, .toolset, .records li, .certs li, .contact-grid > *').forEach(el => {
    const place = [...el.parentElement.children].indexOf(el);
    if (el.matches('.card, .figures div, .skill-grid > div, .certs li, .project > *')) el.style.setProperty('--d', (place % 3) * 0.08 + 's');
    el.classList.add('reveal');
    seen.observe(el);
  });
})();
