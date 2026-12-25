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
const downloads = new Set('duckqr class_mafia dun_podo_escape seat mindmap tlog tlog2 mininori batchnuki ieon'.split(' '));

export class Counts extends DurableObject {
  async authenticate(ip, valid) {
    const key = 'auth:' + ip;
    const now = Date.now();
    const state = await this.ctx.storage.get(key) || {attempts:0, until:0};
    if (state.until > now) return false;
    if (valid) { await this.ctx.storage.delete(key); return true; }
    state.attempts++;
    if (state.attempts >= 5) { state.until = now + 15 * 60000; state.attempts = 0; }
    state.expires = now + 86400000;
    await this.ctx.storage.put(key, state);
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(now + 3600000);
    return false;
  }
  async alarm() {
    const now = Date.now();
    let pending = false;
    for (const [key,state] of await this.ctx.storage.list({prefix:'auth:'})) {
      if ((state.expires || state.until) > now) pending = true;
      else await this.ctx.storage.delete(key);
    }
    if (pending) await this.ctx.storage.setAlarm(now + 3600000);
  }
  async download(id) {
    const key = 'download:' + id;
    await this.ctx.storage.put(key, (await this.ctx.storage.get(key) || 0) + 1);
  }
  async report(ids, privateView = false, aggregateOnly = false) {
    const minute = Math.floor(Date.now()/60000);
    const day = Math.floor((minute + 540)/1440);
    const today = {};
    const recent = {};
    const totals = {};
    const games = {}, clicks = {};
    const hourly = {};
    for (const id of ids) {
      const row = await this.ctx.storage.get(id) || {total:0, buckets:{}};
      row.total++;
      // Only count requests from clients that no longer emit GA page views.
      if (aggregateOnly) row.aggregate = (row.aggregate || 0) + 1;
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
      if (id.startsWith('auth:') && !row.expires && row.until <= Date.now()) await this.ctx.storage.delete(id);
      if (id.startsWith('download:')) clicks[id.slice(9)] = row;
      if (allowed.has(id) && id !== 'home') games[id] = row.aggregate || 0;
      if (!allowed.has(id) && !external.has(id)) continue;
      if (external.has(id)) totals[id] = row.total;
      if (!privateView || !(allowed.has(id) || external.has(id))) continue;
      today[id] = row.day === day ? row.today : 0;
      recent[id] = Object.entries(row.buckets).reduce((n,[m,v]) => n + (+m > minute-5 ? v : 0),0);
      hourly[id] = row.hours || {};
    }
    return privateView ? {totals,games,clicks,recent,today,hourly} : {totals,games,clicks};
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
    const url = new URL(req.url);
    if (origin === site && url.pathname.startsWith('/download/')) {
      const id = url.pathname.slice(10);
      if (!downloads.has(id)) return new Response(null,{status:400,headers});
      await stub.download(id);
      return new Response(null,{status:204,headers});
    }
    const ids = origin === site
      ? [...new Set(new URL(req.url).pathname.slice(1).split(','))].filter(id=>allowed.has(id))
      : [apps.get(origin)].filter(Boolean);
    if (!ids.length) return new Response(null,{status:403});
    await stub.report(ids,false,origin === site && url.searchParams.get('mode') === 'aggregate');
    return new Response(null,{status:204,headers});
  }
};
