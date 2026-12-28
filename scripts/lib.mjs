// Pure functions: snow method, page and feed readers, and assembly of latest.json. No network here.
const TZ = 'Europe/Vienna', r = (x, n = 1) => Math.round(x * 10 ** n) / 10 ** n;
export const lechDate = d => new Intl.DateTimeFormat('en-CA', {timeZone: TZ}).format(d);
const F = c => c * 1.8 + 32, MPH = v => v * 2.236936, FT = m => m * 3.28084, IN = mm => mm / 25.4, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const unesc = s => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&uuml;/g, 'ü').replace(/&deg;/g, '°').replace(/&ndash;/g, '–').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
export const toText = h => unesc(h.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');

// Stull (2011) wet-bulb, C. Above 99% RH it equals the air temperature.
export const wet = (T, R) => R >= 99 ? T : Math.min(T, T * Math.atan(.151977 * Math.sqrt(R + 8.313659)) + Math.atan(T + R) - Math.atan(R - 1.676331) + .00391838 * R ** 1.5 * Math.atan(.023101 * R) - 4.686035);
// Kuchera ratio, with the temperature at that height standing in for the column maximum.
const slr = T => T > -1.99 ? 12 + 2 * (-1.99 - T) : 12 + (-1.99 - T);
const frac = tw => clamp(1.5 - tw, 0, 1);                       // all snow at 0.5 C, all rain at 1.5 C
const at = (v, h) => { const x = clamp(h / 3, 0, v.length - 1), j = Math.min(v.length - 2, Math.floor(x)); return v[j] + (x - j) * (v[j + 1] - v[j]); };

// p: hourly liquid (mm, preceding hour) starting 24 h before day 0. T, R: 3-hourly from day 0. Hours a..b-1 of p.
export function snow(p, a, b, T, R) {
  let L = 0, N = 0, m = 0;
  for (let k = a; k < b; k++) { const h = k - 24.5, t = at(T, h); L += p[k]; N += p[k] * frac(wet(t, at(R, h))) * slr(t) / 10; m += slr(at(T, k - 24)); }
  return {l: L, n: N, r: L >= .5 ? N * 10 / L : m / (b - a)};
}

export function parseReport(html) {
  const t = toText(html), g = x => t.match(x)?.[1]?.trim() ?? null, num = x => { const v = g(x); return v === null ? null : +v; };
  const cap = s => s && s[0].toUpperCase() + s.slice(1);
  const road = x => { const v = g(x); return v === null ? null : /winter equipment/i.test(v) ? 'Winter equipment ' + (/recommend/i.test(v) ? 'advised' : 'required') : /closed/i.test(v) ? 'Closed' : /chain/i.test(v) ? 'Snow chains required' : cap(v); };
  const st = '\\s*(.{3,60}?)\\s*(?=Arlbergpass|Stuben|St\\. Christoph|Alpe Rauz|Zürs –|Zürs -|Lech –|Lech -|CURRENT|Current)';
  const o = {lifts: num(/Lifts Ski Arlberg:\s*(\d+)\s*of/i), of: num(/Lifts Ski Arlberg:\s*\d+\s*of\s*(\d+)/i), valley: num(/Valley:\s*depth of snow:\s*(?:bis|to|up to)?\s*(\d+)\s*cm/i), top: num(/Snow Height in Ski resort:\s*(?:bis|to|up to)?\s*(\d+)\s*cm/i),
    s24: num(/new snow \(24h\):\s*(?:bis|to|up to)?\s*(\d+)\s*cm/i), cond: cap(g(/snow condition:\s*(.*?)\s*Road conditions/i)),
    flexen: road(RegExp('Flexenpass\\)' + st)), zurs: road(RegExp('Zürs\\s*[–-]\\s*Lech \\(L ?198\\)' + st)), warth: road(RegExp('Lech\\s*[–-]\\s*Warth \\(L ?198\\)' + st))};
  if (o.lifts === null && o.top === null) throw Error('snow report layout not recognised');
  return o;
}

const LEVEL = {low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5}, REGIONS = ['AT-08-03-01', 'AT-08-03-02'];   // Lechtaler Alpen, Lechquellengebirge
export function parseBulletin(j, now = new Date()) {
  const B = j.bulletins.filter(b => b.regions.some(x => REGIONS.includes(x.regionID)) && new Date(b.validTime.startTime) <= now && now < new Date(b.validTime.endTime));
  const R = B.flatMap(b => b.dangerRatings).filter(x => LEVEL[x.mainValue]);
  if (!R.length) return null;
  const top = R.reduce((a, x) => LEVEL[x.mainValue] > LEVEL[a.mainValue] ? x : a), z = +(top.elevation?.lowerBound ?? NaN);
  return {hi: LEVEL[top.mainValue], lo: Math.min(...R.map(x => LEVEL[x.mainValue])), z: z ? FT(z) : null, until: B[0].validTime.endTime};
}

const KIND = ['', 'Wind', 'Rain', 'Snow', 'Black ice', 'Thunderstorm', 'Heat', 'Cold'], COLOR = ['', 'Yellow', 'Orange', 'Red'];
export const parseWarnings = j => (j.properties?.warnings ?? []).map(w => {
  const p = w.properties ?? w, x = p.rawinfo ?? {}, iso = s => new Date(+s * 1000).toISOString();
  return {event: `${COLOR[x.wlevel ?? p.warnstufeid] ?? ''} ${KIND[x.wtype ?? p.warntypid] ?? 'Weather'} warning`.trim(), onset: iso(x.start), ends: iso(x.end), text: String(p.text || p.meteotext || '').replace(/\s+/g, ' ').trim()};
});

const NAMES = [['11124', 'Valluga', 2805], ['11110', 'Galzig', 2079], ['11308', 'Warth', 1478]];
export const parseStations = j => NAMES.map(([id, n, e]) => {
  const p = j.features.find(f => String(f.properties.station) === id)?.properties.parameters, v = k => p?.[k]?.data?.[0] ?? null;
  return v('TL') === null || v('FF') === null ? null : {n, e: FT(e), t: F(v('TL')), w: MPH(v('FF')), g: MPH(v('FFX') ?? v('FF')), h: v('SCHNEE')};
}).filter(Boolean);

export function buildForecast({main, top, hourly, uv, vis, ens, warnings}) {
  const H = main.hourly, days = [...new Set(H.time.map(t => t.slice(0, 10)))], p = hourly.hourly.precipitation, tt = top.hourly.temperature_2m, th = top.hourly.relative_humidity_2m, t = H.temperature_2m, rh = H.relative_humidity_2m;
  const V = vis.hourly.visibility, need = {t, rh, tt, th, p, V, ...Object.fromEntries(['wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m', 'wind_speed_800hPa', 'wind_speed_700hPa', 'wind_direction_800hPa', 'wind_direction_700hPa', 'freezing_level_height', 'cloud_cover', 'precipitation'].map(k => [k, H[k]]))};
  const bad = Object.keys(need).filter(k => need[k]?.length !== (k === 'p' ? 192 : 56) || need[k].some(x => x == null));
  if (days.length !== 7 || bad.length) throw Error('Incomplete forecast: ' + bad.join(', '));
  if (hourly.hourly.time[24] !== days[0] + 'T00:00') throw Error('Hourly precipitation does not start the day before');
  // Ridge wind near 2,450 m: vector mean of 800 and 700 hPa.
  const rad = Math.PI / 180, uvw = H.time.map((_, i) => ['800hPa', '700hPa'].reduce(([a, b], k) => { const s = H['wind_speed_' + k][i], d = H['wind_direction_' + k][i] * rad; return [a + s * Math.sin(d) / 2, b + s * Math.cos(d) / 2]; }, [0, 0]));
  const day = (T, R) => days.map((_, d) => snow(p, (d + 1) * 24, (d + 2) * 24, T, R)), night = (T, R) => days.map((_, d) => snow(p, d * 24 + 17, d * 24 + 34, T, R));
  const dt = day(tt, th), db = day(t, rh), ot = night(tt, th), ob = night(t, rh), sn = a => a.map(x => r(x.n / 2.54, 3)), lq = a => a.map(x => r(IN(x.l), 4));
  const cut = k => days.map((_, d) => uv.hourly[k].slice(d * 24 + 8, d * 24 + 18));
  const members = s => Object.keys(ens.daily).filter(k => k.endsWith(s)).map(k => ens.daily[k]).filter(m => m.length === 7 && m.every(x => x != null)).map(m => m.map(x => r(IN(Math.max(0, x)), 4)));
  const D = {pulled: new Date().toISOString(), days, t: t.map(x => r(F(x))), rh, w: H.wind_speed_10m.map(x => r(MPH(x))), g: H.wind_gusts_10m.map(x => r(MPH(x))), wd: H.wind_direction_10m, rw: uvw.map(([a, b]) => r(MPH(Math.hypot(a, b)))), rd: uvw.map(([a, b]) => Math.round((Math.atan2(a, b) / rad + 360) % 360)),
    fz: H.freezing_level_height.map(x => Math.round(FT(x))), cc: H.cloud_cover, vis: V.map(x => Math.round(FT(x))), p: H.precipitation.map(x => r(IN(x), 4)), tt: tt.map(x => r(F(x))), th, uv: cut('uv_index'), uvc: cut('uv_index_clear_sky'),
    nl: lq(dt), ns: sn(dt), nb: sn(db), sr: dt.map(x => r(x.r, 2)), on: {l: lq(ot), n: sn(ot), b: sn(ob), r: ot.map(x => r(x.r, 2))}, gefs: members('ncep_gefs025'), ec: members('ecmwf_ifs025_ensemble'), alerts: warnings ?? []};
  if (!D.gefs.length || !D.ec.length || D.uv.some(a => a.length !== 10 || a.some(x => x == null))) throw Error('Incomplete ensemble or UV');
  return D;
}

export function conditions({report: c, stations, av, warnings}) {
  const has = x => x[x.length - 1] != null, no = v => v ?? 'No data';
  return {asof: new Date().toISOString(), s24: (c?.s24 ?? 0) / 2.54, stations: (stations ?? []).map(({h, ...s}) => s), av,
    facts: [['Lifts open, all of Ski Arlberg', c?.lifts == null ? 'No data' : `${c.lifts} of ${c.of}`], ['Snow condition', no(c?.cond)], ['Flexen Pass to Zürs', no(c?.flexen)], ['Zürs to Lech', no(c?.zurs)], ['Lech to Warth (L198)', no(c?.warth)],
      ['Weather warnings for Lech', !warnings ? 'No data' : warnings.length ? String(warnings.length) : 'None']],
    depth: [['Snow in the past 24 hours', 'up to', c?.s24], ['Snow depth on the mountain', 'up to', c?.top], ['Snow depth in the valley', 'up to', c?.valley]].filter(has).map(([a, b, x]) => [a, b, x / 2.54])};
}
