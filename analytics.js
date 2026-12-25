(function () {
  'use strict';

  const MEASUREMENT_ID = 'G-TNZDXB16LN';
  const STATS_ENDPOINT = window.SSAMNORI_STATS_ENDPOINT || '';
  const NUMBER_FORMAT = new Intl.NumberFormat('ko-KR');
  const EYE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const DOWNLOAD_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 19h14"/></svg>';
  const DOWNLOAD_PROJECT_IDS = {
    naejari: 'seat',
    naejariPortable: 'seat',
    thinkchain: 'mindmap',
    thinkchainPortable: 'mindmap',
  };
  const IS_LOCAL = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
    || window.location.protocol === 'file:';

  const home = document.getElementById('site-stats');
  let consent = false;
  try { consent = localStorage.getItem('ssamnori:analytics') === 'yes'; } catch {}
  if (!IS_LOCAL && home && consent) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () {
      window.dataLayer.push(arguments);
    };

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
    document.head.appendChild(script);

    window.gtag('js', new Date());
    window.gtag('config', MEASUREMENT_ID, {
      page_location: location.origin + location.pathname,
      page_referrer: '',
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
  }

  function normalizeId(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28);
  }

  function projectIdForLink(link) {
    const card = link.closest('.portfolio-card');
    if (card?.id) return card.id.replace(/^(?:static-)?card-/, '');

    if (link.dataset.downloadKey) {
      return DOWNLOAD_PROJECT_IDS[link.dataset.downloadKey] || link.dataset.downloadKey;
    }

    const match = window.location.pathname.match(/\/programs\/([^/]+)\.html$/);
    return match ? match[1] : '';
  }

  function isDownloadLink(link) {
    return link.matches('.btn-download-game, .btn-portable, [data-download-key]')
      || /drive\.google\.com\/(?:file\/d\/|uc\?)/.test(link.href);
  }

  document.addEventListener('click', (event) => {
    if (IS_LOCAL) return;
    const link = event.target.closest('a[href]');
    if (!link || !isDownloadLink(link)) return;

    const projectId = normalizeId(projectIdForLink(link));
    if (!projectId) return;

    record('download/' + projectId);
  });

  function formatNumber(value) {
    const number = Number(value);
    return NUMBER_FORMAT.format(Number.isFinite(number) ? number : 0);
  }

  const liveUrl = 'https://ssamnori-live.thinkchain-hansang.workers.dev/';
  const newApps = ['mafia-web','zombie-survival','zombie-survival-3d','our-school-is-messy','malnyang-trial','nunsaram-daejeonjaeng'];
  let live;
  function record(id) {
    if (location.hostname !== 'hanssam622.github.io') return;
    fetch(liveUrl + id, {method:'POST', credentials:'omit', referrerPolicy:'no-referrer', keepalive:true}).catch(() => {});
  }
  const path = location.pathname.match(/^\/ssamnori\/games\/([^/]+)\/(?:index\.html)?$/);
  if (path) record(path[1] + '?mode=aggregate');
  const sum = values => Object.values(values || {}).reduce((total,n) => total + Number(n), 0);
  let details;
  function renderCardStats(stats) {
    document.querySelectorAll('[data-stats-project]').forEach((container) => {
      const gameId = container.dataset.statsGame;
      const downloadId = normalizeId(container.dataset.statsDownload);
      const items = [];

      if (gameId && stats.games) {
        const value = formatNumber((stats.games[gameId] || 0) + (live?.games?.[gameId] || 0));
        items.push(`<span class="card-stat" title="이용 수 ${value}" aria-label="이용 수 ${value}">${EYE_ICON}<span aria-hidden="true">${value}</span></span>`);
      }
      const externalViews = stats.externalViews;
      const projectId = container.dataset.statsProject;
      const tracked = newApps.includes(projectId);
      if (tracked) {
        const count = live ? formatNumber(live.totals[projectId]) : '—';
        items.push(`<span class="card-stat" title="시작 화면 조회 · 2026.12.15부터" aria-label="조회 ${count}">${EYE_ICON}${count}</span>`);
      }
      if (externalViews && Object.prototype.hasOwnProperty.call(externalViews, projectId)) {
        const value = formatNumber(externalViews[projectId]);
        items.push(`<span class="card-stat" title="시작 화면 조회수 ${value}" aria-label="시작 화면 조회수 ${value}">${EYE_ICON}<span aria-hidden="true">${value}</span></span>`);
      }
      if (downloadId && stats.downloads) {
        const value = formatNumber((stats.downloads[downloadId] || 0) + (live?.clicks?.[downloadId] || 0));
        items.push(`<span class="card-stat" title="다운로드 클릭 ${value}" aria-label="다운로드 클릭 ${value}">${DOWNLOAD_ICON}<span aria-hidden="true">${value}</span></span>`);
      }

      if (!items.length) items.push(downloadId ? '다운로드 —' : '조회 —');
      if (details && !downloadId) {
        const key = gameId || projectId;
        items.push(tracked || gameId || (stats.externalViews && Object.prototype.hasOwnProperty.call(stats.externalViews, projectId))
          ? `<span class="card-stat">오늘 ${formatNumber(details.today[key])} · 최근 5분 ${formatNumber(details.recent[key])}</span><button type="button" class="stats-hourly" data-stats-hourly="${key}">시간대별</button>`
          : '<span class="card-stat">누적 집계만 지원</span>');
      }
      container.innerHTML = items.join('');
      const policy = document.createElement('a');
      policy.href = 'privacy.html#' + encodeURIComponent(projectId);
      policy.textContent = '개인정보 안내';
      policy.className = 'card-policy';
      container.append(policy);
      container.hidden = items.length === 0;
    });
  }

  function renderSiteStats(stats) {
    const container = document.getElementById('site-stats');
    if (!container || !stats.site) return;

    const values = {
      todayVisitors: stats.site.todayVisitors,
      totalVisitors: stats.site.totalVisitors,
      totalGameViews: stats.site.totalGameViews + sum(live?.games),
      totalDownloads: stats.site.totalDownloads + sum(live?.clicks),
    };

    Object.entries(values).forEach(([key, value]) => {
      const target = container.querySelector(`[data-site-stat="${key}"]`);
      if (target) target.textContent = formatNumber(value);
    });
    container.hidden = false;
  }

  let publicStats = null;
  function renderPublicStats() {
    renderCardStats(publicStats || {});
    if (publicStats) renderSiteStats(publicStats);
  }

  async function loadPublicStats() {
    if (!STATS_ENDPOINT) return;

    try {
      const response = await fetch(STATS_ENDPOINT, { cache: 'no-store' });
      if (!response.ok) throw new Error(`Stats request failed: ${response.status}`);
      publicStats = await response.json();
      renderPublicStats();
    } catch (error) {
      console.warn('Public statistics are temporarily unavailable.', error);
    }
  }

  function init() {
    const game = location.pathname.match(/\/games\/([^/]+)\//)?.[1];
    if (game && game !== 'graphman') {
      const link = document.createElement('a');
      link.href = '../../privacy.html#' + (game === 'gugudan' ? 'gugudan-fighter' : encodeURIComponent(game));
      link.textContent = '개인정보 안내';
      link.style.cssText = 'position:fixed;bottom:4px;left:4px;z-index:9999;background:#102036;color:white;padding:5px 8px;border-radius:5px;font:12px sans-serif';
      document.body.append(link);
    }
    const dialog = document.getElementById('stats-login');
    if (!dialog) return;
    const form = dialog.querySelector('form');
    const input = form.querySelector('input');
    const error = form.querySelector('output');
    const lock = document.getElementById('stats-lock');
    const summary = document.createElement('p');
    summary.className = 'site-stats';
    summary.hidden = true;
    document.getElementById('site-stats').before(summary);
    const chart = document.createElement('dialog');
    chart.id = 'stats-hourly-dialog';
    chart.setAttribute('aria-label', '시간대별 조회수');
    chart.innerHTML = '<form method="dialog"><strong></strong><input type="date" aria-label="조회 날짜"><p>한국 시간 기준 · 최근 90일 · 집계 시작 이후 데이터</p><div class="stats-hourly-grid"></div><button>닫기</button></form>';
    document.body.append(chart);
    const dayInput = chart.querySelector('input');
    const grid = chart.querySelector('.stats-hourly-grid');
    let selectedKey = '';
    const todayKst = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0,10);
    function showHours() {
      const date = dayInput.value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
      const start = Date.parse(date + 'T00:00:00+09:00') / 3600000;
      grid.innerHTML = Array.from({length:24}, (_,h) => `<span>${String(h).padStart(2,'0')}시 <b>${formatNumber(details?.hourly?.[selectedKey]?.[start+h])}</b></span>`).join('');
    }
    dayInput.onchange = showHours;
    document.addEventListener('click', event => {
      const button = event.target.closest('[data-stats-hourly]');
      if (!button || !details) return;
      selectedKey = button.dataset.statsHourly;
      chart.querySelector('strong').textContent = button.closest('article').querySelector('.card-title').textContent + ' · 시간대별 조회';
      dayInput.value = todayKst();
      dayInput.max = todayKst();
      showHours();
      chart.showModal();
    });
    let clicks = 0, last = 0, password = '', expiry, generation = 0;
    function closeStats() {
      generation++;
      clearTimeout(expiry);
      password = '';
      details = null;
      if (chart.open) chart.close();
      lock.style.display = 'none';
      summary.hidden = true;
      summary.textContent = '';
      renderPublicStats();
    }
    async function refresh(secret = '') {
      const version = generation;
      try {
        const response = await fetch(liveUrl + (secret ? 'details' : ''), {
          method: secret ? 'POST' : 'GET', body: secret || undefined,
          credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store', signal:AbortSignal.timeout(10000)
        });
        if (version !== generation) return;
        if (!response.ok) throw new Error(response.status === 401 ? '비밀번호가 맞지 않습니다.' : '통계 연결 실패');
        const result = await response.json();
        if (version !== generation) return;
        live = {totals:result.totals,games:result.games,clicks:result.clicks};
        if (secret) {
          if (!password) expiry = setTimeout(closeStats, 30 * 60000);
          password = secret;
          details = result;
          dialog.close();
          lock.style.display = 'flex';
          summary.hidden = false;
          summary.textContent = '홈 조회 · 오늘 ' + formatNumber(result.today.home) + ' · 최근 5분 ' + formatNumber(result.recent.home) + ' · ' + new Date().toLocaleTimeString('ko-KR');
        }
        renderPublicStats();
      } catch (e) {
        if (version !== generation) return;
        if (dialog.open) error.textContent = e.message;
        else if (secret) closeStats();
      }
    }
    document.getElementById('stats-trigger').onclick = () => {
      const now = Date.now();
      clicks = now - last < 800 ? clicks + 1 : 1;
      last = now;
      if (clicks !== 5 || password) return;
      clicks = 0;
      error.textContent = '';
      dialog.showModal();
      input.focus();
    };
    form.onsubmit = event => {
      event.preventDefault();
      generation++;
      refresh(input.value);
      input.value = '';
    };
    dialog.oncancel = closeStats;
    form.querySelector('[type=button]').onclick = () => { closeStats(); dialog.close(); };
    dialog.onclose = () => form.reset();
    lock.onclick = closeStats;
    window.addEventListener('pagehide',closeStats);
    window.addEventListener('ssamnori:projects-rendered',renderPublicStats);
    setInterval(() => { if (password && !document.hidden) refresh(password); },15000);
    record('home');
    renderPublicStats();
    refresh();
    loadPublicStats();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
