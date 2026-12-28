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

  // Closing picture: scattered points gather into a rising trend line, and part around the pointer
  const trend = document.querySelector('.trend canvas');
  if (trend) {
    const ctx = trend.getContext('2d');
    const css = getComputedStyle(root);
    const accent = css.getPropertyValue('--accent').trim();
    const bone = css.getPropertyValue('--bone').trim();
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const clamp = v => Math.min(1, Math.max(0, v));
    const ease = v => 1 - (1 - v) ** 3;
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // Heights run from 0 at the top of the picture to 1 at the bottom
    const curve = t => 0.9 - 0.58 * t ** 1.7 - 0.045 * Math.sin(t * 9);
    const points = Array.from({ length: 260 }, (_, i) => {
      const t = random();
      return {
        t, from: [random(), 0.3 + random() * 0.66],
        off: (random() + random() + random() - 1.5) * 0.13,
        size: 1.6 + random() * 2.6, wait: t * 0.35 + random() * 0.15,
        colour: i % 6 ? bone : accent, fade: i % 6 ? 0.25 + random() * 0.5 : 0.95, dx: 0, dy: 0
      };
    });
    let w = 0, h = 0, began = 0, frame = 0, pointer = null, seen = false;

    const draw = now => {
      frame = 0;
      const time = still.matches ? 9 : (now - began) / 1000;
      const count = w < 700 ? 150 : points.length;
      let moving = time < 3.4;
      ctx.clearRect(0, 0, w, h);
      for (const p of points.slice(0, count)) {
        const go = ease(clamp((time - 0.3 - p.wait) / 1.5));
        const x = (p.from[0] + (p.t - p.from[0]) * go) * w;
        const y = (p.from[1] + (curve(p.t) + p.off - p.from[1]) * go) * h;
        let tx = 0, ty = 0;
        if (pointer) {
          const ax = x - pointer[0], ay = y - pointer[1], far = Math.hypot(ax, ay) || 1;
          const push = Math.max(0, 110 - far) * 0.55;
          tx = ax / far * push; ty = ay / far * push;
        }
        p.dx += (tx - p.dx) * 0.12; p.dy += (ty - p.dy) * 0.12;
        if (Math.abs(tx - p.dx) + Math.abs(ty - p.dy) > 0.1) moving = true;
        ctx.globalAlpha = p.fade * clamp(time / 0.5);
        ctx.fillStyle = p.colour;
        ctx.beginPath(); ctx.arc(x + p.dx, y + p.dy, p.size, 0, 7); ctx.fill();
      }
      const drawn = ease(clamp((time - 1.7) / 1.5));
      if (drawn > 0) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = accent; ctx.lineWidth = w < 700 ? 3 : 4; ctx.lineCap = ctx.lineJoin = 'round';
        ctx.beginPath();
        const end = drawn * 0.95;
        for (let t = 0; t <= end; t += 0.005) ctx.lineTo(t * w, curve(t) * h);
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.beginPath(); ctx.arc(end * w, curve(end) * h, w < 700 ? 7 : 10, 0, 7); ctx.fill();
      }
      if (moving && seen) wake();
    };
    const wake = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const fit = () => {
      const sharp = Math.min(devicePixelRatio || 1, 2);
      w = trend.clientWidth; h = trend.clientHeight;
      trend.width = w * sharp; trend.height = h * sharp;
      ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
      wake();
    };
    new ResizeObserver(fit).observe(trend);
    // Play each time it comes into view, and rest when it is out of sight
    new IntersectionObserver(([entry]) => {
      const now = entry.intersectionRatio >= 0.35;
      if (now && !seen) { seen = true; began = performance.now(); wake(); }
      if (!entry.isIntersecting) seen = false;
    }, { threshold: [0, 0.35] }).observe(trend);
    if (matchMedia('(hover: hover)').matches && !still.matches) {
      trend.addEventListener('pointermove', e => { pointer = [e.offsetX, e.offsetY]; wake(); });
      trend.addEventListener('pointerleave', () => { pointer = null; wake(); });
    }
  }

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


    document.fonts.ready.then(() => ScrollTrigger.refresh());
    return () => {
      if (lenis) { gsap.ticker.remove(tick); lenis.destroy(); }
      giant.textContent = word;
    };
  });
})();
