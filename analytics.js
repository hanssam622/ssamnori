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

  if (!IS_LOCAL) {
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

    window.gtag('event', `download_${projectId}`, {
      link_url: link.href,
      transport_type: 'beacon',
    });
  });

  function formatNumber(value) {
    const number = Number(value);
    return NUMBER_FORMAT.format(Number.isFinite(number) ? number : 0);
  }

  const liveUrl = 'https://ssamnori-live.thinkchain-hansang.workers.dev/';
  const newApps = ['mafia-web','zombie-survival','zombie-survival-3d'];
  let live;
  function record(id) {
    if (location.hostname !== 'hanssam622.github.io') return;
    fetch(liveUrl + id, {method:'POST', credentials:'omit', referrerPolicy:'no-referrer', keepalive:true}).catch(() => {});
  }
  const path = location.pathname.match(/^\/ssamnori\/games\/([^/]+)\/(?:index\.html)?$/);
  if (path) record(path[1]);
  const seen = new Set();
  const observer = new IntersectionObserver(entries => {
    const ids = [];
    for (const entry of entries) {
      if (entry.intersectionRatio < 0.5) continue;
      const id = entry.target.querySelector('[data-stats-download]')?.dataset.statsProject;
      if (id && !seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
    if (ids.length) record(ids.join(','));
  }, {threshold:0.5});
  function observeCards() {
    observer.disconnect();
    document.querySelectorAll('[data-stats-download]').forEach(el => observer.observe(el.closest('article')));
  }
  function renderCardStats(stats) {
    document.querySelectorAll('[data-stats-project]').forEach((container) => {
      const gameId = container.dataset.statsGame;
      const downloadId = normalizeId(container.dataset.statsDownload);
      const items = [];

      if (gameId && stats.games) {
        const value = formatNumber(stats.games?.[gameId] || 0);
        items.push(`<span class="card-stat" title="이용 수 ${value}" aria-label="이용 수 ${value}">${EYE_ICON}<span aria-hidden="true">${value}</span></span>`);
      }
      const externalViews = stats.externalViews;
      const projectId = container.dataset.statsProject;
      const tracked = newApps.includes(projectId) || downloadId;
      if (tracked) {
        const label = downloadId ? '카드 노출' : '시작 화면 조회';
        const count = live ? formatNumber(live.totals[projectId]) : '—';
        items.push(`<span class="card-stat" title="${label} · 2026.12.15부터" aria-label="${label} ${count}">${EYE_ICON}${downloadId ? '노출 ' : ''}${count}</span>`);
      }
      if (externalViews && Object.prototype.hasOwnProperty.call(externalViews, projectId)) {
        const value = formatNumber(externalViews[projectId]);
        items.push(`<span class="card-stat" title="시작 화면 조회수 ${value}" aria-label="시작 화면 조회수 ${value}">${EYE_ICON}<span aria-hidden="true">${value}</span></span>`);
      }
      if (downloadId && stats.downloads) {
        const value = formatNumber(stats.downloads?.[downloadId] || 0);
        items.push(`<span class="card-stat" title="다운로드 수 ${value}" aria-label="다운로드 수 ${value}">${DOWNLOAD_ICON}<span aria-hidden="true">${value}</span></span>`);
      }

      if (tracked || gameId) {
        const n = live ? formatNumber(live.recent[gameId || projectId]) : '—';
        items.push(`<span class="card-stat" title="최근 5분 ${downloadId ? '카드 노출' : '조회'}">최근 5분 ${n}</span>`);
      } else if (!items.length) {
        items.push('<span class="card-stat">조회 —</span>');
      }
      container.innerHTML = items.join('');
      container.hidden = items.length === 0;
    });
  }

  function setupStatsToggle() {
    const button = document.getElementById('stats-toggle');
    const label = button?.querySelector('.stats-toggle-label');
    if (!button || !label) return;

    button.addEventListener('click', () => {
      const isVisible = document.body.classList.toggle('card-stats-visible');
      if (isVisible) refreshLive();
      button.setAttribute('aria-pressed', String(isVisible));
      button.setAttribute('aria-label', isVisible ? '카드 통계 숨기기' : '카드 통계 보기');
      label.textContent = isVisible ? '통계 숨기기' : '통계 보기';
    });
  }

  function renderSiteStats(stats) {
    const container = document.getElementById('site-stats');
    if (!container || !stats.site) return;

    const values = {
      todayVisitors: stats.site.todayVisitors,
      totalVisitors: stats.site.totalVisitors,
      totalGameViews: stats.site.totalGameViews,
      totalDownloads: stats.site.totalDownloads,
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

  let pending = false;
  async function refreshLive() {
    if (pending || document.hidden || !document.body.classList.contains('card-stats-visible')) return;
    pending = true;
    try {
      const response = await fetch(liveUrl,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)});
      if (!response.ok) throw new Error();
      live = await response.json();
    } catch { live = null; }
    pending = false;
    renderPublicStats();
    document.getElementById('live-summary').textContent = live
      ? '최근 5분 홈 조회 ' + formatNumber(live.recent.home) + '회 · ' + new Date().toLocaleTimeString('ko-KR') + ' 갱신'
      : '최근 조회 집계 연결 실패';
  }
  function init() {
    const button = document.getElementById('stats-toggle');
    if (!button) return;
    record('home');
    setupStatsToggle();
    const summary = document.createElement('p');
    summary.id = 'live-summary';
    summary.hidden = true;
    summary.className = 'site-stats';
    document.getElementById('site-stats').before(summary);
    button.addEventListener('click', () => { summary.hidden = !document.body.classList.contains('card-stats-visible'); });
    observeCards();
    renderPublicStats();
    window.addEventListener('ssamnori:projects-rendered', () => { observeCards(); renderPublicStats(); });
    document.addEventListener('visibilitychange', refreshLive);
    setInterval(refreshLive,15000);
    loadPublicStats();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
