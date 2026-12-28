import test from 'node:test';
import assert from 'node:assert/strict';
import {wet, snow, parseReport, parseBulletin, parseWarnings, parseStations, buildForecast, conditions} from '../scripts/lib.mjs';

const page = `<style>.x{}</style><h2>Live-Info</h2><p>Lifts Ski Arlberg: <br>82 of 85 in Betrieb</p><div>Open ski slopes: 244 km</div><p>Valley: depth of snow: bis 60 cm<br>Snow Height in Ski resort: bis 160 cm<br>new snow (24h): bis 10 cm<br>Last snowfall: 28.12.2026<br>snow condition: new powder</p>
<h2>Road conditions</h2><div>Arlbergpass: St. Anton - St. Christoph (L197 Arlbergpass)<br>winter equipment is recommended<br>Stuben – Alpe Rauz (L197 Arlbergpass)<br>open<br>Alpe Rauz – Z&uuml;rs (L198 Flexenpass)<br>closed<br>Zürs – Lech (L198)<br>winter equipment is recommended<br>Lech – Warth (L 198)<br>closed</div><h2>CURRENT AVALANCHE RISK</h2>`;
test('snow report', () => {
  assert.deepEqual(parseReport(page), {lifts: 82, of: 85, valley: 60, top: 160, s24: 10, cond: 'New powder', flexen: 'Closed', zurs: 'Winter equipment advised', warth: 'Closed'});
  assert.throws(() => parseReport('<p>Redesigned</p>'));
});
const bul = (region, ratings) => ({validTime: {startTime: '2026-12-27T16:00:00Z', endTime: '2026-12-28T16:00:00Z'}, regions: [{regionID: region}], dangerRatings: ratings});
test('avalanche bulletin uses the Lech regions and its valid time', () => {
  const j = {bulletins: [bul('AT-08-01', [{mainValue: 'high'}]), bul('AT-08-03-02', [{mainValue: 'moderate', elevation: {upperBound: '2000'}}, {mainValue: 'considerable', elevation: {lowerBound: '2000'}}])]};
  const b = parseBulletin(j, new Date('2026-12-28T08:00Z')); assert.deepEqual([b.hi, b.lo, Math.round(b.z), b.until], [3, 2, 6562, '2026-12-28T16:00:00Z']);
  assert.equal(parseBulletin(j, new Date('2026-12-28T17:00Z')), null);
  assert.equal(parseBulletin({bulletins: [bul('AT-08-03-01', [{mainValue: 'high', elevation: {lowerBound: 'treeline'}}])]}, new Date('2026-12-28T08:00Z')).z, null);
});
test('warnings and stations', () => {
  assert.deepEqual(parseWarnings({properties: {warnings: []}}), []);
  const w = parseWarnings({properties: {warnings: [{properties: {text: 'Snow  above 800 m', rawinfo: {wlevel: 2, wtype: 3, start: '1798700400', end: '1798743600'}}}]}});
  assert.equal(w[0].event, 'Orange Snow warning'); assert.equal(w[0].text, 'Snow above 800 m'); assert.ok(w[0].ends > w[0].onset);
  const s = parseStations({features: [{properties: {station: '11124', parameters: {TL: {data: [-10]}, FF: {data: [10]}, FFX: {data: [null]}, SCHNEE: {data: [null]}}}}, {properties: {station: '11110', parameters: {TL: {data: [null]}, FF: {data: [1]}}}}]});
  assert.equal(s.length, 1); assert.equal(s[0].t, 14); assert.equal(s[0].g, s[0].w);
});
test('snow method', () => {
  assert.equal(wet(3, 100), 3); assert.ok(wet(3, 40) < 0);
  const c = v => Array(56).fill(v), p = Array(192).fill(1);
  assert.equal(snow(p, 24, 48, c(5), c(100)).n, 0);                                   // rain
  const cold = snow(p, 24, 48, c(-7.99), c(100)); assert.ok(Math.abs(cold.r - 18) < 1e-9 && Math.abs(cold.n - 43.2) < 1e-9);
  assert.equal(snow(Array(192).fill(0), 24, 48, c(-7.99), c(100)).n, 0);
});
test('missing values stop the build, missing conditions do not', () => {
  assert.throws(() => buildForecast({main: {hourly: {time: []}}, top: {hourly: {}}, hourly: {hourly: {}}, uv: {hourly: {}}, vis: {hourly: {}}, ens: {daily: {}}, warnings: null}));
  const c = conditions({report: null, stations: null, av: null, warnings: null});
  assert.equal(c.facts[2][1], 'No data'); assert.equal(c.facts[5][1], 'No data'); assert.equal(c.depth.length, 0);
});
