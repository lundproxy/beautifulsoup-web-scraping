(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const { script } = window.LAB_DATA;
  const choice = id => $(id).querySelector('[aria-pressed=true]').value;
  const mark = (el, yes) => el.setAttribute('aria-pressed', String(yes));
  const tag = (name, value, className = '') => {
    const el = document.createElement(name);
    el.textContent = value;
    el.className = className;
    return el;
  };
  function bind(id, callback) {
    const buttons = [...$(id).querySelectorAll('button')];
    for (const button of buttons) button.onclick = () => {
      for (const item of buttons) mark(item, button === item);
      callback();
    };
  }
  function save(name, value, type) {
    const url = URL.createObjectURL(new Blob([value], { type }));
    const anchor = document.createElement('a');
    anchor.download = name;
    anchor.href = url;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  let current, full;
  function showSource() {
    const [start, end] = excerpts[choice('code-switch')];
    $('source').textContent = full.slice(full.indexOf(start), full.indexOf(end, full.indexOf(start))).trimEnd();
  }
  function update(result, source) {
    $('fallback').hidden = true;
    $('copy').textContent = 'Copy script';
    current = result;
    full = source;
    for (const id of ['copy', 'download', 'export']) $(id).disabled = !result;
    if (result) showSource();
    else $('source').textContent = 'Enter a valid card selector to build the script.';
  }
  const excerpts = {
    first: ['def extract(', 'def main('],
    second: ['def read_card(', 'def extract('],
  };
  $('command').textContent = 'python -m pip install beautifulsoup4==4.15.0 soupsieve==4.1.6\npython extract.py --format csv';
  const template = document.createElement('template');
  template.innerHTML = window.LAB_DATA.html; // Static local fixture; no user HTML.
  const cards = [...template.content.querySelectorAll('article')];
  const presets = [...document.querySelectorAll('.presets button')];
  const input = $('selector');
  const formats = /^(?:(?:main|aside|section|\.schedule|\.spotlight) +)?(?:article)?(?:\.[a-z][a-z0-9-]*|\[data-(?:id|state)(?:=(?:'[a-zA-Z0-9-]+'|"[a-zA-Z0-9-]+"|[a-zA-Z][a-zA-Z0-9-]*))?\])*$/;
  function render() {
    const selector = input.value.trim(), mode = choice('mode');
    $('visual').replaceChildren();
    $('detail-title').textContent = 'Source card';
    $('markup').textContent = 'Choose a selector that matches a card.';
    for (const button of presets) mark(button, button.value === selector);
    try {
      if (!selector || !formats.test(selector) || /^(main|aside|section)$/.test(selector)) throw Error();
      const matches = [...template.content.querySelectorAll(selector)];
      if (matches.some(el => !cards.includes(el))) throw Error();
      display(selector, mode, matches);
    } catch {
      update(null, '');
      $('error').hidden = false;
      input.setAttribute('aria-invalid', 'true');
      $('error').textContent = 'Use a card selector such as .free, .schedule article or article[data-id="W10"].';
      $('summary').textContent = 'Invalid selector';
      $('reason').textContent = 'Choose a preset to return to the sample. Advanced selectors are available in Python.';
    }
  }
  function display(selector, mode, matches) {
    $('error').hidden = true;
    input.setAttribute('aria-invalid', 'false');
    const rows = [], skipped = [], seen = new Set();
    function select(n) {
      const match = matches[n];
      [...$('visual').children].forEach((el, i) => mark(el, i === n));
      $('detail-title').textContent = 'Match ' + (n + 1) + ' · ' +
        (match.closest('aside') ? 'Spotlight' : 'Schedule');
      $('markup').textContent = match.outerHTML.replace(/\n    /g, '\n');
    }
    matches.forEach((card, n) => {
      const id = card.dataset.id;
      const link = card.querySelector('h3 a[href]');
      const starts = card.querySelector('time')?.dateTime;
      const state = card.dataset.state;
      const value = card.querySelector('data')?.value;
      const cents = value == null ? null : Number(value);
      const title = card.querySelector('h3').textContent.trim();
      let reason;
      if (!id || !link || !starts) reason = 'Missing id, link or time';
      else if (mode === 'unique' && seen.has(id)) reason = 'Repeated id';
      if (reason) skipped.push({ match: n + 1, reason });
      else {
        seen.add(id);
        rows.push({ id, title, starts, state, price_cents: cents,
          url: new URL(link.getAttribute('href'), 'https://studio.example/workshops/').href });
      }
      const label = reason ? (id ? 'Repeated' : 'Skipped') : cents === null ? 'Unknown' :
        cents === 0 ? 'Free' : '$' + (cents / 100).toFixed(2);
      const item = tag('button', '', 'row');
      item.append(tag('small', id || '—'), tag('strong', title),
        tag('span', label, 'tag ' + (reason ? 'skip' : cents === null ? 'unknown' : 'price')));
      item.onclick = () => select(n);
      $('visual').append(item);
    });
    if (matches.length) select(0);
    else $('visual').append(tag('span', 'No matching cards', 'empty'));
    const result = { selector, mode, matches: matches.length, rows, skipped };
    const source = script.replace(/^DEFAULT_SELECTOR = .*$/m, () => 'DEFAULT_SELECTOR = ' + JSON.stringify(selector))
      .replace(/^DEFAULT_MODE = .*$/m, () => 'DEFAULT_MODE = ' + JSON.stringify(mode));
    update(result, source);
    $('summary').textContent = matches.length + ' matched · ' + rows.length + ' saved · ' + skipped.length + ' skipped';
    $('reason').textContent = !matches.length ? 'Try the Sessions preset to select all five workshop cards.' :
      skipped.some(s => s.reason.startsWith('Missing')) ? 'The holiday notice is an article but has no session ID, link or time. Inspect the skipped card to see why it cannot form a row.' :
      rows.length > seen.size ? 'Keeping all cards repeats W10 in the spotlight and schedule. W12 shares its title but starts at a different time.' :
      skipped.length ? 'W10 appears twice. The first valid card wins. W12 has the same title but a different ID, so both sessions survive.' :
      'Inspect a card to see its source. A zero price means free; a missing price stays null in JSON.';
  }
  bind('mode', render);
  for (const button of presets) button.onclick = () => {
    input.value = button.value;
    render();
  };
  $('run').onclick = render;
  input.oninput = render;
  input.onkeydown = event => { if (event.key === 'Enter') render(); };

  bind('code-switch', showSource);
  $('copy').onclick = async () => {
    const source = full;
    try {
      await navigator.clipboard.writeText(source);
      if (source === full) $('copy').textContent = 'Copied';
    } catch {
      if (source !== full) return;
      $('fallback').hidden = false;
      $('selected').value = source;
      $('selected').select();
    }
  };
  $('download').onclick = () => save('extract.py', full, 'text/plain;charset=utf-8');
  $('export').onclick = () => save('workshops.json', JSON.stringify(current, null, 2) + '\n', 'application/json');
  function gateway() {
    const domain = $('product').value === 'premium' ? 'residential' : 'proxy';
    $('host').textContent = $('region').value + '.' + domain + '.lundproxy.com';
  }
  $('product').onchange = $('region').onchange = gateway;
  gateway();
  if (location.hash === '#gateway') $('gateway').open = true;
  render();
})();
