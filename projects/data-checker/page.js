(() => {
  const $ = id => document.getElementById(id);
  const LIMIT = 15 * 1024 * 1024;
  const input = $('file'), drop = $('drop'), message = $('message'), results = $('results');

  // Everything from the file goes on the page as plain text, never as HTML
  const el = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children.filter(c => c !== undefined && c !== null));
    return node;
  };

  const table = ({ head, rows, more }) => {
    const body = el('tbody', '', ...rows.map(r => el('tr', '', ...r.map(c => el('td', '', c)))));
    const headings = head.map(h => { const th = el('th', '', h); th.scope = 'col'; return th; });
    const list = [el('table', '', el('thead', '', el('tr', '', ...headings)), body)];
    if (more > 0) list.push(el('p', 'tools', `And ${more.toLocaleString('en')} more.`));
    return el('div', 'found', ...list);
  };

  const bars = ({ name, bars: list }) => {
    const top = Math.max(...list.map(b => b.value)) || 1;
    return el('div', 'compare', el('h4', '', name), ...list.map(b => {
      const fill = el('span', 'fill');
      fill.style.width = Math.max(b.value / top * 100, 0.6) + '%';
      return el('div', 'bar', el('span', '', b.label), el('span', 'track', fill), el('strong', '', b.text));
    }));
  };

  const months = ({ name, list, cut }) => {
    const top = Math.max(...list.map(m => m.value));
    const chart = el('ol', 'months', ...list.map(m => {
      const fill = el('span', m.partial ? 'fill partial' : 'fill');
      fill.style.height = m.value / top * 100 + '%';
      const [word, year] = m.label.split(' ');
      const item = el('li', '', el('span', 'count', m.value.toLocaleString('en')), el('span', 'column', fill), el('span', 'label', word, el('br'), year));
      item.title = `${m.label}: ${m.value.toLocaleString('en')} rows${m.partial ? ', not a full month' : ''}`;
      return item;
    }));
    const key = list.some(m => m.partial) ? ' Orange marks a month that is not complete.' : '';
    return el('figure', '', el('div', 'scroll', chart), el('figcaption', '', `Rows per month, by ${name}${cut ? ', last 18 months' : ''}.${key}`));
  };

  const card = c => el('article', 'result', el('p', 'flag', 'Worth a look'), el('h3', '', c.title), el('p', 'say-it', c.lead),
    c.months && months(c.months), ...(c.bars ?? []).map(bars), c.table && table(c.table),
    c.notes.length ? el('ul', '', ...c.notes.map(n => el('li', '', n))) : null);

  let report = '';
  function render(name, found) {
    const look = found.checks.filter(c => c.look), fine = found.checks.filter(c => !c.look);
    const title = look.length ? `${look.length} of ${found.checks.length} checks found something in ${name}` : `Nothing found in ${name}`;
    const size = `${found.rows.toLocaleString('en')} rows and ${found.columns.toLocaleString('en')} columns checked.`;
    $('verdict').textContent = title;
    $('size').textContent = size + (look.length ? '' : ' That does not prove the numbers are right, so do the two checks below as well.');
    $('look').replaceChildren(...look.map(card));
    $('fine').replaceChildren(...fine.map(c => el('li', '', el('strong', '', c.title), el('span', '', [c.lead, ...c.notes].join(' ')), el('em', '', c.none ? 'Not in this file' : 'Nothing found'))));
    $('fine').hidden = !fine.length;
    report = [title, size, ...look.flatMap(c => ['', c.title, c.lead, ...(c.bars ?? []).map(b => `- ${b.name}: ${b.bars.map(x => `${x.label.toLowerCase()} ${x.text}`).join(', ')}`), ...(c.table?.rows ?? []).map(r => '- ' + r.map((v, i) => `${c.table.head[i]}: ${v}`).join(', ')), ...c.notes.map(n => '- ' + n)]),
      ...(fine.some(c => !c.none) ? ['', 'Nothing found: ' + fine.filter(c => !c.none).map(c => c.title).join(', ')] : [])].join('\n');
    $('copy').textContent = 'Copy the results';
    results.hidden = false;
    $('verdict').focus({ preventScroll: true });
    results.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  const say = text => { message.textContent = text; };
  const pause = () => new Promise(done => setTimeout(done, 30));

  async function run(name, getText) {
    results.hidden = true;
    say('Checking…');
    await pause();
    try {
      const found = DataChecker.check(await getText());
      say('');
      render(name, found);
    } catch (error) {
      say(error instanceof Error && error.message ? error.message : 'This file could not be read.');
    }
  }

  async function read(file) {
    const data = new Uint8Array(await file.arrayBuffer());
    if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data);
    if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be').decode(data);
    if (data.subarray(0, 4000).includes(0)) throw new Error('This is not a text file. Save it as CSV and try again.');
    try { return new TextDecoder('utf-8', { fatal: true }).decode(data); }
    catch { return new TextDecoder('windows-1252').decode(data); }
  }

  function open(file) {
    if (!file) return;
    if (/\.(xlsx?|xlsm|xlsb|ods|numbers)$/i.test(file.name)) { results.hidden = true; say('This is a spreadsheet file. In Excel or Google Sheets, save or download it as CSV first, then choose that file.'); return; }
    if (file.size > LIMIT) { results.hidden = true; say('This file is over 15 MB, which is too big to check in a browser. Try a smaller part of it.'); return; }
    run(file.name, () => read(file));
  }

  input.addEventListener('change', () => { open(input.files[0]); input.value = ''; });
  $('sample').addEventListener('click', () => run('the sample orders', () => DataChecker.sample()));
  // A file dropped beside the box should not replace the page
  for (const type of ['dragover', 'drop']) addEventListener(type, e => e.preventDefault());
  addEventListener('dragover', () => drop.classList.add('over'));
  addEventListener('dragleave', e => { if (!e.relatedTarget) drop.classList.remove('over'); });
  addEventListener('drop', e => { drop.classList.remove('over'); open(e.dataTransfer.files[0]); });
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(report); $('copy').textContent = 'Copied'; }
    catch { $('copy').textContent = 'Your browser blocked copying'; }
  });
})();
