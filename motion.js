(() => {
  const root = document.documentElement;
  const $$ = (q, el = document) => [...el.querySelectorAll(q)];
  const refresh = () => window.ScrollTrigger && ScrollTrigger.refresh();

  // The tree menu: one branch open at a time, with lines drawn from the root to each branch and leaf
  const button = document.querySelector('.menu');
  const tree = document.getElementById('tree');
  const canvas = tree.querySelector('.canvas');
  const lines = tree.querySelector('.lines');
  const branches = $$('.branches > li');
  const wide = matchMedia('(min-width: 821px)');

  const drawLines = () => {
    const box = canvas.getBoundingClientRect();
    const spot = el => {
      const r = el.getBoundingClientRect();
      return { left: r.left - box.left, right: r.right - box.left, bottom: r.bottom - box.top, y: (r.top + r.bottom) / 2 - box.top };
    };
    const line = (from, to, on) => {
      const a = spot(from), b = spot(to), bend = (a.right + b.left) / 2, x = a.left + 24;
      const d = wide.matches
        ? `M${a.right} ${a.y}C${bend} ${a.y} ${bend} ${b.y} ${b.left} ${b.y}`
        : `M${x} ${a.bottom}V${b.y - 12}Q${x} ${b.y} ${x + 12} ${b.y}H${b.left}`;
      return `<path pathLength="1" d="${d}"${on ? ' class="on"' : ''}/>`;
    };
    const start = tree.querySelector('.root');
    const open = branches.find(li => li.classList.contains('open'));
    // The open branch goes last so its colour sits on top
    lines.innerHTML = [...branches].sort((a, b) => (a === open) - (b === open)).map(li => line(start, li.querySelector('button'), li === open)).join('')
      + (open ? $$('li a', open).map(a => line(open.querySelector('button'), a, true)).join('') : '');
  };
  const openBranch = li => {
    branches.forEach(b => {
      b.classList.toggle('open', b === li);
      b.querySelector('button').setAttribute('aria-expanded', b === li);
    });
    drawLines();
  };
  const setMenu = open => {
    tree.classList.toggle('open', open);
    root.classList.toggle('tree-open', open);
    button.setAttribute('aria-expanded', open);
    button.querySelector('.word').textContent = open ? 'Close' : 'Menu';
    $$('main, footer').forEach(el => { el.inert = open; });
    if (open) openBranch(wide.matches ? branches[0] : null);
  };
  button.addEventListener('click', () => setMenu(!tree.classList.contains('open')));
  branches.forEach(li => li.querySelector('button').addEventListener('click', () => openBranch(li.classList.contains('open') && !wide.matches ? null : li)));
  tree.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && tree.classList.contains('open')) { setMenu(false); button.focus(); }
  });
  new ResizeObserver(() => { if (tree.classList.contains('open')) drawLines(); }).observe(canvas);

  // How I can help: a link to one item opens it, and "Get in touch" fills in the form
  const showService = hash => {
    const service = /^#service-\w+$/.test(hash) && document.querySelector(hash);
    if (service) service.open = true;
    return service;
  };
  // Opened as the click starts, so the page then travels to where the service ends up
  addEventListener('click', e => { const a = e.target.closest('a[href^="#service-"]'); if (a) showService(a.hash); }, true);
  addEventListener('hashchange', () => showService(location.hash));
  showService(location.hash)?.scrollIntoView?.();
  $$('.offers details, .can details').forEach(d => d.addEventListener('toggle', refresh));
  $$('[data-service]').forEach(a => a.addEventListener('click', () => { document.getElementById('service').value = a.dataset.service; }));

  // All projects: the buttons filter the cards, and the address remembers the choice
  const filters = $$('[data-show]');
  if (filters.length) {
    const cards = $$('[data-kind]');
    const show = kind => {
      if (!filters.some(b => b.dataset.show === kind)) kind = 'all';
      filters.forEach(b => b.setAttribute('aria-pressed', b.dataset.show === kind));
      cards.forEach(c => { c.hidden = kind !== 'all' && !c.dataset.kind.split(' ').includes(kind); });
      const shown = cards.filter(c => !c.hidden).length;
      document.getElementById('count').textContent = `${shown} project${shown === 1 ? '' : 's'}`;
      refresh();
    };
    filters.forEach(b => b.addEventListener('click', () => { history.replaceState(null, '', '#' + b.dataset.show); show(b.dataset.show); }));
    addEventListener('hashchange', () => show(location.hash.slice(1)));
    show(location.hash.slice(1));
  }

  // The photo comes down from the top when the front page opens, and each time a visitor scrolls back up to it
  const figure = document.querySelector('.figure');
  if (figure) {
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) { figure.classList.remove('land'); figure.classList.add('away'); }
      else if (entry.intersectionRatio >= 0.35) { figure.classList.remove('away'); figure.classList.add('land'); }
    }, { threshold: [0, 0.35] });
    const begin = () => watch.observe(figure.parentElement);
    figure.querySelector('img').decode().then(begin, begin);
  }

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
    const word = giant?.textContent;
    if (giant) {
      giant.innerHTML = [...word].map(c => `<span aria-hidden="true">${c}</span>`).join('');
      gsap.timeline({ defaults: { ease: 'power4.out' } })
        .from('.giant span', { yPercent: 40, opacity: 0, duration: 0.9, stagger: 0.04 })
        .from('.o1, .o2', { scale: 0.7, opacity: 0, duration: 0.8, stagger: 0.1 }, 0.6)
        .from('.hero .intro, .hero .actions', { opacity: 0, duration: 0.8 }, 0.8);
    }

    const scrub = (trigger, start, end) => ({ trigger, start, end, scrub: true });

    // Headings start as outlines and fill as they arrive
    $$('h2.big').forEach(h => gsap.fromTo(h, { '--f': '0%' }, { '--f': '100%', ease: 'none', scrollTrigger: scrub(h, 'top 92%', 'top 58%') }));

    // Everything else rises gently into place
    $$('.say, .figures > div, .can li, .feature, .offers details, .records li, .certs li, form').forEach(el =>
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
      if (giant) giant.textContent = word;
    };
  });
})();
