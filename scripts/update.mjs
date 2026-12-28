// Builds site/data/latest.json (forecast, conditions, warnings, avalanche bulletin). Needs Node 20+. No npm packages.
import fs from 'node:fs';
import {parseReport, parseBulletin, parseWarnings, parseStations, buildForecast, conditions, lechDate} from './lib.mjs';

const UA = {headers: {'User-Agent': 'lech-zuers-ski-forecast (personal, non-commercial; github.com/' + (process.env.GITHUB_REPOSITORY || 'local') + ')'}};
const get = async (u, kind = 'json') => {
  for (let i = 0; ; i++) try {
    const r = await fetch(u, {...UA, signal: AbortSignal.timeout(60000)});
    if (!r.ok) throw Error(r.status + ' ' + u);
    return await r[kind]();
  } catch (e) { if (i === 2) throw e; await new Promise(s => setTimeout(s, 5000 * (i + 1))); }
};
const soft = async (name, f) => { try { return await f(); } catch (e) { console.warn('::warning::' + name + ' unavailable: ' + e.message); return null; } };

const q = 'latitude=47.2085&longitude=10.1419&timezone=Europe%2FVienna&forecast_days=7&wind_speed_unit=ms';
const A = 'https://api.open-meteo.com/v1/forecast?' + q, I = '&models=icon_seamless', G = '&models=gfs_seamless', H3 = '&temporal_resolution=hourly_3';
const main = await get(A + I + H3 + '&elevation=1450&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,wind_speed_800hPa,wind_speed_700hPa,wind_direction_800hPa,wind_direction_700hPa,freezing_level_height,cloud_cover,precipitation');
const top = await get(A + I + H3 + '&elevation=2450&hourly=temperature_2m,relative_humidity_2m');
const hourly = await get(A + I + '&elevation=1450&past_days=1&hourly=precipitation');
const uv = await get(A + G + '&elevation=1450&hourly=uv_index,uv_index_clear_sky');
const vis = await get(A + G + H3 + '&elevation=2450&hourly=visibility');
const ens = await get('https://ensemble-api.open-meteo.com/v1/ensemble?' + q + '&elevation=1450&daily=precipitation_sum&models=ncep_gefs025,ecmwf_ifs025_ensemble');

const warnings = await soft('Weather warnings', async () => parseWarnings(await get('https://warnungen.zamg.at/wsapp/api/getWarningsForCoords?lon=10.1419&lat=47.2085&lang=en')));
const stations = await soft('Stations', async () => parseStations(await get('https://dataset.api.hub.geosphere.at/v1/station/current/tawes-v1-10min?parameters=TL,SCHNEE,FF,FFX,DD,RF&station_ids=11308,11110,11124')));
const report = await soft('Snow report', async () => parseReport(await get('https://sdds4.intermaps.com/lechzuers_new/general_report.aspx?lang=en', 'text')));
// The bulletin for a date appears the evening before, so look at tomorrow's as well.
const now = new Date(), bulletin = d => 'https://static.at-08.lawinen-warnung.eu/bulletins/' + d + '/' + d + '_AT-08_de_CAAMLv6.json';
const av = await soft('Avalanche bulletin', async () => {
  for (const d of [lechDate(now), lechDate(new Date(+now + 864e5))]) { const r = await fetch(bulletin(d), {...UA, signal: AbortSignal.timeout(60000)}); if (!r.ok) continue; const b = parseBulletin(await r.json(), now); if (b) return b; }
  throw Error('none valid now');
});

const D = buildForecast({main, top, hourly, uv, vis, ens, warnings});
D.cond = conditions({report, stations, av, warnings});
fs.mkdirSync('site/data', {recursive: true});
fs.copyFileSync('index.html', 'site/index.html');
fs.writeFileSync('site/data/latest.json', JSON.stringify(D));

// One line a day: issued forecast, plus snow depth reported that day (cm). Raw material for later verification.
let log = {}; try { log = JSON.parse(fs.readFileSync('log/daily.json')); } catch {}
const today = lechDate(now);
if (!log[today]) log[today] = {icon_mm: D.nl.map(x => Math.round(x * 254) / 10), top_cm: D.ns.map(x => Math.round(x * 2.54)), warth_cm: stations?.find(s => s.n === 'Warth')?.h ?? null, resort_top_cm: report?.top ?? null, resort_24h_cm: report?.s24 ?? null};
fs.mkdirSync('log', {recursive: true}); fs.writeFileSync('log/daily.json', JSON.stringify(log).replace(/\},"/g, '},\n"'));
console.log('Built', D.pulled, '| report', JSON.stringify(report), '| stations', stations?.length || 0, '| danger', JSON.stringify(av), '| warnings', warnings?.length ?? 'none read');
