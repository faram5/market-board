// Fetches the market-wide daily numbers once and writes data.json for every device to read.
// Holds no personal tickers: only index, sector and bond funds.
import { writeFileSync } from 'node:fs';
const KEY = process.env.TWELVE_DATA_KEY;
if (!KEY) { console.error('The TWELVE_DATA_KEY secret is not set in this repository.'); process.exit(1); }
const SECTORS = ['XLK','XLC','XLY','XLF','XLI','XLB','XLV','XLP','XLRE','XLU','XLE'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function td(path, params) {
  const r = await fetch('https://api.twelvedata.com/' + path + '?' + new URLSearchParams({ ...params, apikey: KEY }));
  const j = await r.json();
  if (j.status === 'error') throw new Error(path + ': ' + j.message);
  return j;
}
function perSym(j, list, pick) {
  const out = {};
  for (const s of list) {
    const o = list.length === 1 && j.values ? j : j[s];
    const v = o && o.values ? pick(o.values) : null;
    if (v != null && Number.isFinite(v)) out[s] = v;
  }
  return out;
}
const sma = async (period, list) => perSym(await td('sma', { symbol: list.join(','), interval: '1day', time_period: period, outputsize: 1 }), list, (v) => +v[0].sma);
const f50 = [...SECTORS, 'IEF', 'VIXY'];
const out = { date: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()), updated: new Date().toISOString() };
out.sma200 = await sma(200, ['SPY', 'QQQ', 'IWM']);
out.sma125 = await sma(125, ['SPY']);
await sleep(65000);
out.sma50 = await sma(50, f50.slice(0, 7));
await sleep(65000);
Object.assign(out.sma50, await sma(50, f50.slice(7)));
await sleep(65000);
const l = ['SPY', 'TLT', 'HYG', 'IEF'];
out.ret20 = perSym(await td('time_series', { symbol: l.join(','), interval: '1day', outputsize: 21 }), l, (v) => (v.length > 20 ? v[0].close / v[20].close - 1 : null));
const counts = { sma200: Object.keys(out.sma200).length, sma50: Object.keys(out.sma50).length, ret20: Object.keys(out.ret20).length };
console.log('values fetched:', counts);
if (counts.sma200 < 3 || counts.sma50 < 11 || counts.ret20 < 4) { console.error('Too few values came back, so data.json was left unchanged.'); process.exit(1); }
writeFileSync('data.json', JSON.stringify(out, null, 1) + '\n');
