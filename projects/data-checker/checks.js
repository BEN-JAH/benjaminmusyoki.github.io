// The checks behind the data checker page. No page code in here: give check() the
// text of a CSV file and it returns what it found.
(() => {
  const DAY = 86400000;
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const NO_VALUE = new Set(['na', 'n/a', '#n/a', 'nan', 'null', '-', '--', '?', 'tbc', 'tbd']);
  const CODE_NAME = /^(phone|mobile|zip|postcode|postal)/i;
  const isId = name => /(^|[\s_-])(id|no|nr|number|code|key|ref|reference|uuid|sku)\.?$/i.test(name) || /[a-z](ID|Id|No|Code|Key|Ref)$/.test(name) || CODE_NAME.test(name);
  const PLACE_NAME = /^(lat|latitude|lon|lng|long|longitude)$/i;
  const TOTAL_NAME = /amount|total|revenue|sales|cost|quantity|qty|paid|profit|value/i;

  const sum = list => list.reduce((a, b) => a + b, 0);
  const plural = (n, one, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
  const show = n => n.toLocaleString('en', Math.abs(n) >= 1 || n === 0
    ? { maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2 } : { maximumSignificantDigits: 3 });
  const share = (part, whole) => {
    const p = part / whole * 100;
    return p > 0 && p < 1 ? 'under 1%' : p > 99 && p < 100 ? 'over 99%' : Math.round(p) + '%';
  };
  const names = list => list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list.at(-1);
  const some = (list, max) => list.length > max ? list.slice(0, max).join(', ') + ` and ${plural(list.length - max, 'more', 'more')}` : names(list);
  const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const month = (m, style = 'long') => new Date(Date.UTC(Math.floor(m / 12), m % 12)).toLocaleDateString('en-GB', { month: style, year: 'numeric', timeZone: 'UTC' });
  const monthOf = t => { const d = new Date(t); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
  const monthEnd = m => Date.UTC(Math.floor(m / 12), m % 12 + 1, 0);
  const quantile = (sorted, q) => {
    const at = (sorted.length - 1) * q, low = Math.floor(at);
    return sorted[low] + (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]) * (at - low);
  };

  /* Reading the file */

  function split(text, mark) {
    const rows = [];
    let row = [], cell = '', quoted = false, start = 0, i = 0;
    const endCell = () => { row.push(cell + text.slice(start, i)); cell = ''; };
    for (; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') continue;
        cell += text.slice(start, i);
        if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
        start = i + 1;
      } else if (c === '"' && !cell && !text.slice(start, i).trim()) {
        quoted = true; start = i + 1;
      } else if (c === mark) {
        endCell(); start = i + 1;
      } else if (c === '\n' || c === '\r') {
        endCell(); rows.push(row); row = [];
        if (c === '\r' && text[i + 1] === '\n') i++;
        start = i + 1;
      }
    }
    if (start < text.length || cell || row.length) { endCell(); rows.push(row); }
    return { rows, unclosed: quoted };
  }

  const commonWidth = rows => {
    const seen = new Map();
    for (const row of rows) if (row.some(c => c.trim())) seen.set(row.length, (seen.get(row.length) ?? 0) + 1);
    return [...seen].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] ?? [0, 0];
  };

  // The separator that splits the most lines into the same number of cells
  function findMark(text) {
    const start = text.slice(0, 200000);
    let best = [',', 0];
    for (const mark of [',', ';', '\t', '|']) {
      const rows = split(start, mark).rows.slice(0, 200);
      const [width, count] = commonWidth(rows);
      const score = width > 1 ? count / rows.length + Math.min(width, 50) / 1000 : 0;
      if (score > best[1]) best = [mark, score];
    }
    return best[0];
  }

  // Which character marks the decimals can only be told from the whole column
  function numberReader(values) {
    let comma = 0, point = 0;
    for (const v of values) {
      if (/^[^\d]*\d{1,3}(\.\d{3})+,\d+\D*$|^[^\d.,]*\d+,(\d{1,2}|\d{4,})\D*$/.test(v)) comma++;
      else if (/\.\d+\D*$/.test(v) && !/^\D*\d{1,3}(\.\d{3})+\D*$/.test(v)) point++;
    }
    const decimalComma = comma > point;
    return v => {
      let s = v.replace(/[\s\u00a0\u202f']/g, '');
      const negative = /^\(.*\)$/.test(s) || /^[^\d]*[-\u2212]/.test(s);
      s = s.replace(/^\(|\)$/g, '').replace(/^[-+\u2212]/, '').replace(/^([$€£¥₦₹]|[A-Za-z]{2,3}\.?(?=[\d-]))/, '').replace(/^[-\u2212]/, '').replace(/([$€£¥₦₹%]|KES|USD|EUR|GBP)$/i, '');
      if (decimalComma) s = s.replace(/\.(?=\d{3})/g, '').replace(',', '.');
      else if (/^\d{1,3}(,\d{2,3})+(\.\d+)?$/.test(s)) s = s.replaceAll(',', '');
      if (!/^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return NaN;
      return negative ? -Number(s) : Number(s);
    };
  }

  const TIME = '(?:[T ,]+\\d{1,2}:\\d{2}.*)?$';
  const YEAR_FIRST = new RegExp('^(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})' + TIME);
  const YEAR_LAST = new RegExp('^(\\d{1,2})[-/.](\\d{1,2})[-/.](\\d{4}|\\d{2})' + TIME);
  const DAY_WORD = new RegExp('^(\\d{1,2})(?:st|nd|rd|th)?[- ]([a-z]{3,9})\\.?,?[- ](\\d{4}|\\d{2})' + TIME, 'i');
  const WORD_DAY = new RegExp('^([a-z]{3,9})\\.? (\\d{1,2})(?:st|nd|rd|th)?,? (\\d{4})' + TIME, 'i');

  function dateParts(v, named) {
    let m;
    if (v.length < 6 || v.length > 40 || !/\d/.test(v)) return null;
    if ((m = v.match(YEAR_FIRST))) return { y: +m[1], m: +m[2], d: +m[3] };
    if ((m = v.match(YEAR_LAST))) return { y: +m[3], a: +m[1], b: +m[2] };
    if ((m = v.match(DAY_WORD))) return { y: +m[3], m: word(m[2]), d: +m[1] };
    if ((m = v.match(WORD_DAY))) return { y: +m[3], m: word(m[1]), d: +m[2] };
    if ((m = v.match(/^(\d{4})[-/](\d{1,2})$/))) return { y: +m[1], m: +m[2], d: 1, monthly: true };
    if ((m = v.match(/^([a-z]{3,9})\.?[- ](\d{4}|\d{2})$/i)) && word(m[1])) return { y: +m[2], m: word(m[1]), d: 1, monthly: true };
    if (named && (m = v.match(/^((?:19|20)\d{2})(\d{2})(\d{2})$/))) return { y: +m[1], m: +m[2], d: +m[3] };
    return null;
  }
  const FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const word = w => { w = w.toLowerCase(); return w === 'sept' ? 9 : (FULL.indexOf(w) + 1) || (MONTHS.indexOf(w) + 1); };
  const stamp = (y, m, d) => {
    if (y < 100) y += y < 50 ? 2000 : 1900;
    const t = Date.UTC(y, m - 1, d), back = new Date(t);
    return back.getUTCMonth() === m - 1 && back.getUTCDate() === d && m > 0 ? t : NaN;
  };

  function readColumn(name, cells) {
    const col = { name, blank: 0, stand: new Map(), type: 'text', cells };
    const filled = [];
    cells.forEach((v, i) => {
      if (!v) col.blank++;
      else if (NO_VALUE.has(v.toLowerCase())) col.stand.set(v, (col.stand.get(v) ?? 0) + 1);
      else filled.push([i, v]);
    });
    col.filled = filled;
    col.missing = cells.length - filled.length;
    if (!filled.length) { col.type = 'empty'; return col; }
    const enough = filled.length * 0.8;

    const named = /date|day|time/i.test(name);
    const parts = filled.map(([, v]) => dateParts(v, named));
    if (parts.filter(Boolean).length >= enough) {
      const first = parts.filter(p => p?.a > 12 && p.b <= 12).length, second = parts.filter(p => p?.b > 12 && p.a <= 12).length;
      const short = parts.filter(p => p?.a).length;
      const dayFirst = first >= second;
      col.type = 'date';
      col.order = !short ? 'clear' : first && second ? 'both' : first || second ? 'clear' : 'unknown';
      col.monthly = parts.every(p => !p || p.monthly);
      col.values = []; col.odd = [];
      parts.forEach((p, k) => {
        let t = NaN;
        if (p?.a) {
          t = dayFirst ? stamp(p.y, p.b, p.a) : stamp(p.y, p.a, p.b);
          if (Number.isNaN(t)) t = dayFirst ? stamp(p.y, p.a, p.b) : stamp(p.y, p.b, p.a);
        } else if (p) t = stamp(p.y, p.m, p.d);
        (Number.isNaN(t) ? col.odd : col.values).push([filled[k][0], Number.isNaN(t) ? filled[k][1] : t]);
      });
      if (!col.values.length) col.type = 'text';
      return col;
    }

    const read = numberReader(filled.map(f => f[1]));
    const numbers = filled.map(([i, v]) => [i, read(v), v]);
    const good = numbers.filter(n => !Number.isNaN(n[1]));
    if (good.length >= enough) {
      col.type = 'number';
      col.values = good.map(([i, n]) => [i, n]);
      col.odd = numbers.filter(n => Number.isNaN(n[1])).map(([i, , v]) => [i, v]);
      const whole = good.every(n => Number.isInteger(n[1]));
      const inOrder = whole && good.length > 5 && good.every((n, k) => !k || n[1] === good[k - 1][1] + 1);
      col.label = isId(name) || PLACE_NAME.test(name) || inOrder || good.some(n => /^0\d+$/.test(n[2]))
        || (whole && /year/i.test(name) && good.every(n => n[1] >= 1800 && n[1] <= 2200));
    }
    return col;
  }

  /* The checks. Each returns { title, look, lead, notes, table, bars, months } */

  function rowsAndColumns(file) {
    const notes = [];
    const { columns, uneven, emptyRows, skipped, unnamed, repeatedNames, unclosed } = file;
    if (unclosed) notes.push('A quotation mark is opened and never closed, so rows after it may have been read as one long cell.');
    if (uneven.length) notes.push(`${plural(uneven.length, 'row has', 'rows have')} more or fewer cells than the ${plural(columns.length, 'column')} in the heading, so values may sit in the wrong column. Look at ${uneven.length === 1 ? 'row' : 'rows'} ${some(uneven, 6)}.`);
    if (repeatedNames.length) notes.push(`More than one column is called ${names(repeatedNames.map(n => `“${n}”`))}. A chart or lookup may use the wrong one.`);
    if (unnamed.length) notes.push(`${plural(unnamed.length, 'column has', 'columns have')} no name: column ${some(unnamed, 6)}.`);
    if (columns.every(c => c.name && !/[a-z]/i.test(c.name))) notes.push('The first row looks like data, not column names. If the file has no headings, that row was left out of the checks.');
    const look = notes.length > 0;
    if (emptyRows) notes.push(`${plural(emptyRows, 'empty row was', 'empty rows were')} ignored.`);
    if (skipped) notes.push(`${plural(skipped, 'line')} above the column headings ${skipped === 1 ? 'was' : 'were'} skipped.`);
    return { title: 'Rows and columns', look, lead: look ? 'The table itself needs attention first, because it can affect every other check.' : 'Every row has the same number of cells, and every column has its own name.', notes };
  }

  function duplicates({ columns, rows, lines }) {
    const seen = new Map(), copies = [], unique = [];
    rows.forEach((row, i) => {
      const key = row.join('\u001f');
      if (seen.has(key)) copies.push([i, seen.get(key)]); else { seen.set(key, i); unique.push(i); }
    });
    const notes = [];
    let table;
    if (copies.length) {
      const extra = new Set(copies.map(c => c[0]));
      for (const col of columns.filter(c => c.type === 'number' && !c.label && TOTAL_NAME.test(c.name)).slice(0, 2)) {
        const all = sum(col.values.map(v => v[1])), added = sum(col.values.filter(v => extra.has(v[0])).map(v => v[1]));
        if (added) notes.push(`With the copies left in, ${col.name} adds up to ${show(all)}. Without them it is ${show(all - added)}.`);
      }
      table = { head: ['Copied row', 'Same as row'], rows: copies.slice(0, 5).map(([a, b]) => [show(lines[a]), show(lines[b])]), more: copies.length - 5 };
    }
    const kept = new Set(unique);
    for (const col of columns) {
      if (!isId(col.name) || CODE_NAME.test(col.name)) continue;
      const count = new Map();
      for (const [i, v] of col.filled) if (kept.has(i)) count.set(v, (count.get(v) ?? 0) + 1);
      const again = [...count].filter(c => c[1] > 1), total = sum([...count.values()]);
      // A column that repeats a lot is a link to another table, not this table's own ID
      if (again.length && count.size >= total * 0.9) notes.push(`${col.name} looks like it should be different on every row, but ${plural(again.length, 'value is', 'values are')} used more than once, such as ${some(again.slice(0, 3).map(a => a[0]), 3)}.`);
    }
    const look = copies.length > 0 || notes.length > 0;
    return {
      title: 'Repeated rows', look, notes, table,
      lead: copies.length ? `${plural(copies.length, 'row is an exact copy', 'rows are exact copies')} of another row (${share(copies.length, rows.length)} of the file). If they are not real repeats, the totals will be too high.`
        : look ? 'No row is an exact copy of another, but an ID repeats.' : 'No row is an exact copy of another.'
    };
  }

  function blanks({ columns, rows }) {
    const gaps = columns.filter(c => c.missing).sort((a, b) => b.missing - a.missing);
    if (!gaps.length) return { title: 'Blanks', look: false, lead: 'Every cell has a value.', notes: [] };
    const notes = [];
    const stand = new Map();
    for (const c of gaps) for (const [v, n] of c.stand) stand.set(v, (stand.get(v) ?? 0) + n);
    if (stand.size) notes.push(`These were counted as blank: ${names([...stand].slice(0, 6).map(([v, n]) => `“${v}” (${n.toLocaleString('en')})`))}.`);
    const col = gaps.find(c => c.type === 'number' && !c.label && c.missing >= rows.length * 0.01 && sum(c.values.map(v => v[1])));
    if (col) {
      const total = sum(col.values.map(v => v[1]));
      notes.push(`The average ${col.name} is ${show(total / col.values.length)} if blanks are left out, and ${show(total / (col.values.length + col.missing))} if they are counted as zero. Find out which one is true.`);
    }
    return {
      title: 'Blanks', look: true, notes,
      lead: `${plural(gaps.length, 'column has', 'columns have')} missing values. A blank can mean zero, not recorded or not applicable, so ask before filling it in.`,
      table: { head: ['Column', 'Blank cells', 'Share of rows'], rows: gaps.slice(0, 8).map(c => [c.name, show(c.missing), share(c.missing, rows.length)]), more: gaps.length - 8 }
    };
  }

  function averages({ columns, lines }) {
    const found = [];
    for (const col of columns.filter(c => c.type === 'number' && !c.label && c.values.length >= 5)) {
      const sorted = col.values.map(v => v[1]).sort((a, b) => a - b);
      const mean = sum(sorted) / sorted.length, median = quantile(sorted, 0.5);
      const spread = Math.sqrt(sum(sorted.map(v => (v - mean) ** 2)) / sorted.length);
      const q1 = quantile(sorted, 0.25), q3 = quantile(sorted, 0.75), reach = 3 * (q3 - q1);
      // The gap also has to be large beside the usual spread, or a median near zero would always be flagged
      const gap = Math.abs(mean - median);
      const apart = gap >= 0.2 * Math.abs(median) && gap > Math.min(0.1 * spread, 0.25 * (q3 - q1));
      const far = reach ? col.values.filter(([, v]) => v < q1 - reach || v > q3 + reach) : [];
      found.push({ col, mean, median, apart, far, positive: sorted[0] >= 0 });
    }
    if (!found.length) return { title: 'Average against median', none: true, lead: 'There is no column with at least five amounts to compare.', notes: [] };
    const off = found.filter(f => f.apart).sort((a, b) => Math.abs(b.mean - b.median) / (Math.abs(b.median) || 1) - Math.abs(a.mean - a.median) / (Math.abs(a.median) || 1));
    const notes = [];
    for (const f of off.slice(0, 3)) {
      if (!f.far.length) continue;
      const [i, v] = f.far.reduce((a, b) => Math.abs(b[1] - f.median) > Math.abs(a[1] - f.median) ? b : a);
      notes.push(`${f.col.name} has ${plural(f.far.length, 'value')} far from the rest. The furthest is ${show(v)}, in row ${show(lines[i])}.`);
    }
    return {
      title: 'Average against median', look: off.length > 0, notes,
      lead: off.length ? `In ${off.length === 1 ? off[0].col.name : plural(off.length, 'column')}, the average is at least 20% away from the median. The median is the middle value, so it is usually closer to a typical row.`
        : 'Every average is close to its median, so either one describes a typical row.',
      bars: off.filter(f => f.positive).slice(0, 3).map(f => ({ name: f.col.name, bars: [['Average', f.mean], ['Median', f.median]].map(([label, value]) => ({ label, value, text: show(value) })) })),
      table: off.length > 3 || off.some(f => !f.positive) ? { head: ['Column', 'Average', 'Median'], rows: off.slice(0, 8).map(f => [f.col.name, show(f.mean), show(f.median)]), more: off.length - 8 } : undefined
    };
  }

  function dates({ columns }, today) {
    const cols = columns.filter(c => c.type === 'date');
    if (!cols.length) return { title: 'Dates', none: true, lead: 'There is no date column that could be read.', notes: [] };
    const problems = [], ranges = [];
    let months;
    for (const col of cols) {
      const times = col.values.map(v => v[1]);
      let first = Infinity, last = -Infinity;
      for (const t of times) { if (t < first) first = t; if (t > last) last = t; }
      const from = monthOf(first), to = monthOf(last);
      ranges.push(col.monthly ? `${col.name} runs from ${month(from)} to ${month(to)}.` : `${col.name} runs from ${day(first)} to ${day(last)}.`);
      if (col.odd.length) problems.push(`${plural(col.odd.length, 'value', 'values')} in ${col.name} could not be read as a date, such as ${some(col.odd.slice(0, 3).map(o => `“${o[1]}”`), 3)}.`);
      if (col.order === 'both') problems.push(`${col.name} mixes day-first and month-first dates, so some may be read as the wrong month.`);
      if (col.order === 'unknown') problems.push(`${col.name} could be day-first or month-first, because no day is above 12. It was read as day-first.`);
      const later = times.filter(t => t > today).length;
      if (later) problems.push(`${plural(later, 'date', 'dates')} in ${col.name} ${later === 1 ? 'is' : 'are'} in the future.`);

      // Comparing months only makes sense for a steady record, not for birthdays
      const span = to - from + 1;
      if (span < 3 || span > 600 || (!col.monthly && times.length < span * 3)) continue;
      const count = new Array(span).fill(0);
      for (const t of times) count[monthOf(t) - from]++;
      const empty = count.flatMap((n, k) => n ? [] : [from + k]);
      if (empty.length > span * 0.3) continue;
      if (empty.length) problems.push(`${col.name} has no rows at all for ${some(empty.map(m => month(m)), 4)}.`);
      const partial = new Set();
      const days = [...new Set(times.map(t => Math.floor(t / DAY)))].sort((a, b) => a - b);
      const gaps = days.slice(1).map((d, k) => d - days[k]).sort((a, b) => a - b);
      const usual = quantile(gaps, 0.5);
      if (!col.monthly && usual < 15) {
        const slack = Math.max(3, usual * 3);
        if ((monthEnd(to) - last) / DAY >= slack) {
          partial.add(to);
          problems.push(`${month(to)} stops on day ${new Date(last).getUTCDate()} of ${new Date(monthEnd(to)).getUTCDate()}. Comparing it with a full month will make it look like a fall.`);
        }
        if (new Date(first).getUTCDate() - 1 >= slack) {
          partial.add(from);
          problems.push(`${month(from)} starts on day ${new Date(first).getUTCDate()}, so it is not a full month either.`.replace(partial.has(to) ? '' : ' either', ''));
        }
      }
      if (!months && (partial.size || empty.length)) {
        const kept = count.map((n, k) => ({ label: month(from + k, 'short'), value: n, partial: partial.has(from + k) })).slice(-18);
        months = { name: col.name, list: kept, cut: span > 18 };
      }
    }
    return {
      title: 'Dates', look: problems.length > 0, months, notes: problems.length ? [...problems, ...ranges.slice(0, 3)] : ranges.slice(0, 3),
      lead: problems.length ? 'Something in the dates could make a comparison unfair.' : 'No unreadable dates, missing months or half-finished months were found.'
    };
  }

  function mixed({ columns, lines }) {
    const notes = [], rows = [];
    for (const col of columns) {
      if (col.type === 'number' && col.odd.length) notes.push(`${col.name} is mostly numbers, but ${plural(col.odd.length, 'cell holds', 'cells hold')} something else, such as ${some([...new Set(col.odd.map(o => `“${o[1]}”`))].slice(0, 3), 3)} in row ${show(lines[col.odd[0][0]])}. These are left out of a sum.`);
      if (col.type !== 'text' || isId(col.name)) continue;
      const groups = new Map();
      for (const [, v] of col.filled) {
        const key = v.toLowerCase().replace(/[\s_-]+/g, ' ');
        if (!groups.has(key)) groups.set(key, new Map());
        const g = groups.get(key);
        g.set(v, (g.get(v) ?? 0) + 1);
      }
      for (const g of groups.values()) if (g.size > 1) rows.push([col.name, [...g].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([v, n]) => `${v} (${n.toLocaleString('en')})`).join(', ')]);
    }
    const look = notes.length + rows.length > 0;
    return {
      title: 'Mixed values', look, notes,
      lead: rows.length ? `${plural(rows.length, 'name is', 'names are')} written in more than one way. A chart will usually count each spelling separately.`
        : look ? 'Some number columns also hold text.' : 'No text was found among numbers, and no name differs only by capitals or spacing.',
      table: rows.length ? { head: ['Column', 'Written as'], rows: rows.slice(0, 8), more: rows.length - 8 } : undefined
    };
  }

  function check(text, today = Date.now()) {
    text = text.replace(/^\ufeff/, '');
    if (!text.trim()) throw new Error('This file is empty.');
    const { rows: raw, unclosed } = split(text, findMark(text));
    const [width] = commonWidth(raw);
    // Reports often have a title above the column names
    let head = 0;
    const filledCells = row => row.filter(c => c.trim()).length;
    while (head < raw.length - 1 && head < 15 && (!filledCells(raw[head]) || (width > 2 && filledCells(raw[head]) === 1))) head++;
    const header = raw[head].map(c => c.trim());
    while (header.length > width && !header.at(-1)) header.pop();
    const wide = header.length;
    const rows = [], lines = [], uneven = [];
    let emptyRows = 0;
    raw.slice(head + 1).forEach((row, k) => {
      const line = head + k + 2;
      row = row.map(c => c.trim());
      if (row.every(c => !c)) { emptyRows++; return; }
      if (row.length < wide || row.slice(wide).some(Boolean)) uneven.push(line);
      rows.push(Array.from({ length: wide }, (_, i) => row[i] ?? '')); lines.push(line);
    });
    if (!rows.length) throw new Error('Only column names were found, with no rows under them.');
    const named = header.map((name, i) => name || `Column ${i + 1}`);
    const columns = named.map((name, i) => readColumn(name, rows.map(r => r[i])));
    const file = {
      columns, rows, lines, uneven, emptyRows, unclosed, skipped: head,
      unnamed: header.flatMap((n, i) => n ? [] : [i + 1]),
      repeatedNames: [...new Set(header.filter((n, i) => n && header.findIndex(o => o.toLowerCase() === n.toLowerCase()) < i))]
    };
    return {
      rows: rows.length, columns: columns.length,
      checks: [rowsAndColumns(file), duplicates(file), blanks(file), averages(file), dates(file, today), mixed(file)]
    };
  }

  // Made-up orders with the usual problems planted in them
  function sample() {
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pick = list => list[Math.floor(random() * list.length)];
    const price = { Backpack: 2400, 'Water bottle': 850, 'Desk lamp': 1900, Notebook: 300 };
    const rows = [];
    const start = Date.UTC(2026, 6, 1), days = 165; // 1 July to 12 December
    for (let i = 0; i < 420; i++) {
      const date = new Date(start + Math.floor(i / 420 * days) * DAY).toISOString().slice(0, 10);
      const product = pick(Object.keys(price)), quantity = 1 + Math.floor(random() ** 2 * 5);
      const written = product === 'Backpack' && random() < 0.2 ? 'backpack' : product === 'Desk lamp' && random() < 0.15 ? 'Desk Lamp' : product;
      const amount = i === 251 ? 960000 : i === 96 || i === 310 ? 'pending' : price[product] * quantity;
      rows.push([1001 + i, date, written, i === 251 ? 400 : quantity, amount, random() < 0.18 ? '' : pick([150, 200, 250, 300]), pick(['Card', 'Cash', 'Mobile money'])]);
      if (i % 35 === 20) rows.push(rows.at(-1));
    }
    return [['Order ID', 'Order date', 'Product', 'Quantity', 'Amount', 'Delivery fee', 'Payment'], ...rows].map(r => r.join(',')).join('\n');
  }

  globalThis.DataChecker = { check, sample };
})();
