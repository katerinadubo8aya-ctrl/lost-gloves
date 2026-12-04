/* Place search shared by the map and the archive.
   While typing: Photon (photon.komoot.io), an OpenStreetMap search made for search-as-you-type.
   On Enter, if Photon fails: Nominatim, whose rules allow only one search per submit. */
window.attachPlaceSearch = function({form, input, list, lang, near, t, onPick}){
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let found = [], forQuery = '', ctl = null, timer = null;

  async function photon(q, signal){
    const u = new URL('https://photon.komoot.io/api/');
    u.searchParams.set('q', q); u.searchParams.set('limit', '6');
    if (lang() === 'en') u.searchParams.set('lang', 'en');   // otherwise local names, which is Russian in Russia
    const c = near && near(); if (c) { u.searchParams.set('lat', c.lat.toFixed(3)); u.searchParams.set('lon', c.lng.toFixed(3)); }
    const r = await fetch(u, {signal}); if (!r.ok) throw new Error(r.status);
    return (await r.json()).features.map(f => {
      const p = f.properties, [lng, lat] = f.geometry.coordinates;
      const name = p.name || [p.street, p.housenumber].filter(Boolean).join(' ') || p.city || '';
      const detail = [...new Set([p.name && p.street, p.district, p.city, p.state, p.country])].filter(x => x && x !== name).slice(0, 3).join(', ');
      const e = p.extent;   // [west, north, east, south] for streets and areas
      return {name, detail, lat, lng, bbox:e ? [[e[0], e[3]], [e[2], e[1]]] : null};
    });
  }
  async function nominatim(q, signal){
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=${encodeURIComponent(q)}`, {signal, headers:{'Accept-Language':lang()}});
    if (!r.ok) throw new Error(r.status);
    return (await r.json()).map(x => {
      const parts = x.display_name.split(', '), b = x.boundingbox.map(Number);   // [south, north, west, east]
      return {name:parts[0], detail:parts.slice(1, 4).join(', '), lat:+x.lat, lng:+x.lon, bbox:[[b[2], b[0]], [b[3], b[1]]]};
    });
  }
  const note = k => { list.innerHTML = `<li class="note">${esc(t(k))}</li>`; };
  const clear = () => { list.innerHTML = ''; };
  function show(q, items){
    const seen = new Set();
    found = items.filter(x => x.name && !seen.has(x.name + x.detail) && seen.add(x.name + x.detail));
    forQuery = q;
    if (!found.length) return note('nothing');
    list.innerHTML = found.map((x, i) => `<li><button type="button" data-i="${i}"><b>${esc(x.name)}</b>${x.detail ? `<span>${esc(x.detail)}</span>` : ''}</button></li>`).join('');
    list.querySelectorAll('button').forEach(b => b.onclick = () => pick(found[+b.dataset.i]));
  }
  function pick(x){ clear(); input.blur(); onPick(x); }
  async function run(q, submitted){
    ctl?.abort(); ctl = new AbortController(); const signal = ctl.signal;
    if (submitted) note('searching');
    try { show(q, await photon(q, signal)); }
    catch(e) {
      if (signal.aborted) return;
      if (!submitted) return clear();   // typing: stay quiet, Enter will try the other service
      try { show(q, await nominatim(q, signal)); } catch(e2) { if (!signal.aborted) note('searchNA'); }
    }
  }
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) { ctl?.abort(); return clear(); }
    timer = setTimeout(() => run(q, false), 280);
  });
  form.addEventListener('submit', e => {
    e.preventDefault(); clearTimeout(timer);
    const q = input.value.trim(); if (!q) return;
    if (q === forQuery && found.length && list.querySelector('button')) return pick(found[0]);   // Enter takes the top suggestion
    run(q, true);
  });
  // arrows move through suggestions, Escape closes them
  form.addEventListener('keydown', e => {
    const btns = [...list.querySelectorAll('button')], i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' && btns.length) { e.preventDefault(); btns[Math.min(i + 1, btns.length - 1)].focus(); }
    else if (e.key === 'ArrowUp' && btns.length) { e.preventDefault(); i <= 0 ? input.focus() : btns[i - 1].focus(); }
    else if (e.key === 'Escape' && list.innerHTML) { e.stopPropagation(); clear(); input.focus(); }
  });
  document.addEventListener('pointerdown', e => { if (!form.contains(e.target)) clear(); });
  return {clear};
};
