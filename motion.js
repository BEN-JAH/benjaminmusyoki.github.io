(() => {
  const root = document.documentElement;
  const $$ = (q, el = document) => [...el.querySelectorAll(q)];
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
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); button.focus(); }
  });

  // Colour the menu item for the section on screen
  const sections = $$('main > section');
  const mark = () => {
    const atEnd = innerHeight + scrollY >= root.scrollHeight - 4;
    const here = atEnd ? sections.at(-1) : sections.filter(s => s.getBoundingClientRect().top <= innerHeight * 0.4).pop();
    $$('a[href^="#"]', nav).forEach(a => {
      if (here && a.hash === '#' + here.id) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  };
  let waiting = false;
  addEventListener('scroll', () => {
    if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; mark(); }); }
  }, { passive: true });
  mark();

  // Everything below is decoration. Without the libraries, or with reduced motion, the page is simply still.
  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    // Smooth wheel scrolling and smooth travel to menu links
    let lenis, tick;
    if (window.Lenis) {
      lenis = new Lenis({ lerp: 0.11, anchors: { offset: 0 } });
      lenis.on('scroll', ScrollTrigger.update);
      tick = t => lenis.raf(t * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    }

    // Opening
    const giant = document.querySelector('.giant');
    const word = giant.textContent;
    giant.innerHTML = [...word].map(c => `<span aria-hidden="true">${c}</span>`).join('');
    gsap.timeline({ defaults: { ease: 'power4.out' } })
      .from('.giant span', { yPercent: 110, opacity: 0, duration: 1.1, stagger: 0.05 })
      .from('.figure', { y: 160, opacity: 0, duration: 1.2 }, 0.25)
      .from('.o1, .o2', { scale: 0, rotation: -60, duration: 1.1, stagger: 0.12, ease: 'back.out(1.6)' }, 0.7)
      .from('.hero .intro, .hero .actions', { opacity: 0, duration: 0.8 }, 0.8);

    const scrub = (trigger, start, end) => ({ trigger, start, end, scrub: 0.6 });
    gsap.to('.giant', { yPercent: 45, ease: 'none', scrollTrigger: scrub('.hero', 'top top', 'bottom top') });

    // Project pictures slide in opposite directions
    gsap.to('.row:nth-child(1)', { x: () => -innerWidth * 0.55, ease: 'none', scrollTrigger: scrub('.reel', 'top bottom', 'bottom top') });
    gsap.to('.row:nth-child(2)', { x: () => innerWidth * 0.5, ease: 'none', scrollTrigger: scrub('.reel', 'top bottom', 'bottom top') });

    // Headings start as outlines and fill as they arrive
    $$('.big').forEach(h => gsap.fromTo(h, { '--f': '0%' }, { '--f': '100%', ease: 'none', scrollTrigger: scrub(h, 'top 88%', 'top 42%') }));

    // The introduction lights up word by word
    const say = document.querySelector('.say');
    say.innerHTML = say.textContent.trim().split(/\s+/).map(w => `<span>${w}</span>`).join(' ');
    gsap.fromTo('.say span', { opacity: 0.22 }, { opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: scrub(say, 'top 82%', 'bottom 55%') });

    // 3D objects drift
    const far = innerWidth > 700 ? 1 : 0.2;
    gsap.fromTo('.o3', { y: 160 * far, rotation: -25 }, { y: -160 * far, rotation: 20, ease: 'none', scrollTrigger: scrub('.about', 'top bottom', 'bottom top') });
    gsap.fromTo('.o4', { y: 260 * far, rotation: 25 }, { y: -200 * far, rotation: -20, ease: 'none', scrollTrigger: scrub('.about', 'top bottom', 'bottom top') });
    $$('.o1, .o2').forEach((o, i) => { o.classList.add('bob'); o.style.animationDelay = -i * 2 + 's'; });
    let point;
    if (matchMedia('(hover: hover)').matches) {
      const moves = $$('.o1, .o2').map((o, i) => [gsap.quickTo(o, 'x', { duration: 0.9 }), gsap.quickTo(o, 'y', { duration: 0.9 }), i ? -46 : 34]);
      point = e => moves.forEach(([x, y, by]) => { x((e.clientX / innerWidth - 0.5) * by); y((e.clientY / innerHeight - 0.5) * by); });
      document.querySelector('.hero').addEventListener('pointermove', point);
    }

    // Dashboards stack: each one settles back as the next covers it
    const slabs = $$('.slab');
    slabs.slice(0, -1).forEach((s, i) => gsap.to(s, { scale: 0.93 + i * 0.015, ease: 'none', scrollTrigger: scrub(slabs[i + 1], 'top bottom', 'top 20%') }));

    // Everything else rises gently into place
    $$('.figures > div, .can li, .project, .card, .job, .records li, .certs li, form').forEach(el =>
      gsap.from(el, { y: 60, opacity: 0, duration: 0.9, ease: 'power3.out', clearProps: 'transform,opacity', scrollTrigger: { trigger: el, start: 'top 94%', once: true } }));
    gsap.from('.chart i', { scaleY: 0.05, stagger: 0.03, ease: 'none', scrollTrigger: scrub('.chart', 'top bottom', 'bottom bottom') });

    document.fonts.ready.then(() => ScrollTrigger.refresh());
    return () => {
      if (lenis) { gsap.ticker.remove(tick); lenis.destroy(); }
      if (point) document.querySelector('.hero').removeEventListener('pointermove', point);
      giant.textContent = word;
    };
  });
})();
