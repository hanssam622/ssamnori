import { DurableObject } from 'cloudflare:workers';

const site = 'https://hanssam622.github.io';
const apps = new Map([
  ['classroom-mafia', 'mafia-web'],
  ['random-zombie-survival', 'zombie-survival'],
  ['random-zombie-survival-3d', 'zombie-survival-3d'],
  ['mininori', 'mininori-web'],
  ['class-helper', 'class-helper'],
  ['geurim-ieogi', 'geurim-ieogi'],
  ['our-school-is-messy', 'our-school-is-messy'],
  ['malnyang-trial', 'malnyang-trial'],
  ['nunsaram-daejeonjaeng', 'nunsaram-daejeonjaeng'],
].map(([host,id]) => ['https://' + host + '.thinkchain-hansang.workers.dev', id]));
apps.set('https://suhakdaejeon.onpod.ai', 'suhakdaejeon');
const allowed = new Set('home squareman decimalman shapeman graphman-line polygonman fractionman shapeman-move geurim-chatgi graphman gugudan semman calcman angleman'.split(' '));
const external = new Set(apps.values());

export class Counts extends DurableObject {
  async authenticate(ip, valid) {
    const key = 'auth:' + ip;
    const now = Date.now();
    const state = await this.ctx.storage.get(key) || {attempts:0, until:0};
    if (state.until > now) return false;
    if (valid) { await this.ctx.storage.delete(key); return true; }
    state.attempts++;
    if (state.attempts >= 5) { state.until = now + 15 * 60000; state.attempts = 0; }
    await this.ctx.storage.put(key, state);
    return false;
  }
  async report(ids, privateView = false) {
    const minute = Math.floor(Date.now()/60000);
    const day = Math.floor((minute + 540)/1440);
    const today = {};
    const recent = {};
    const totals = {};
    const hourly = {};
    for (const id of ids) {
      const row = await this.ctx.storage.get(id) || {total:0, buckets:{}};
      row.total++;
      row.today = row.day === day ? row.today + 1 : 1;
      row.day = day;
      row.buckets[minute] = (row.buckets[minute] || 0) + 1;
      row.hours ||= {};
      const hour = Math.floor(minute / 60);
      row.hours[hour] = (row.hours[hour] || 0) + 1;
      for (const key in row.hours) if (+key < hour - 24 * 90) delete row.hours[key];
      for (const key in row.buckets) if (+key <= minute-5) delete row.buckets[key];
      await this.ctx.storage.put(id,row);
    }
    if (ids.length) return null;
    for (const [id,row] of await this.ctx.storage.list()) {
      if (!allowed.has(id) && !external.has(id)) continue;
      if (external.has(id)) totals[id] = row.total;
      if (!privateView || !(allowed.has(id) || external.has(id))) continue;
      today[id] = row.day === day ? row.today : 0;
      recent[id] = Object.entries(row.buckets).reduce((n,[m,v]) => n + (+m > minute-5 ? v : 0),0);
      hourly[id] = row.hours || {};
    }
    return privateView ? {totals,recent,today,hourly} : {totals};
  }
}

export default {
  async fetch(req,env) {
    const origin = req.headers.get('Origin');
    const headers = {'Access-Control-Allow-Origin':site,'Cache-Control':'no-store'};
    const stub = env.COUNTS.get(env.COUNTS.idFromName('public'));
    if (req.method === 'GET') return Response.json(await stub.report([]),{headers});
    if (req.method !== 'POST') return new Response(null,{status:405});
    if (new URL(req.url).pathname === '/details') {
      if (origin !== site || !env.ADMIN_PASSWORD || Number(req.headers.get('Content-Length')) > 128)
        return new Response(null,{status:403,headers});
      const bytes = new TextEncoder();
      const expected = bytes.encode(env.ADMIN_PASSWORD);
      const given = bytes.encode(await req.text());
      const pin = bytes.encode(env.ADMIN_PIN || '');
      const valid = (given.length === expected.length && crypto.subtle.timingSafeEqual(given,expected))
        || (pin.length > 0 && given.length === pin.length && crypto.subtle.timingSafeEqual(given,pin));
      const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
      const key = await crypto.subtle.digest('SHA-256', bytes.encode(ip));
      const hash = [...new Uint8Array(key)].map(n => n.toString(16).padStart(2,'0')).join('');
      if (!await stub.authenticate(hash,valid))
        return new Response(null,{status:401,headers});
      return Response.json(await stub.report([],true),{headers});
    }
    const ids = origin === site
      ? [...new Set(new URL(req.url).pathname.slice(1).split(','))].filter(id=>allowed.has(id))
      : [apps.get(origin)].filter(Boolean);
    if (!ids.length) return new Response(null,{status:403});
    await stub.report(ids);
    return new Response(null,{status:204,headers});
  }
};
