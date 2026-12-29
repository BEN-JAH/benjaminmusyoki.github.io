(() => {
  const $ = id => document.getElementById(id);
  const DAY = 86400000;
  const first = Date.parse(DATA.firstDay + 'T00:00:00Z');
  const number = n => Math.round(n).toLocaleString('en');
  const money = n => '$' + number(n);
  const percent = n => (n * 100).toFixed(1) + '%';
  const date = (week, year) => new Date(first + week * 7 * DAY).toLocaleDateString('en-GB',
    { day: 'numeric', month: 'short', ...(year && { year: 'numeric' }), timeZone: 'UTC' });
  const sum = list => list.reduce((a, b) => a + b, 0);
  const el = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children.filter(c => c !== undefined && c !== null));
    return node;
  };
  const svg = (tag, attributes, text) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (text) node.textContent = text;
    return node;
  };

  // ---------- The order: the same rule as safe_share() in forecast.py ----------
  const share = ({ price, cost }, loss) => (price - cost) / (price - cost + loss * cost);
  const quantile = (ratios, level) => {           // ratios holds the 1st to the 99th percentile
    const at = Math.min(Math.max(level * 100 - 1, 0), 98), low = Math.floor(at);
    return ratios[low] + (ratios[Math.min(low + 1, 98)] - ratios[low]) * (at - low);
  };
  const lost = ({ price, cost }, order, sold) => ({
    short: Math.max(sold - order, 0) * (price - cost),
    left: Math.max(order - sold, 0) * cost * DATA.leftoverLoss,
  });

  // ---------- The chart ----------
  function draw(box, { past, from, next, range, real, label }) {
    const width = box.clientWidth, height = width < 560 ? 250 : 320;
    const m = { top: 24, right: 10, bottom: 30, left: 46 };
    const weeks = past.length + 4;
    const top = Math.max(10, ...past, ...(range ?? []).map(r => r[1]), ...(real ?? []));
    const power = 10 ** Math.floor(Math.log10(top / 3)), step = [1, 2, 5, 10].map(s => s * power).find(s => top / s <= 4.5);
    const max = Math.ceil(top / step) * step;
    const x = i => m.left + i / (weeks - 1) * (width - m.left - m.right);
    const y = v => height - m.bottom - v / max * (height - m.top - m.bottom);
    const path = points => 'M' + points.map(([i, v]) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('L');
    const last = past.length - 1;
    const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'img', 'aria-label': label });

    for (let v = 0; v <= max; v += step) {
      root.append(svg('line', { x1: m.left, x2: width - m.right, y1: y(v), y2: y(v), class: v ? 'grid' : 'base' }));
      root.append(svg('text', { x: m.left - 10, y: y(v) + 4, 'text-anchor': 'end' }, number(v)));
    }
    const every = width < 560 ? 10 : 5;
    for (let i = 0; i < weeks; i += every) {
      root.append(svg('text', { x: x(i), y: height - 6, 'text-anchor': i ? 'middle' : 'start' }, date(from + i)));
    }
    if (!next) root.append(svg('rect', { x: x(last + .5), y: m.top, width: x(weeks - 1) - x(last + .5) + 8, height: height - m.top - m.bottom, class: 'unseen' }));
    if (range) {
      const edge = [[last, past[last]]];
      root.append(svg('path', { class: 'band', d: path([...edge, ...range.map((r, k) => [last + 1 + k, r[1]]), ...range.map((r, k) => [last + 1 + k, r[0]]).reverse()]) + 'Z' }));
    }
    root.append(svg('path', { class: 'past', d: path(past.map((v, i) => [i, v])) }));
    if (next) root.append(svg('path', { class: 'next', d: path([[last, past[last]], ...next.map((v, k) => [last + 1 + k, v])]) }));
    if (real) root.append(svg('path', { class: 'real', d: path([[last, past[last]], ...real.map((v, k) => [last + 1 + k, v])]) }));
    root.append(svg('text', { class: 'name', x: width - m.right, y: 14, 'text-anchor': 'end' }, next ? 'Forecast' : real ? 'Revealed' : 'Next 4 weeks'));

    // Hover or touch: the nearest week and its numbers
    const cross = svg('line', { class: 'cross', y1: m.top, y2: height - m.bottom, visibility: 'hidden' });
    const dot = svg('circle', { r: 5, class: 'dot', visibility: 'hidden' });
    const tip = el('div', 'tip');
    tip.hidden = true;
    root.append(cross, dot);
    const show = event => {
      const at = event.clientX - box.getBoundingClientRect().left;
      const known = weeks - (next || real ? 1 : 5);
      const i = Math.min(Math.max(Math.round((at - m.left) / (x(1) - x(0))), 0), known);
      const k = i - past.length, value = k < 0 ? past[i] : (real ?? next)[k];
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i));
      dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(value));
      dot.setAttribute('class', k >= 0 && !real ? 'dot hot' : 'dot');
      cross.setAttribute('visibility', 'visible'); dot.setAttribute('visibility', 'visible');
      tip.replaceChildren(el('strong', '', `${number(value)} ${k >= 0 && !real ? 'forecast' : 'sold'}`), `Week of ${date(from + i, true)}`);
      if (k >= 0 && range && !real) tip.append(el('br'), `Likely ${number(range[k][0])} to ${number(range[k][1])}`);
      tip.hidden = false;
      const left = x(i) + 14 + tip.offsetWidth > width ? x(i) - 14 - tip.offsetWidth : x(i) + 14;
      tip.style.left = Math.max(left, 0) + 'px';
    };
    const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); };
    root.addEventListener('pointermove', show);
    root.addEventListener('pointerdown', show);
    root.addEventListener('pointerleave', hide);
    box.replaceChildren(root, tip);
  }

  // Charts are drawn to fit, so draw them again when the page changes width
  const drawn = new Map();
  const chart = (box, options) => { drawn.set(box, options); draw(box, options); };
  let seen = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth === seen) return;
    seen = innerWidth;
    for (const [box, options] of drawn) box.isConnected ? draw(box, options) : drawn.delete(box);
  });

  // ---------- The forecast ----------
  const picker = $('product'), slider = $('loss');
  const SHOWN = 26;
  DATA.products.map((p, i) => [p.name, i]).sort((a, b) => a[0].localeCompare(b[0])).forEach(([name, i]) => picker.append(new Option(name, i)));
  picker.value = DATA.products.findIndex(p => p.name === 'Colorbuds');

  function forecast() {
    const p = DATA.products[picker.value], loss = slider.value / 100;
    $('loss-out').textContent = slider.value + '%';
    const past = p.sales.slice(-SHOWN), from = DATA.weeks - past.length;
    const ready = p.forecast !== null;
    $('facts').hidden = !ready;
    document.querySelector('.assume').hidden = !ready;
    document.querySelector('.panel details').hidden = !ready;
    if (!ready) {
      $('order').textContent = 'Too new to forecast';
      $('why').textContent = `${p.name} has only been on sale for a few weeks. The model needs at least eight weeks of sales, so it gives no answer here.`;
      $('caption').textContent = 'Units sold each week, across all 50 stores.';
      chart($('chart'), { past, from, label: `Weekly sales of ${p.name}. There is no forecast.` });
      return;
    }
    const total = p.forecast * 4, enough = share(p, loss);
    const target = total * quantile(DATA.ratios, enough);
    const order = Math.max(0, Math.round(target - p.stock));
    const days = Math.round(p.stock / p.forecast * 7);
    const low = total * quantile(DATA.ratios, .1), high = total * quantile(DATA.ratios, .9);
    const profit = p.price - p.cost;
    const lean = enough > .55 ? 'running out costs more than having some left, so the order adds extra'
      : enough < .45 ? 'leftovers cost more than running out, so the order stays low'
      : 'the two risks cost about the same, so the order stays close to the forecast';
    $('order').textContent = order ? `${p.name}: order about ${number(order > 100 ? Math.round(order / 10) * 10 : order)}` : `${p.name}: no order needed yet`;
    $('why').textContent = `Each one earns $${profit.toFixed(2)} when it sells and loses $${(p.cost * loss).toFixed(2)} if it’s left over. For this toy, ${lean}.`;
    $('facts').replaceChildren(...[
      [`forecast to sell in four weeks, with a likely range of ${number(low)} to ${number(high)}`, number(total)],
      ['in stock across 50 stores', number(p.stock)],
      ['until that stock runs out, at the forecast pace', days > 90 ? 'Over 90 days' : `${days} days`],
    ].map(([name, value]) => el('div', '', el('dt', '', name), el('dd', '', value))));
    const next = Array(4).fill(p.forecast), range = DATA.weekRanges.map(r => r.map(v => v * p.forecast));
    $('caption').textContent = 'Units sold each week, across all 50 stores. The dotted line is the forecast, and the shaded area is where 8 in 10 past results would have landed.';
    chart($('chart'), { past, from, next, range, label: `Weekly sales of ${p.name}, with a forecast of about ${number(p.forecast)} a week for the next four weeks` });
    const cell = text => el('td', '', text);
    const head = ['Week starting', 'Forecast', 'Likely range'].map(h => { const th = el('th', '', h); th.scope = 'col'; return th; });
    $('table').replaceChildren(el('table', '', el('thead', '', el('tr', '', ...head)), el('tbody', '', ...next.map((v, k) =>
      el('tr', '', cell(date(DATA.weeks + k, true)), cell(number(v)), cell(`${number(range[k][0])} to ${number(range[k][1])}`))))));
  }
  picker.addEventListener('change', forecast);
  slider.addEventListener('input', forecast);
  forecast();

  // ---------- Beat the model ----------
  const game = $('game'), ROUNDS = 3;
  const all = DATA.rounds.flatMap(r => Object.keys(r.forecast).map(i => ({ round: r, i: Number(i) })));
  let turns, turn, score;

  function start(focus) {
    turns = []; turn = 0; score = { you: 0, model: 0 };
    while (turns.length < ROUNDS) {
      const pick = all[Math.floor(Math.random() * all.length)];
      if (!turns.some(t => t.i === pick.i)) turns.push(pick);
    }
    ask(focus);
  }

  function ask(focus = true) {
    const { round, i } = turns[turn], p = DATA.products[i], now = round.start;
    const from = Math.max(0, now - SHOWN), past = p.sales.slice(from, now);
    const title = el('h3', '', `${p.name}: how many will you order?`);
    title.tabIndex = -1;
    const input = el('input');
    Object.assign(input, { id: 'guess', type: 'number', min: 0, max: 99999, step: 1, required: true, inputMode: 'numeric' });
    const label = el('label', '', 'Your order for four weeks');
    label.htmlFor = 'guess';
    const button = el('button', 'btn hot', 'Place my order');
    const form = el('form', '', el('div', '', label, input), button);
    const box = el('div', 'chart');
    game.replaceChildren(
      el('p', 'round', `Round ${turn + 1} of ${ROUNDS}, ${date(now, true)}`), title,
      el('p', 'say-it', `The storeroom is empty. The last four weeks sold ${number(sum(past.slice(-4)))} in total. Each missed sale loses you $${(p.price - p.cost).toFixed(2)}, and each leftover loses you $${(p.cost * DATA.leftoverLoss).toFixed(2)}.`),
      box, form);
    chart(box, { past, from, label: `Weekly sales of ${p.name} up to ${date(now, true)}. The last four weeks were ${past.slice(-4).map(number).join(', ')}.` });
    form.addEventListener('submit', event => { event.preventDefault(); reveal(Math.round(input.valueAsNumber)); });
    if (focus) title.focus();
  }

  function shelf(who, order, sold, p, unit) {
    const { short, left } = lost(p, order, sold);
    const boxes = n => n > 0 ? Math.max(1, Math.round(n / unit)) : 0;
    const row = el('div', 'boxes');
    row.setAttribute('aria-hidden', 'true');
    [['', Math.min(order, sold)], ['left', order - sold], ['short', sold - order]].forEach(([kind, n]) => {
      for (let b = boxes(n); b > 0; b--) { const box = el('i', kind); box.style.setProperty('--n', row.children.length); row.append(box); }
    });
    const text = short ? `${number(sold - order)} missed sales` : left ? `${number(order - sold)} left over` : 'Exactly right';
    return el('div', 'shelf', el('h4', '', el('span', '', `${who} ordered ${number(order)}`), el('span', '', `Lost ${money(short + left)}`)), row, el('p', '', text + '.'));
  }

  function reveal(order) {
    const { round, i } = turns[turn], p = DATA.products[i], now = round.start;
    const model = Math.round(round.forecast[i] * quantile(round.ratios, share(p, DATA.leftoverLoss)));
    const real = p.sales.slice(now, now + 4), sold = sum(real);
    const total = o => { const l = lost(p, o, sold); return l.short + l.left; };
    const you = total(order), it = total(model);
    score.you += you; score.model += it; turn++;
    const from = Math.max(0, now - SHOWN), past = p.sales.slice(from, now);
    const most = Math.max(order, model, sold);
    const unit = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2500].find(u => most / u <= 60) ?? most / 60;
    const verdict = Math.round(you) === Math.round(it) ? 'A draw' : you < it ? 'You win this round' : 'The model wins this round';
    const title = el('h3', '', `${verdict}. ${number(sold)} sold.`);
    title.tabIndex = -1;
    const box = el('div', 'chart');
    const key = el('div', 'key', el('span', '', el('i'), 'Sold'), el('span', '', el('i', 'left'), 'Left over'), el('span', '', el('i', 'short'), 'Missed sale'),
      el('span', '', unit === 1 ? 'Each box is 1 toy' : `Each box is about ${number(unit)} toys`));
    const next = el('button', 'btn hot', turn < ROUNDS ? 'Next round' : 'See the final score');
    next.type = 'button';
    next.addEventListener('click', () => turn < ROUNDS ? ask() : finish());
    game.replaceChildren(el('p', 'round', `Round ${turn} of ${ROUNDS}, ${p.name}`), title,
      el('div', 'shelves', shelf('You', order, sold, p, unit), shelf('The model', model, sold, p, unit)), key, box, el('p', 'files', next));
    chart(box, { past, from, real, label: `The four revealed weeks sold ${real.map(number).join(', ')}` });
    title.focus();
  }

  function finish() {
    const you = Math.round(score.you), it = Math.round(score.model);
    const title = el('h3', '', you < it ? 'You beat the model' : you > it ? 'The model beat you' : 'It’s a draw');
    title.tabIndex = -1;
    const again = el('button', 'btn hot', 'Play again'), copy = el('button', 'btn ghost', 'Copy my score');
    again.type = copy.type = 'button';
    again.addEventListener('click', () => start(true));
    const note = el('p', 'copied');
    note.setAttribute('role', 'status');
    copy.addEventListener('click', async () => {
      const text = `I ran a toy shop’s stockroom and lost ${money(you)}. The forecasting model lost ${money(it)}. Can you do better? ${location.origin + location.pathname}#beat`;
      try { await navigator.clipboard.writeText(text); note.textContent = 'Copied. Paste it anywhere.'; }
      catch { note.textContent = text; }
    });
    const after = you < it
      ? 'Three rounds is a small sample, so luck plays a part. The model’s strength is doing this for every toy, every week.'
      : 'Three rounds is a small sample, so luck plays a part. Play again and you’ll get different toys.';
    const contact = el('a', '', 'ask me about your sales');
    contact.href = '../../index.html#contact';
    game.replaceChildren(el('p', 'round', 'Final score'), title,
      el('dl', 'facts', ...[['your losses', money(you)], ['the model’s losses', money(it)]].map(([a, b]) => el('div', '', el('dt', '', a), el('dd', '', b)))),
      el('p', 'say-it', after), el('p', '', 'Curious what it would say about your own stock? You can ', contact, '.'),
      el('p', 'files', again, copy), note);
    title.focus();
  }
  start(false);

  // ---------- How it was tested ----------
  const best = DATA.method, simple = 'Average of the last four weeks', names = Object.keys(DATA.testedOn).filter(n => !n.startsWith('Smoothing') || n === best);
  const label = n => n === best ? 'Exponential smoothing (chosen)' : n;
  const longest = Math.max(...names.map(n => DATA.testedOn[n]));
  $('methods').append(...names.sort((a, b) => DATA.testedOn[a] - DATA.testedOn[b]).map(n => {
    const fill = el('span', 'fill');
    fill.style.width = DATA.testedOn[n] / longest * 100 + '%';
    return el('div', n === best ? 'method mine' : 'method', el('span', '', label(n)), el('span', 'track', fill), el('strong', '', (DATA.testedOn[n] * 100).toFixed(1)));
  }));
  $('tested-lead').textContent = `Yes, modestly. I compared simple guesses, smoothing and three machine learning models on the earlier weeks, and smoothing came out best. Then I tested everything on the last 24 weeks, which had no part in that choice.`;
  const saved = 1 - DATA.moneyLost.model / DATA.moneyLost.simple;
  $('findings').append(...[
    `The forecast was off by ${percent(DATA.testedOn[best])}. Guessing “same as last week” was off by ${percent(DATA.testedOn['Same as last week'])}, and a plain four-week average by ${percent(DATA.testedOn[simple])}.`,
    `Toy by toy, it was closer than the four-week total only ${Math.round(DATA.closerThanSimple * 100)}% of the time. It did better when sales changed sharply, and slightly worse when they were steady.`,
    `Its orders would have lost ${money(DATA.moneyLost.model)} to empty shelves and leftovers. Reordering whatever sold in the last four weeks would have lost ${money(DATA.moneyLost.simple)}, so the model saved ${Math.round(saved * 100)}%. This uses my 25% leftover assumption.`,
    `The likely range was meant to hold 8 results in 10. It held ${Math.round(DATA.insideRange * 100)}% of the ${DATA.forecastsTested} forecasts tested, so it is slightly too cautious.`,
    `Gradient boosting did a little better on the test weeks. I kept smoothing, because switching after seeing the answers would make the test meaningless.`,
  ].map(t => el('li', '', t)));
})();
