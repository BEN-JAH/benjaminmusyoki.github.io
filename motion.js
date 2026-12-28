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
      lenis = new Lenis({ lerp: 0.14, anchors: { offset: 0 } });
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
      .from('.giant span', { yPercent: 40, opacity: 0, duration: 0.9, stagger: 0.04 })
      .from('.figure', { y: 60, opacity: 0, duration: 1 }, 0.25)
      .from('.o1, .o2', { scale: 0.7, opacity: 0, duration: 0.8, stagger: 0.1 }, 0.6)
      .from('.hero .intro, .hero .actions', { opacity: 0, duration: 0.8 }, 0.8);

    const scrub = (trigger, start, end) => ({ trigger, start, end, scrub: true });

    // The strip of project pictures drifts slowly one way
    gsap.to('.row', { x: () => -innerWidth * 0.3, ease: 'none', scrollTrigger: scrub('.reel', 'top bottom', 'bottom top') });

    // Headings start as outlines and fill as they arrive
    $$('.big').forEach(h => gsap.fromTo(h, { '--f': '0%' }, { '--f': '100%', ease: 'none', scrollTrigger: scrub(h, 'top 92%', 'top 58%') }));

    // Everything else rises gently into place
    $$('.say, .figures > div, .can li, .project, .card, .records li, .certs li, form').forEach(el =>
      gsap.from(el, { y: 24, opacity: 0, duration: 0.6, ease: 'power2.out', clearProps: 'transform,opacity', scrollTrigger: { trigger: el, start: 'top 97%', once: true } }));
    // Experience: the line draws down to the next role, its dot fills in, then the role arrives
    $$('.job').forEach(job => {
      gsap.fromTo(job, { '--grow': 0 }, { '--grow': 1, ease: 'none', scrollTrigger: scrub(job, 'top 75%', 'bottom 75%') });
      gsap.timeline({ defaults: { ease: 'power2.out' }, scrollTrigger: { trigger: job, start: 'top 82%', once: true } })
        .fromTo(job, { '--dot': 0 }, { '--dot': 1, duration: 0.45 })
        .from(job.querySelector('.when'), { opacity: 0, x: -20, duration: 0.6 }, 0.05)
        .from(job.querySelector('.role'), { opacity: 0, y: 36, duration: 0.75 }, 0.1)
        .from(job.querySelectorAll('dl > div'), { opacity: 0, y: 12, duration: 0.45, stagger: 0.07 }, 0.3);
    });

    gsap.from('.chart i', { scaleY: 0.05, stagger: 0.03, ease: 'none', scrollTrigger: scrub('.chart', 'top bottom', 'bottom bottom') });

    document.fonts.ready.then(() => ScrollTrigger.refresh());
    return () => {
      if (lenis) { gsap.ticker.remove(tick); lenis.destroy(); }
      giant.textContent = word;
    };
  });
})();
