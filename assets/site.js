/* EPG BR — comportamento compartilhado por todas as paginas.
   Sem dependencia: o site e estatico e roda no GitHub Pages. */
(function () {
  'use strict';

  var body = document.body;
  var PAGE = body.dataset.page || 'index';
  var PUBLIC_BASE = body.dataset.base || '';
  var BUILD = body.dataset.build || '0';

  var $ = function (selector, scope) {
    return (scope || document).querySelector(selector);
  };
  var $$ = function (selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  };
  var on = function (element, event, handler) {
    if (element) element.addEventListener(event, handler);
  };

  /* ------------------------------------------------------------------ tema */
  var root = document.documentElement;
  var themeButton = $('#theme');
  var schemeMeta = $('meta[name="color-scheme"]');
  var themeMeta = $('#theme-color');

  function applyTheme(next) {
    root.dataset.theme = next;
    if (themeMeta) themeMeta.content = next === 'dark' ? '#080D0D' : '#F2F5F3';
    if (schemeMeta) schemeMeta.content = next;
  }

  if (themeButton) {
    on(themeButton, 'click', function () {
      var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem('epg-theme', next); } catch (error) { /* ignora */ }
    });
  }

  /* ------------------------------------------------------------------ fuso */
  var tzSelect = $('#tz-select');
  var tzNames = {
    'America/Sao_Paulo': 'Brasília', 'Europe/Lisbon': 'Lisboa',
    'America/Manaus': 'Manaus', 'America/Rio_Branco': 'Rio Branco'
  };
  var visitorTz = '';
  try { visitorTz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (error) { /* ignora */ }
  var timeZone = visitorTz;
  var timeFmt = null;

  function buildTimeFmt(zone) {
    try {
      return new Intl.DateTimeFormat('pt-BR', {
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        timeZone: zone || undefined
      });
    } catch (error) { return null; }
  }

  function toDate(value) {
    if (value === null || value === undefined || value === '') return null;
    var date = typeof value === 'number' ? new Date(value * 1000) : new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }

  function fmtTime(value) {
    var date = toDate(value);
    if (!date) return '';
    if (timeFmt) return timeFmt.format(date);
    return String(date.getHours()).padStart(2, '0') + ':' +
      String(date.getMinutes()).padStart(2, '0');
  }

  function fmtDate(value) {
    var date = toDate(value);
    if (!date) return '';
    try {
      return new Intl.DateTimeFormat('pt-BR', {
        timeZone: timeZone, day: '2-digit', month: '2-digit'
      }).format(date);
    } catch (error) {
      return String(date.getDate()).padStart(2, '0') + '/' +
        String(date.getMonth() + 1).padStart(2, '0');
    }
  }

  function fmtRange(start, stop) {
    var begin = toDate(start);
    var end = toDate(stop);
    if (!begin) return '';
    if (!end) return fmtTime(start);
    if (end - begin > 8 * 3600 * 1000) return fmtTime(start);
    if (begin.toDateString() === end.toDateString()) {
      return fmtTime(start) + '–' + fmtTime(stop);
    }
    return fmtTime(start) + '–' + fmtDate(stop) + ' ' + fmtTime(stop);
  }

  function zoneDayKey(value) {
    var date = toDate(value);
    if (!date) return '';
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
      }).format(date);
    } catch (error) {
      return date.getFullYear() + '-' +
        String(date.getMonth() + 1).padStart(2, '0') + '-' +
        String(date.getDate()).padStart(2, '0');
    }
  }

  function dayValue(key) {
    var parts = key.split('-');
    return Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function localDayOffset(value) {
    var key = zoneDayKey(value);
    var today = zoneDayKey(new Date());
    if (!key || !today) return 0;
    return Math.round((dayValue(key) - dayValue(today)) / 86400000);
  }

  function tzLabel() {
    var name = tzNames[timeZone];
    return name ? 'horário de ' + name : 'horário local';
  }

  function localizeTimes() {
    $$('time[data-utc], .pill[data-utc], .sport-hero-time[data-utc]').forEach(function (el) {
      var start = el.getAttribute('data-utc');
      var end = el.getAttribute('data-end-utc');
      var text = end ? fmtRange(start, end) : fmtTime(start);
      if (text && el.classList.contains('sport-hero-time') && localDayOffset(start) !== 0) {
        text = fmtDate(start) + ' ' + text;
      }
      if (text) el.textContent = text;
    });
    $$('[data-tz-label]').forEach(function (el) {
      el.textContent = tzLabel();
      if (timeZone) el.title = timeZone;
    });
    updateLiveBars();
  }

  function setTimeZone(value) {
    timeZone = value && value !== 'auto' ? value : visitorTz;
    timeFmt = buildTimeFmt(timeZone);
    if (tzSelect) tzSelect.value = value || 'auto';
    localizeTimes();
    rebuildSportTabs();
    renderGrade();
    var dialog = $('#schedule-dialog');
    if (dialog && dialog.open) {
      currentDay = 0;
      renderDay(0);
    }
  }

  var savedTz = 'auto';
  try { savedTz = localStorage.getItem('epg-tz') || 'auto'; } catch (error) { /* ignora */ }
  setTimeZone(savedTz);
  on(tzSelect, 'change', function () {
    try { localStorage.setItem('epg-tz', tzSelect.value); } catch (error) { /* ignora */ }
    setTimeZone(tzSelect.value);
  });

  /* --------------------------------------------------------------- toast */
  var snack = $('#snack');
  var snackTimer = null;
  function toast(message) {
    if (!snack) return;
    snack.textContent = message;
    snack.classList.add('show');
    if (snackTimer) clearTimeout(snackTimer);
    snackTimer = setTimeout(function () { snack.classList.remove('show'); }, 2600);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (error) { ok = false; }
    document.body.removeChild(area);
    return ok ? Promise.resolve() : Promise.reject(new Error('copy'));
  }

  function fileUrl(name) { return PUBLIC_BASE + name; }

  /* ------------------------------------------------------------- favoritos */
  var favs = new Set(readFavs());
  var cards = $$('.channel');

  function readFavs() {
    try {
      var saved = JSON.parse(localStorage.getItem('epg-favs') || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch (error) { return []; }
  }

  function saveFavs() {
    try { localStorage.setItem('epg-favs', JSON.stringify(Array.from(favs))); } catch (error) { /* ignora */ }
  }

  function paintFavs() {
    cards.forEach(function (card) {
      card.dataset.fav = favs.has(card.dataset.id) ? '1' : '0';
    });
  }

  /* ---------------------------------------------------------------- busca */
  var input = $('#q');
  var countLabel = $('#count');
  var empty = $('#empty');
  var chips = $$('.chip');
  var filter = 'all';
  var programs = {};
  var searchReady = false;
  var searchLoading = null;

  function loadSearch() {
    if (searchReady) return Promise.resolve();
    if (searchLoading) return searchLoading;
    searchLoading = fetch('search.json?v=' + BUILD)
      .then(function (response) { return response.json(); })
      .then(function (data) { programs = data || {}; searchReady = true; apply(); })
      .catch(function () { searchReady = true; });
    return searchLoading;
  }

  function normalize(value) {
    return (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function passesFilter(card) {
    if (filter === 'all') return true;
    if (filter === 'fav') return card.dataset.fav === '1';
    if (filter === 'main') return card.dataset.main === '1';
    if (filter === 'complete') return card.dataset.status === 'complete';
    if (filter === 'info') return card.dataset.status === 'info';
    return true;
  }

  function apply() {
    if (!input) return;
    var term = normalize(input.value.trim());
    var allowed = null;
    if (term && searchReady) {
      allowed = new Set();
      Object.keys(programs).forEach(function (key) {
        if (key.indexOf(term) === -1) return;
        programs[key].forEach(function (index) { allowed.add(index); });
      });
    }
    var shown = 0;
    cards.forEach(function (card, index) {
      var hit = !term || card.dataset.search.indexOf(term) !== -1 ||
        (allowed !== null && allowed.has(index));
      var match = hit && passesFilter(card);
      card.hidden = !match;
      if (match) shown += 1;
    });
    if (countLabel) countLabel.textContent = shown + (shown === 1 ? ' canal' : ' canais');
    if (empty) empty.hidden = shown !== 0;
  }

  on(input, 'input', function () {
    if (!searchReady) loadSearch();
    apply();
  });
  chips.forEach(function (chip) {
    on(chip, 'click', function () {
      filter = chip.dataset.filter;
      chips.forEach(function (other) {
        other.setAttribute('aria-pressed', other === chip ? 'true' : 'false');
      });
      apply();
    });
  });
  if (input) {
    if ('requestIdleCallback' in window) {
      requestIdleCallback(loadSearch, { timeout: 2500 });
    } else {
      setTimeout(loadSearch, 1500);
    }
  }
  paintFavs();

  /* ------------------------------------------------------------- status */
  function loadStatus() {
    var badge = $('#status-badge');
    if (!badge) return;
    fetch('status.json?v=' + BUILD).then(function (response) { return response.json(); })
      .then(function (data) {
        if (!data) return;
        var coverage = data.coverage_72h || {};
        var pct = coverage.channels
          ? Math.round((coverage.full_95 || 0) / coverage.channels * 100) : 0;
        var estimated = data.quality && data.quality.estimated ? data.quality.estimated : 0;
        badge.textContent = (data.sources_ok || 0) + '/' + (data.sources_total || 0) +
          ' fontes · ' + pct + '% em 72h';
        badge.title = estimated
          ? estimated.toLocaleString('pt-BR') + ' programas estimados nesta atualização' : '';
      }).catch(function () { /* status e opcional */ });
  }
  loadStatus();

  /* --------------------------------------------------------- menu movel */
  var navToggle = $('#nav-toggle');
  var nav = $('.nav');
  on(navToggle, 'click', function () {
    var open = nav.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  $$('.nav a').forEach(function (link) {
    on(link, 'click', function () {
      nav.classList.remove('open');
      if (navToggle) navToggle.setAttribute('aria-expanded', 'false');
    });
  });

  /* --------------------------------------------------------- agenda/canal */
  var scheduleDialog = $('#schedule-dialog');
  var scheduleList = $('#schedule');
  var dialogName = $('#dialog-name');
  var dialogCode = $('#dialog-code');
  var dayButtons = $$('.day-tab');
  var dialogFav = $('#dialog-fav');
  var dialogShare = $('#dialog-share');
  var currentId = '';
  var currentDay = 0;
  var schedules = {};
  var schedulesReady = false;
  var schedulesLoading = null;

  function loadSchedules() {
    if (schedulesReady) return Promise.resolve();
    if (schedulesLoading) return schedulesLoading;
    schedulesLoading = fetch('schedules.json?v=' + BUILD)
      .then(function (response) { return response.json(); })
      .then(function (data) { schedules = data || {}; schedulesReady = true; })
      .catch(function () { schedulesReady = true; });
    return schedulesLoading;
  }

  function channelHref(id) {
    return PAGE === 'index' ? '#canal/' + id : 'canais.html#canal/' + id;
  }

  function updateFavButton() {
    if (!dialogFav) return;
    var active = favs.has(currentId);
    dialogFav.textContent = active ? '★ Favorito' : '☆ Favoritar';
    dialogFav.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  function renderDay(day) {
    currentDay = day;
    dayButtons.forEach(function (button) {
      button.setAttribute('aria-pressed', button.dataset.day === String(day) ? 'true' : 'false');
    });
    if (!scheduleList) return;
    if (!schedulesReady) return; // aguarda o carregamento antes de renderizar
    var rows = schedules[currentId] || [];
    // row[8]/row[9] sao o inicio/fim em epoch: o dia e o do visitante
    var visible = rows.filter(function (row) { return localDayOffset(Number(row[8])) === day; });
    if (!visible.length) {
      scheduleList.innerHTML = '<li><span class="now-empty">Sem programação para este dia.</span></li>';
      return;
    }
    var now = Date.now() / 1000;
    scheduleList.innerHTML = visible.map(function (row) {
      var title = escapeHtml(row[2]);
      var rating = row[3] ? '<span class="tag">' + escapeHtml(row[3]) + '</span>' : '';
      var sub = row[5] ? '<em>' + escapeHtml(row[5]) + '</em>' : '';
      var desc = row[6] !== undefined && row[6] && row[2] === 'Programação não disponível'
        ? '<em class="desc">' + escapeHtml(row[6]) + '</em>' : '';
      var start = new Date(Number(row[8]) * 1000).toISOString();
      var stop = new Date(Number(row[9]) * 1000).toISOString();
      var live = Number(row[8]) <= now && now < Number(row[9]);
      var liveMark = live ? ' class="on"' : '';
      var progress = live ? '<div class="progress"><i></i></div>' : '';
      var liveAttrs = live
        ? ' data-live-start="' + row[8] + '" data-live-stop="' + row[9] + '"'
        : '';
      return '<li' + liveMark + liveAttrs + '><time data-utc="' + escapeHtml(start) + '" data-end-utc="' +
        escapeHtml(stop) + '">' +
        escapeHtml(row[0]) + '–' + escapeHtml(row[1]) + '</time>' +
        '<span>' + progress + '<b>' + title + '</b> ' + rating + sub + desc + '</span></li>';
    }).join('');
    localizeTimes();
  }

  function openChannel(id) {
    if (!scheduleDialog) return;
    currentId = id;
    var card = document.querySelector('.channel[data-id="' + id + '"]');
    if (dialogName) dialogName.textContent = card
      ? (card.querySelector('.channel-name') || {}).textContent || id : id;
    if (dialogCode) dialogCode.textContent = id;
    updateFavButton();
    renderDay(0);
    if (typeof scheduleDialog.showModal === 'function') scheduleDialog.showModal();
    else scheduleDialog.setAttribute('open', '');
    loadSchedules().then(function () { renderDay(currentDay); });
  }

  cards.forEach(function (card) {
    on(card, 'click', function () { openChannel(card.dataset.id); });
  });

  on(dialogFav, 'click', function () {
    if (!currentId) return;
    if (favs.has(currentId)) favs.delete(currentId);
    else favs.add(currentId);
    saveFavs();
    paintFavs();
    updateFavButton();
    apply();
  });

  on(dialogShare, 'click', function () {
    if (!currentId) return;
    openShare(PUBLIC_BASE + 'canais.html#canal/' + currentId,
      'Programação de ' + currentId + ' no EPG BR');
  });

  dayButtons.forEach(function (button) {
    on(button, 'click', function () { renderDay(Number(button.dataset.day)); });
  });

  function route() {
    var match = /^#canal\/(.+)$/.exec(location.hash || '');
    if (match) openChannel(decodeURIComponent(match[1]));
  }
  on(window, 'hashchange', route);

  /* ---------------------------------------------------------- arquivos */
  var fileDialog = $('#file-dialog');
  var fileTitle = $('#file-title');
  var fileDesc = $('#file-desc');
  var fileSize = $('#file-size');
  var fileCopy = $('#file-copy');
  var fileDownload = $('#file-download');
  var fileGz = $('#file-gz');

  function openFile(name) {
    if (!fileDialog) return;
    var row = document.querySelector('.file-row[data-name="' + name + '"]');
    if (fileTitle) fileTitle.textContent = row
      ? row.dataset.title || name : name;
    if (fileDesc) fileDesc.textContent = row ? row.dataset.desc || '' : '';
    if (fileSize) fileSize.textContent = row ? row.dataset.size || '' : '';
    if (fileDownload) fileDownload.href = fileUrl(name);
    if (fileGz) fileGz.href = fileUrl(name + '.gz');
    if (fileCopy) fileCopy.dataset.copy = name;
    if (typeof fileDialog.showModal === 'function') fileDialog.showModal();
    else fileDialog.setAttribute('open', '');
  }

  $$('.file-open').forEach(function (button) {
    on(button, 'click', function () {
      var row = button.closest('.file-row');
      if (row) openFile(row.dataset.name);
    });
  });

  function copyFile(name, button) {
    copyText(fileUrl(name)).then(function () {
      if (button) {
        var label = button.textContent;
        button.textContent = 'Copiado';
        button.classList.add('copy-done');
        setTimeout(function () {
          button.textContent = label;
          button.classList.remove('copy-done');
        }, 1800);
      }
      toast('Link copiado.');
    }).catch(function () { toast('Não foi possível copiar o link.'); });
  }

  $$('.file-copy').forEach(function (button) {
    on(button, 'click', function () { copyFile(button.dataset.copy, button); });
  });
  on(fileCopy, 'click', function () {
    if (fileCopy.dataset.copy) copyFile(fileCopy.dataset.copy, fileCopy);
  });

  /* -------------------------------------------------------------=share */
  var shareDialog = $('#share-dialog');
  var shareUrl = $('#share-url');

  function openShare(url, title) {
    if (!shareDialog) return;
    var target = url || location.href;
    if (shareUrl) shareUrl.textContent = target;
    var encoded = encodeURIComponent(target);
    var encodedTitle = encodeURIComponent(title || 'Guia EPG BR');
    var map = {
      'share-whatsapp': 'https://api.whatsapp.com/send?text=' + encodedTitle + '%20' + encoded,
      'share-telegram': 'https://t.me/share/url?url=' + encoded + '&text=' + encodedTitle,
      'share-x': 'https://twitter.com/intent/tweet?url=' + encoded + '&text=' + encodedTitle,
      'share-reddit': 'https://www.reddit.com/submit?url=' + encoded + '&title=' + encodedTitle,
      'share-facebook': 'https://www.facebook.com/sharer/sharer.php?u=' + encoded
    };
    Object.keys(map).forEach(function (id) {
      var link = document.getElementById(id);
      if (link) link.href = map[id];
    });
    var native = document.getElementById('share-native');
    if (native) {
      if (navigator.share) {
        native.hidden = false;
        native.onclick = function () {
          navigator.share({ title: title || 'Guia EPG BR', url: target })
            .catch(function () { /* cancelado */ });
        };
      } else {
        native.hidden = true;
      }
    }
    if (typeof shareDialog.showModal === 'function') shareDialog.showModal();
    else shareDialog.setAttribute('open', '');
  }

  $$('.share-open').forEach(function (button) {
    on(button, 'click', function () { openShare(location.href, 'Guia EPG BR'); });
  });

  var shareCopy = $('#share-copy');
  on(shareCopy, 'click', function () {
    var text = shareUrl ? shareUrl.textContent : location.href;
    copyText(text).then(function () { toast('Link copiado.'); })
      .catch(function () { toast('Não foi possível copiar o link.'); });
  });

  /* --------------------------------------------------------- requisicao */
  var requestDialog = $('#request-dialog');
  var requestForm = $('#request-form');
  on($('#request-open'), 'click', function () {
    if (!requestDialog) return;
    if (typeof requestDialog.showModal === 'function') requestDialog.showModal();
    else requestDialog.setAttribute('open', '');
  });
  on($('#request-cancel'), 'click', function () {
    if (requestDialog) requestDialog.close();
  });
  on(requestForm, 'submit', function (event) {
    event.preventDefault();
    var data = new FormData(requestForm);
    var body = [
      '### Novo canal',
      '',
      '**Canal:** ' + (data.get('name') || ''),
      '**Tipo:** ' + (data.get('kind') || ''),
      '**Onde assistir:** ' + (data.get('source') || '—'),
      '',
      (data.get('notes') || '')
    ].join('\n');
    var url = 'https://github.com/vinnyoliveira/epg-br/issues/new?title=' +
      encodeURIComponent('Canal: ' + (data.get('name') || '')) +
      '&body=' + encodeURIComponent(body);
    window.open(url, '_blank', 'noopener');
    if (requestDialog) requestDialog.close();
    toast('Issue aberta em nova aba.');
  });

  /* ------------------------------------------------------------ esportes */
  function sportDayLabel(iso) {
    var offset = localDayOffset(iso);
    if (offset === 0) return 'Hoje';
    if (offset === 1) return 'Amanhã';
    var key = zoneDayKey(iso);
    var weekday = key ? new Date(key + 'T12:00:00Z').getUTCDay() : 0;
    return ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][weekday] +
      ' ' + fmtDate(iso);
  }

  function rebuildSportTabs() {
    var bar = $('.sports-tabs');
    var groups = $$('.sport-day-group');
    if (!bar || !groups.length) return;
    var days = [];
    groups.forEach(function (group) {
      var iso = group.getAttribute('data-utc');
      if (!iso) return;
      var key = zoneDayKey(iso);
      group.dataset.localDay = key;
      var heading = $('.match-day', group);
      if (heading) heading.textContent = sportDayLabel(iso);
      if (!days.some(function (day) { return day.key === key; })) {
        days.push({ key: key, label: sportDayLabel(iso) });
      }
      $$('time[data-utc]', group).forEach(function (el) {
        var rowIso = el.getAttribute('data-utc');
        if (localDayKey(rowIso) !== key && el.textContent.indexOf('/') === -1) {
          el.textContent = fmtDate(rowIso) + ' ' + el.textContent;
        }
      });
    });
    bar.innerHTML = '';
    var all = document.createElement('button');
    all.type = 'button';
    all.className = 'sport-tab';
    all.dataset.day = 'all';
    all.setAttribute('aria-pressed', 'true');
    all.textContent = 'Todos';
    bar.appendChild(all);
    days.forEach(function (day) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'sport-tab';
      button.dataset.day = day.key;
      button.setAttribute('aria-pressed', 'false');
      button.textContent = day.label;
      bar.appendChild(button);
    });
  }

  function localDayKey(value) { return zoneDayKey(value); }

  var sportBar = $('.sports-tabs');
  on(sportBar, 'click', function (event) {
    var tab = event.target.closest('.sport-tab');
    if (!tab) return;
    var day = tab.dataset.day;
    $$('.sport-tab', sportBar).forEach(function (other) {
      other.setAttribute('aria-pressed', other === tab ? 'true' : 'false');
    });
    $$('.sport-day-group').forEach(function (group) {
      group.hidden = day !== 'all' &&
        (group.dataset.localDay || group.dataset.day) !== day;
    });
  });
  rebuildSportTabs();

  /* ---------------------------------------------------------------- grade */
  var gradeBox = $('#grade');
  var gradeDays = $('#grade-days');
  var gradeRows = $('#grade-rows');
  var gradeHours = $('#grade-hours');
  var gradeData = null;
  var gradeDay = null;

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function addDayKey(key, days) {
    var parts = key.split('-');
    var stamp = Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])) +
      days * 86400000;
    var date = new Date(stamp);
    return date.getUTCFullYear() + '-' + pad2(date.getUTCMonth() + 1) +
      '-' + pad2(date.getUTCDate());
  }

  function zoneOffset(date) {
    var parts = {};
    try {
      new Intl.DateTimeFormat('en-US', {
        timeZone: timeZone, hour12: false,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
      }).formatToParts(date).forEach(function (part) {
        if (part.type !== 'literal') parts[part.type] = part.value;
      });
    } catch (error) { return 0; }
    var hour = Number(parts.hour) % 24;
    var asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1,
      Number(parts.day), hour, Number(parts.minute), Number(parts.second));
    return asUtc - (date.getTime() - date.getMilliseconds());
  }

  // meia-noite do fuso do visitante (o dia local pode nao ser UTC)
  function zoneMidnight(key) {
    var parts = key.split('-');
    var guess = Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    var offset = zoneOffset(new Date(guess));
    var midnight = guess - offset;
    var refined = zoneOffset(new Date(midnight));
    if (refined !== offset) midnight = guess - refined;
    return midnight / 1000;
  }

  function renderHours() {
    if (!gradeHours) return;
    var html = '';
    for (var hour = 0; hour < 24; hour += 3) {
      html += '<span class="tv-hour" style="left:' + (hour / 24 * 100).toFixed(3) +
        '%">' + pad2(hour) + ':00</span>';
    }
    gradeHours.innerHTML = html;
  }

  function renderGrade() {
    if (!gradeBox || !gradeData) return;
    var channels = gradeData.channels || [];
    var titles = gradeData.titles || [];
    var today = zoneDayKey(new Date());
    var days = [];
    for (var offset = 0; offset < 3; offset++) days.push(addDayKey(today, offset));
    if (gradeDay === null || days.indexOf(gradeDay) === -1) gradeDay = days[0];
    if (gradeDays) {
      gradeDays.innerHTML = days.map(function (day, position) {
        var label = position === 0 ? 'Hoje' : position === 1 ? 'Amanhã' : '+' + position;
        return '<button type="button" class="day-tab" data-day="' + day + '"' +
          ' aria-pressed="' + (day === gradeDay ? 'true' : 'false') + '">' +
          label + '</button>';
      }).join('');
    }
    renderHours();
    var dayStart = zoneMidnight(gradeDay);
    var dayEnd = zoneMidnight(addDayKey(gradeDay, 1));
    var span = Math.max(1, dayEnd - dayStart);
    var now = Date.now() / 1000;
    var html = channels.map(function (channel) {
      var blocks = (channel.items || []).map(function (item) {
        var start = Math.max(item[0], dayStart);
        var stop = Math.min(item[1], dayEnd);
        if (stop <= start) return '';
        var left = (start - dayStart) / span * 100;
        var width = (stop - start) / span * 100;
        var title = titles[item[2]] || '';
        var live = item[0] <= now && now < item[1] ? ' on' : '';
        return '<a class="tv-block' + live + '" style="--left:' + left.toFixed(3) +
          '%;--width:' + Math.max(width, 0.6).toFixed(3) + '%" ' +
          'href="' + channelHref(channel.id) + '" title="' + escapeHtml(title) + '">' +
          escapeHtml(title) + '</a>';
      }).join('');
      if (!blocks) return '';
      var logo = channel.logo
        ? '<img src="' + escapeHtml(channel.logo) + '" alt="" width="44" height="25" ' +
          'loading="lazy" decoding="async">'
        : '<span class="initial">' + escapeHtml((channel.name || '?').slice(0, 2).toUpperCase()) +
          '</span>';
      return '<div class="tv-row"><div class="tv-chan">' + logo +
        '<b>' + escapeHtml(channel.name) + '</b></div>' +
        '<div class="tv-track">' + blocks + '</div></div>';
    }).join('');
    if (gradeRows) {
      gradeRows.innerHTML = html ||
        '<p class="tv-empty">Sem programação para este dia.</p>';
    }
    var marker = $('#grade-now');
    if (marker) {
      var pct = (now - dayStart) / span * 100;
      marker.style.setProperty('--pct', Math.max(0, Math.min(100, pct)).toFixed(3));
      marker.hidden = pct < 0 || pct > 100;
    }
    var counter = $('#grade-count');
    if (counter) counter.textContent = channels.length + ' canais na grade';
  }

  if (gradeBox) {
    fetch('grade.json?v=' + BUILD).then(function (response) { return response.json(); })
      .then(function (data) {
        gradeData = data || {};
        renderGrade();
      }).catch(function () {
        if (gradeRows) {
          gradeRows.innerHTML = '<p class="tv-empty">Grade indisponível neste momento.</p>';
        }
      });
    on(gradeDays, 'click', function (event) {
      var tab = event.target.closest('.day-tab');
      if (!tab) return;
      gradeDay = tab.dataset.day;
      renderGrade();
    });
  }

  /* ------------------------------------------------------ barras ao vivo */
  function updateLiveBars() {
    var now = Date.now() / 1000;
    $$('[data-live-start]').forEach(function (card) {
      var start = Number(card.getAttribute('data-live-start'));
      var stop = Number(card.getAttribute('data-live-stop'));
      var fill = $('.progress i', card);
      var left = $('[data-live-left]', card);
      if (fill && stop > start) {
        var pct = Math.max(0, Math.min(100, (now - start) / (stop - start) * 100));
        fill.style.setProperty('--p', pct.toFixed(1) + '%');
      }
      if (left && stop > now) {
        var minutes = Math.max(0, Math.round((stop - now) / 60));
        left.textContent = minutes >= 60
          ? 'termina em ' + Math.floor(minutes / 60) + 'h' +
            String(minutes % 60).padStart(2, '0')
          : 'termina em ' + minutes + ' min';
      }
    });
    // badges ao vivo / reprise nos jogos de esporte (atualizado em tempo real,
    // nao no momento da geracao da pagina estatica)
    $$('article.match[data-live-start], article.sport-hero[data-live-start]').forEach(function (art) {
      var start = Number(art.getAttribute('data-live-start'));
      var stop = Number(art.getAttribute('data-live-stop'));
      var isReprise = art.getAttribute('data-reprise') === '1';
      var now = Date.now() / 1000;
      var live = !isReprise && start <= now && now < stop;
      var badge = $('.match-live, .sport-live, .match-reprise, .sport-reprise', art);
      if (badge) badge.remove();
      var thumb = $('.match-thumb', art) || $('.sport-hero-media', art);
      if (!thumb) return;
      if (live) {
        var span = document.createElement('span');
        span.className = art.classList.contains('sport-hero') ? 'sport-live' : 'match-live';
        span.innerHTML = '<i></i>AO VIVO';
        thumb.insertBefore(span, thumb.firstChild);
      } else if (isReprise) {
        var span = document.createElement('span');
        span.className = art.classList.contains('sport-hero') ? 'sport-reprise' : 'match-reprise';
        span.innerHTML = art.classList.contains('sport-hero') ? '<i></i>Reprise' : 'Reprise';
        thumb.insertBefore(span, thumb.firstChild);
      }
    });
  }
  updateLiveBars();
  setInterval(updateLiveBars, 30000);

  /* ------------------------------------------------------------- reveals */
  var revealables = $$('[data-reveal]');
  if (revealables.length && 'IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('revealed');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -60px 0px' });
    revealables.forEach(function (element, index) {
      element.style.transitionDelay = Math.min(index % 8, 7) * 45 + 'ms';
      observer.observe(element);
    });
  } else {
    revealables.forEach(function (element) { element.classList.add('revealed'); });
  }

  /* ------------------------------------------------------------ contadores */
  $$('[data-count]').forEach(function (element) {
    var target = Number(element.getAttribute('data-count')) || 0;
    if (!target || !('IntersectionObserver' in window)) {
      element.textContent = target.toLocaleString('pt-BR');
      return;
    }
    var counter = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        counter.unobserve(entry.target);
        var start = performance.now();
        var duration = 700;
        function tick(now) {
          var progress = Math.min(1, (now - start) / duration);
          var eased = 1 - Math.pow(1 - progress, 3);
          element.textContent = Math.round(target * eased).toLocaleString('pt-BR');
          if (progress < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.4 });
    counter.observe(element);
  });

  /* -------------------------------------------------------------- helpers */
  function escapeHtml(value) {
    // o browser escapa &, < e >; a aspa precisa de entidade para o atributo
    var quote = String.fromCharCode(38, 34, 59);
    var holder = document.createElement('div');
    holder.textContent = String(value === null || value === undefined ? '' : value);
    return holder.innerHTML.split('"').join(quote);
  }

  route();
})();
