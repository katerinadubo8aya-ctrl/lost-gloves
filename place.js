/* Place names in the reader's language.
   A glove's place ("street, district, city") is saved once, in the language its finder was using, and
   OpenStreetMap often has no English name for a small district or street. So a saved name can come out
   half Russian, half English. Here each name is shown in the page's language:
   - at once: the saved name, with any Cyrillic spelled in Latin letters for English readers;
   - then, where the saved name is in the other language: the place asked again from OpenStreetMap in the
     page's language (one request at a time, kept in this browser so it is asked only once). */
(() => {
  const CYR = {а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',
    у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'};
  const spell = s => s.replace(/ий\b/g, 'iy').replace(/ый\b/g, 'yy').replace(/Ий\b/g, 'Iy')
    .replace(/[а-яё]/gi, ch => { const l = ch.toLowerCase(), r = CYR[l] ?? ch; return ch === l ? r : r.charAt(0).toUpperCase() + r.slice(1); });
  // the common street words, so "улица Азата Аббасова" reads "Azata Abbasova Street", not "ulitsa…"
  const KINDS = [['улица','Street'],['проспект','Avenue'],['переулок','Lane'],['бульвар','Boulevard'],['шоссе','Highway'],['площадь','Square'],
    ['набережная','Embankment'],['проезд','Passage'],['тупик','Close'],['микрорайон','Microdistrict'],['район','District'],['посёлок','Settlement'],['поселок','Settlement']];
  function toLatin(part){
    if (!/[а-яё]/i.test(part)) return part;
    for (const [ru, en] of KINDS) {
      const re = new RegExp(`(^|\\s)${ru}(\\s|$)`, 'i');
      if (re.test(part)) return `${spell(part.replace(re, ' ').trim())} ${en}`;
    }
    return spell(part);
  }
  const latin = label => label.split(',').map(p => toLatin(p.trim())).join(', ');
  const wrongScript = (label, L) => L === 'en' ? /[а-яё]/i.test(label) : /[a-z]{3}/i.test(label);

  const key = (lat, lng, L) => `lgPlace:${L}:${(+lat).toFixed(4)},${(+lng).toFixed(4)}`;
  const cached = (lat, lng, L) => { try { return localStorage.getItem(key(lat, lng, L)); } catch(e) { return null; } };
  function show(label, lat, lng, L){
    const c = isFinite(lat) && isFinite(lng) ? cached(lat, lng, L) : null;
    const s = c || label || '';
    return L === 'en' ? latin(s) : s;
  }
  // street + neighbourhood + city, never a house number
  async function ask(lat, lng, L){
    const ctl = new AbortController(); setTimeout(() => ctl.abort(), 5000);
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&lat=${lat}&lon=${lng}`, {signal:ctl.signal, headers:{'Accept-Language':L}});
    const a = (await r.json()).address || {};
    const parts = [a.road || a.pedestrian || a.footway || a.park, a.suburb || a.city_district || a.neighbourhood, a.city || a.town || a.village || a.county, a.country];
    return [...new Set(parts.filter(Boolean))].slice(0, 3).join(', ').slice(0, 120) || null;
  }
  let chain = Promise.resolve();   // OpenStreetMap asks for no more than one request a second
  const pending = new Map();
  function fetchIn(label, lat, lng, L){
    if (!label || !isFinite(lat) || !isFinite(lng) || cached(lat, lng, L) || !wrongScript(label, L)) return Promise.resolve(null);
    const k = key(lat, lng, L);
    if (pending.has(k)) return pending.get(k);
    const p = chain = chain.then(async () => {
      try { const s = await ask(lat, lng, L); if (s) { try { localStorage.setItem(k, s); } catch(e) {} } return s ? show(s, NaN, NaN, L) : null; }
      catch(e) { return null; }
      finally { await new Promise(r => setTimeout(r, 1100)); }
    });
    pending.set(k, p); return p;
  }
  window.lgPlace = {show, fetchIn, ask};
})();
