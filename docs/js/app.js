/* =====================================================================
   app.js — frontend renderer
   Fetches the precomputed dataset (docs/data/concert.json, also served
   by the backend) and renders it. Handles theme switching and search.
   ===================================================================== */
(function () {
  "use strict";

  var Charts = window.ConcertCharts;
  var I18n = window.ConcertI18n;
  var DataI18n = window.ConcertDataI18n || { zh: {} };
  var esc = Charts.esc;
  var DATA_URL = "data/concert.json";
  var THEME_KEY = "concert-theme";
  var LANG_KEY = "concert-lang";
  var DEFAULT_THEME = "everforest";

  var fullDataset = null;
  var includeWorld = true;
  var INCLUDE_WORLD_KEY = "concert-include-world";
  var concertById = {};
  var sort = { key: "date", dir: "desc" };
  var filterType = "";
  var showEncores = true;
  var ENCORE_KEY = "concert-show-encores";
  var composerOpera = true;
  var COMPOSER_OPERA_KEY = "concert-composer-opera";

  var FILTERS = [
    { type: "", label: "filter.all" },
    { type: "Concert", label: "filter.concerts" },
    { type: "Opera", label: "filter.operas" },
    { type: "Ballet", label: "filter.ballets" },
    { type: "World", label: "filter.world" }
  ];

  var STAT_KEYS = {
    "Events": "stat.events",
    "Pieces heard": "stat.pieces",
    "Avg rating": "stat.avgRating",
    "Composers": "stat.composers",
    "Unique works": "stat.works",
    "Orchestras": "stat.orchestras",
    "Years": "stat.years"
  };

  var BADGE_KEYS = { "Opera": "badge.opera", "Ballet": "badge.ballet", "World": "badge.world", "Encore": "badge.encore" };

  // The switches scope the statistics; All Pieces always uses fullDataset.
  function statsView() {
    if (!fullDataset) return null;
    var v = fullDataset.views;
    if (!v) return fullDataset;
    var key = includeWorld
      ? (composerOpera ? "all" : "noOpera")
      : (composerOpera ? "noWorld" : "none");
    return v[key] || fullDataset;
  }

  // ---------------------------------------------------------------- theme
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    var sel = document.getElementById("themeSelect");
    if (sel && sel.value !== theme) sel.value = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* ignore */ }
  }

  function initTheme() {
    var theme = DEFAULT_THEME;
    try { theme = localStorage.getItem(THEME_KEY) || DEFAULT_THEME; } catch (e) { /* ignore */ }
    var sel = document.getElementById("themeSelect");
    if (sel && !Array.prototype.some.call(sel.options, function (o) { return o.value === theme; })) {
      theme = DEFAULT_THEME;
    }
    applyTheme(theme);
  }

  // --------------------------------------------------------------- render
  function renderSubtitle() {
    var v = statsView();
    if (!v) return;
    var c = v.counts;
    var r = v.dateRange;
    var range = r ? (" \u00b7 " + r.from + " \u2192 " + r.to) : "";
    document.getElementById("subtitle").textContent =
      c.events + " " + I18n.t("unit.events") + " \u00b7 " + c.programmes + " " + I18n.t("unit.pieces") + range;
  }

  function renderFilters() {
    if (!fullDataset) return;
    var counts = fullDataset.byType || {};
    var el = document.getElementById("filters");
    el.innerHTML = FILTERS.map(function (f) {
      var n = f.type === "" ? fullDataset.counts.events : (counts[f.type] || 0);
      var cls = "filter" + (f.type === filterType ? " active" : "") + (n === 0 && f.type !== "" ? " empty" : "");
      return '<button class="' + cls + '" data-type="' + f.type + '" type="button">' +
        esc(I18n.t(f.label)) + ' <span class="count">' + n + '</span></button>';
    }).join("");
    Array.prototype.forEach.call(el.querySelectorAll("button"), function (b) {
      b.addEventListener("click", function () {
        filterType = b.getAttribute("data-type");
        renderFilters();
        renderTable(document.getElementById("search").value);
      });
    });
  }

  function renderStats() {
    var v = statsView();
    if (!v) return;
    document.getElementById("stats").innerHTML = v.stats.map(function (s) {
      var label = STAT_KEYS[s.label] ? I18n.t(STAT_KEYS[s.label]) : s.label;
      return '<div class="stat"><div class="n">' + esc(s.value) + '</div><div class="l">' + esc(label) + '</div></div>';
    }).join("");
  }

  function periodLabel(p) {
    var k = "period." + p;
    var v = I18n.t(k);
    return v === k ? p : v;
  }

  function localizePeriods(arr) {
    return (arr || []).map(function (d) {
      return { label: periodLabel(d.label), raw: d.label, value: d.value, count: d.count };
    });
  }

  function localizeBy(arr, cat) {
    return (arr || []).map(function (d) {
      return { label: td(cat, d.label), raw: d.label, value: d.value, count: d.count };
    });
  }

  var CHART_DEFS = {
    composer: { el: "chartComposer", title: "chart.composers", color: "var(--chart-2)", max: null },
    conductor: { el: "chartConductor", title: "chart.conductors", color: "var(--chart-3)", max: null },
    composerRating: { el: "chartComposerRating", title: "chart.composerRating", color: "var(--chart-6)", max: 5 }
  };
  var chartData = {};
  var repeatedData = [];
  var activeChart = null;
  var lastChartFocused = null;

  function renderPreviewChart(name) {
    var def = CHART_DEFS[name];
    var el = document.getElementById(def.el);
    if (!el) return;
    var data = chartData[name] || [];
    if (!data.length) {
      el.innerHTML = Charts.hBar(data, def.color, 8, def.max);
      return;
    }
    el.innerHTML = '<div class="chart-preview" role="button" tabindex="0" aria-label="' +
      esc(I18n.t(def.title) + " \u2014 " + I18n.t("chart.expand")) + '">' +
      Charts.hBar(data, def.color, 8, def.max) +
      '<div class="chart-expand-hint">' + esc(I18n.t("chart.expand")) + ' <span aria-hidden="true">\u2197</span></div>' +
      '</div>';
    var box = el.querySelector(".chart-preview");
    if (!box) return;
    var open = function () { openChart(name); };
    box.addEventListener("click", open);
    box.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open();
      }
    });
  }

  function renderComposerRating() {
    var v = statsView();
    if (!v) return;
    chartData.composerRating = localizeBy(v.charts.byComposerRating || [], "composers");
    renderPreviewChart("composerRating");
  }

  function renderCharts() {
    var v = statsView();
    if (!v) return;
    var ch = v.charts;
    chartData.composer = localizeBy(ch.byComposer || [], "composers");
    chartData.conductor = localizeBy(ch.byConductor || [], "conductors");
    document.getElementById("chartPeriodRating").innerHTML = Charts.hBar(localizePeriods(ch.byPeriodRating), "var(--chart-1)", 0, 5);
    document.getElementById("chartPeriod").innerHTML = Charts.donut(localizePeriods(ch.byPeriod));
    renderPreviewChart("composer");
    renderComposerRating();
    renderPreviewChart("conductor");
    document.getElementById("chartVenue").innerHTML = Charts.hBar(localizeBy(ch.byVenue, "venues"), "var(--chart-4)", 8);
    document.getElementById("chartRating").innerHTML = Charts.vBar(ch.byRating, "var(--chart-5)");
  }

  function renderChartModal() {
    if (!activeChart) return;
    var title = document.getElementById("chartModalTitle");
    var body = document.getElementById("chartModalBody");
    var search = document.getElementById("chartModalSearch");
    if (!title || !body) return;
    var q = search ? String(search.value || "").trim().toLowerCase() : "";

    if (activeChart === "repeat") {
      var all = repeatedData || [];
      var shown = q ? all.filter(function (w) {
        var parts = w.title.split(" \u2014 ");
        var hay = [
          w.title,
          td("works", parts[1] || w.title),
          td("composers", parts[0] || ""),
          w.count
        ].concat((w.performances || []).map(function (p) {
          return p.date + " " + (p.conductor || "") + " " + td("conductors", p.conductor || "");
        })).join(" ").toLowerCase();
        return hay.indexOf(q) !== -1;
      }) : all;
      title.textContent = I18n.t("chart.repeated") + " (" + (q ? shown.length + " / " + all.length : all.length) + ")";
      if (!all.length) {
        body.innerHTML = '<p class="muted">' + esc(I18n.t("repeat.empty")) + '</p>';
        return;
      }
      if (!shown.length) {
        body.innerHTML = '<p class="muted">' + esc(I18n.t("chart.noMatches")) + '</p>';
        return;
      }
      body.innerHTML = repeatListHtml(shown);
      body.scrollTop = 0;
      return;
    }

    var def = CHART_DEFS[activeChart];
    var data = chartData[activeChart] || [];
    if (!def) return;
    var rows = q ? data.filter(function (d) {
      return (String(d.label || "") + " " + String(d.raw || "")).toLowerCase().indexOf(q) !== -1;
    }) : data;
    title.textContent = I18n.t(def.title) + " (" + (q ? rows.length + " / " + data.length : data.length) + ")";
    if (!data.length) {
      body.innerHTML = '<p class="muted">' + esc(I18n.t("chart.noData")) + '</p>';
      return;
    }
    if (!rows.length) {
      body.innerHTML = '<p class="muted">' + esc(I18n.t("chart.noMatches")) + '</p>';
      return;
    }
    var max = def.max;
    if (!max) {
      max = data.reduce(function (m, d) { return Math.max(m, d.value); }, 0) || 1;
    }
    body.innerHTML = Charts.hBar(rows, def.color, 0, max);
    body.scrollTop = 0;
  }

  function openChart(name) {
    var def = CHART_DEFS[name];
    if (!def) return;
    var modal = document.getElementById("chartModal");
    var search = document.getElementById("chartModalSearch");
    if (!modal || !search) return;
    activeChart = name;
    search.value = "";
    search.hidden = !(chartData[name] || []).length;
    renderChartModal();
    lastChartFocused = document.activeElement;
    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    if (search.hidden) document.getElementById("chartModalClose").focus();
    else search.focus();
  }

  function openRepeat() {
    var modal = document.getElementById("chartModal");
    var search = document.getElementById("chartModalSearch");
    if (!modal || !search) return;
    activeChart = "repeat";
    search.value = "";
    search.hidden = !repeatedData.length;
    renderChartModal();
    lastChartFocused = document.activeElement;
    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    if (search.hidden) document.getElementById("chartModalClose").focus();
    else search.focus();
  }

  function closeChart() {
    var modal = document.getElementById("chartModal");
    if (!modal) return;
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
    if (!activeDetailId) document.body.classList.remove("modal-open");
    activeChart = null;
    if (lastChartFocused && lastChartFocused.focus) lastChartFocused.focus();
    lastChartFocused = null;
  }

  function repeatListHtml(list) {
    return '<ul class="repeat-list">' + (list || []).map(function (w) {
      var parts = w.title.split(" \u2014 ");
      var related = (w.performances || []).map(function (p) {
        return p.date + (p.conductor ? " \u00b7 " + td("conductors", p.conductor) : "");
      }).join(" | ");
      return '<li><div class="work"><b>' + esc(td("works", parts[1] || w.title)) + '</b>' +
             '<span>' + esc(td("composers", parts[0] || "")) + '</span>' +
             '<span>' + esc(related) + '</span></div>' +
             '<span class="badge">' + esc(w.count) + '\u00d7</span></li>';
    }).join("") + '</ul>';
  }

  function renderRepeated() {
    var v = statsView();
    if (!v) return;
    var repeated = v.repeatedWorks || [];
    repeatedData = repeated;
    var el = document.getElementById("repeat");
    if (!repeated.length) {
      el.innerHTML = '<p class="muted">' + esc(I18n.t("repeat.empty")) + '</p>';
      return;
    }
    el.innerHTML = '<div class="chart-preview repeat-preview" role="button" tabindex="0" aria-label="' +
      esc(I18n.t("chart.repeated") + " \u2014 " + I18n.t("chart.expand")) + '">' +
      repeatListHtml(repeated.slice(0, 3)) +
      '<div class="chart-expand-hint">' + esc(I18n.t("chart.expand")) + ' <span aria-hidden="true">\u2197</span></div>' +
      '</div>';
    var box = el.querySelector(".chart-preview");
    if (!box) return;
    var open = function () { openRepeat(); };
    box.addEventListener("click", open);
    box.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open();
      }
    });
  }

  var APPLE_ICON = '<svg class="rec-apple" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.365 1.43c0 1.14-.42 2.2-1.25 3.02-.84.82-1.93 1.29-3.02 1.2-.11-1.07.4-2.2 1.2-3.01.84-.86 2.1-1.37 3.07-1.21zM20.9 17.2c-.55 1.27-.82 1.84-1.54 2.96-1 1.56-2.42 3.5-4.17 3.51-1.56.02-1.96-1.02-4.08-1.01-2.12.01-2.56 1.03-4.12 1.01-1.75-.02-3.09-1.77-4.09-3.33-2.8-4.36-3.1-9.48-1.37-12.2 1.23-1.94 3.17-3.07 4.99-3.07 1.85 0 3.02 1.02 4.55 1.02 1.49 0 2.4-1.02 4.55-1.02 1.62 0 3.34.89 4.57 2.42-4.02 2.2-3.37 7.94.76 9.71z"/></svg>';

  function shelfCover(rec) {
    var initial = String(rec.composer_full || rec.composer || "?").trim().charAt(0).toUpperCase();
    var fallback = '<div class="rec-cover-fallback" aria-hidden="true"><span>' + esc(initial || "?") + '</span></div>';
    if (!rec.cover) return '<div class="rec-cover">' + fallback + '</div>';
    return '<div class="rec-cover"><img class="rec-cover-img" loading="lazy" src="' + esc(rec.cover) +
      '" alt="' + esc(rec.album_title || rec.work_title || "") + '">' + fallback + '</div>';
  }

  function shelfWeight(r) {
    var w = parseFloat(r.weight);
    return isNaN(w) ? 1 : w;
  }

  function shelfCardHtml(r, i) {
    var pick = Number(r.order) === 1;
    var order = r.order == null ? (i + 1) : r.order;
    var orderLabel = order < 10 ? "0" + order : String(order);
    var period = r.period ? '<span class="pill">' + esc(periodLabel(r.period)) + '</span>' : "";
    var note = String(r.note || "").trim() ? '<div class="rec-note">' + reviewHtml(r.note) + '</div>' : "";
    var heard = "";
    if (r.heard_count > 0) {
      heard = '<span class="rec-heard">' + esc(I18n.t("shelf.heard")) + ' ' + esc(r.heard_count) + '\u00d7';
      if (r.best_rating != null) {
        heard += ' \u00b7 ' + esc(I18n.t("shelf.best")) + ' ' + stars(r.best_rating);
      }
      heard += '</span>';
    }
    var album = String(r.album_title || "").trim();
    var perf = [r.album_artist, r.album_year]
      .filter(function (x) { return String(x || "").trim(); })
      .map(function (x) { return esc(x); })
      .join(" \u00b7 ");
    var url = /^https:\/\//i.test(String(r.apple_music_url || "")) ? r.apple_music_url : "#";
    return '<article class="rec-card' + (pick ? ' rec-pick' : '') + '">' +
      shelfCover(r) +
      '<div class="rec-body">' +
        '<div class="rec-top"><span class="rec-order">' + esc(orderLabel) + '</span>' + period +
          (pick ? '<span class="rec-pick-badge">' + esc(I18n.t("shelf.pick")) + '</span>' : '') +
        '</div>' +
        '<h3 class="rec-work">' + esc(td("works", r.work_title)) + '</h3>' +
        '<div class="rec-composer">' + esc(td("composers", r.composer_full || r.composer)) + '</div>' +
        (album ? '<div class="rec-album">' + esc(album) + '</div>' : '') +
        (perf ? '<div class="rec-perf">' + perf + '</div>' : '') +
        note +
        '<div class="rec-foot">' + heard +
          '<a class="rec-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' +
            APPLE_ICON + '<span>' + esc(I18n.t("shelf.listen")) + '</span><span aria-hidden="true">\u2197</span>' +
          '</a>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function updateShelfNav() {
    var grid = document.getElementById("recordingsGrid");
    var prev = document.getElementById("shelfPrev");
    var next = document.getElementById("shelfNext");
    if (!grid || !prev || !next) return;
    var overflow = grid.scrollWidth > grid.clientWidth + 2;
    prev.hidden = !overflow;
    next.hidden = !overflow;
    if (!overflow) return;
    var max = grid.scrollWidth - grid.clientWidth;
    prev.disabled = grid.scrollLeft <= 4;
    next.disabled = grid.scrollLeft >= max - 4;
  }

  function scrollShelf(dir) {
    var grid = document.getElementById("recordingsGrid");
    if (!grid) return;
    var card = grid.querySelector(".rec-card");
    var step = card ? card.getBoundingClientRect().width + 16 : Math.max(grid.clientWidth * 0.8, 200);
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (grid.scrollBy) grid.scrollBy({ left: dir * step, behavior: reduce ? "auto" : "smooth" });
    else grid.scrollLeft += dir * step;
  }

  function renderShelf() {
    var section = document.getElementById("recordingsSection");
    var grid = document.getElementById("recordingsGrid");
    if (!section || !grid) return;
    var all = (fullDataset && fullDataset.recordings) || [];
    var visible = all.filter(function (r) { return shelfWeight(r) > 0; });
    visible.sort(function (a, b) {
      var ao = a.order == null ? Infinity : a.order;
      var bo = b.order == null ? Infinity : b.order;
      if (ao !== bo) return ao - bo;
      return (parseInt(a.recording_id, 10) || 0) - (parseInt(b.recording_id, 10) || 0);
    });
    var allText = document.getElementById("shelfAllText");
    if (allText) allText.textContent = I18n.t("shelf.viewAll") + " (" + all.length + ")";
    if (!visible.length) {
      section.hidden = true;
      grid.innerHTML = "";
      return;
    }
    section.hidden = false;
    grid.innerHTML = visible.map(shelfCardHtml).join("");
    Array.prototype.forEach.call(grid.querySelectorAll(".rec-cover-img"), function (img) {
      img.addEventListener("error", function () { img.style.display = "none"; });
    });
    grid.scrollLeft = 0;
    var prev = document.getElementById("shelfPrev");
    var next = document.getElementById("shelfNext");
    if (prev) {
      prev.setAttribute("aria-label", I18n.t("shelf.prev"));
      prev.title = I18n.t("shelf.prev");
    }
    if (next) {
      next.setAttribute("aria-label", I18n.t("shelf.next"));
      next.title = I18n.t("shelf.next");
    }
    updateShelfNav();
    if (window.requestAnimationFrame) window.requestAnimationFrame(updateShelfNav);
  }

  function stars(rating) {
    var pct = Math.max(0, Math.min(5, rating)) / 5 * 100;
    return '<span class="stars" style="--pct:' + pct + '%" title="' + esc(rating) + ' / 5">' +
      '<span class="stars-bg">\u2605\u2605\u2605\u2605\u2605</span>' +
      '<span class="stars-fg">\u2605\u2605\u2605\u2605\u2605</span>' +
      '</span>';
  }

  function ratingCell(v) {
    if (v == null) return '<span class="muted">\u2014</span>';
    return '<span class="rating-cell">' + stars(v) +
      '<span class="rating-num">' + esc(v) + '</span></span>';
  }

  function isEncore(p) {
    return !!p.encore;
  }

  function td(cat, value) {
    var s = String(value == null ? "" : value);
    if (I18n.getLang() !== "zh") return s;
    var m = (DataI18n.zh || {})[cat];
    return (m && m[s] != null) ? m[s] : s;
  }

  function badgeLabel(v) {
    return BADGE_KEYS[v] ? I18n.t(BADGE_KEYS[v]) : v;
  }

  function workBadge(p, c) {
    var parts = [];
    // Per-piece tag wins; otherwise show the event type for non-Concert events.
    var t = String(p.tag || "").trim();
    if (!t && c.event_type && c.event_type !== "Concert") t = c.event_type;
    if (t) parts.push('<span class="type-badge">' + esc(badgeLabel(t)) + '</span>');
    if (p.weight != null && p.weight < 1) {
      parts.push('<span class="type-badge weight-badge" title="' + esc(I18n.t("row.weight")) + '">\u00d7' + esc(p.weight) + '</span>');
    }
    if (isEncore(p)) parts.push('<span class="type-badge encore-badge">' + esc(I18n.t("badge.encore")) + '</span>');
    return parts.length ? " " + parts.join(" ") : "";
  }

  function compareRows(a, b) {
    if (sort.key === "composer") {
      // `composer` is the surname field; `composer_full` breaks ties.
      var an = a.p.composer || a.p.composer_full || "";
      var bn = b.p.composer || b.p.composer_full || "";
      var dc = an.localeCompare(bn);
      if (dc) return sort.dir === "asc" ? dc : -dc;
      var df = (a.p.composer_full || "").localeCompare(b.p.composer_full || "");
      if (df) return sort.dir === "asc" ? df : -df;
      var dtc = (a.c.date || "").localeCompare(b.c.date || "");
      if (dtc) return dtc;
      return (+a.p.piece_order || 0) - (+b.p.piece_order || 0);
    }
    if (sort.key === "rating") {
      var ra = a.p.rating, rb = b.p.rating;
      if (ra == null && rb == null) return (b.c.date || "").localeCompare(a.c.date || "");
      if (ra == null) return 1;
      if (rb == null) return -1;
      var d = ra - rb;
      if (d) return sort.dir === "asc" ? d : -d;
      return (b.c.date || "").localeCompare(a.c.date || "");
    }
    var dd = (a.c.date || "").localeCompare(b.c.date || "");
    if (dd) return sort.dir === "asc" ? dd : -dd;
    // same date: group by event, then follow piece_order (true performance order,
    // so encores stay where they happened instead of being pushed to the end)
    var ca = +a.c.concert_id || 0, cb = +b.c.concert_id || 0;
    if (ca !== cb) return ca - cb;
    return (+a.p.piece_order || 0) - (+b.p.piece_order || 0);
  }

  function renderTable(query) {
    if (!fullDataset) return;
    var q = (query || "").trim().toLowerCase();
    var rows = fullDataset.programmes.map(function (p) {
      return { p: p, c: concertById[p.concert_id] || {} };
    }).filter(function (r) {
      if (!showEncores && isEncore(r.p)) return false;
      if (filterType && (r.c.event_type || "Concert") !== filterType) return false;
      if (!q) return true;
      var hay = [r.p.composer, r.p.composer_full, r.p.work_title, r.p.opus, r.p.period,
                 r.p.conductor, r.p.soloists, r.p.performers, r.p.rating, r.p.tag, r.p.section,
                 r.c.event_type, r.c.orchestra, r.c.city, r.c.date,
                 td("composers", r.p.composer_full || r.p.composer),
                 td("works", r.p.work_title),
                 td("conductors", r.p.conductor || r.c.conductor || ""),
                 td("soloists", r.p.soloists || ""),
                 td("orchestras", r.c.orchestra || "")].join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    }).sort(compareRows);

    var html = rows.map(function (r) {
      var p = r.p, c = r.c;
      var rowCls = isEncore(p) ? ' class="encore-row"' : "";
      var reviewMark = (c.review && String(c.review).trim())
        ? '<span class="review-mark" title="' + esc(I18n.t("row.hasReview")) + '">\u270e</span>'
        : "";
      return '<tr data-concert-id="' + esc(c.concert_id) + '"' + rowCls + ' tabindex="0">' +
        "<td>" + esc(c.date || "") + reviewMark + "</td>" +
        "<td>" + esc(td("composers", p.composer_full || p.composer)) + "</td>" +
        "<td>" + esc(td("works", p.work_title)) + workBadge(p, c) + "</td>" +
        "<td>" + esc(p.opus || "") + "</td>" +
        "<td>" + (p.period ? '<span class="pill">' + esc(periodLabel(p.period)) + '</span>' : "") + "</td>" +
        "<td>" + esc(td("conductors", p.conductor || c.conductor || "")) + "</td>" +
        "<td>" + esc(td("soloists", p.soloists || "")) + "</td>" +
        "<td>" + esc(td("orchestras", c.orchestra || "")) + "</td>" +
        "<td>" + ratingCell(p.rating) + "</td>" +
        "</tr>";
    });
    document.getElementById("tbody").innerHTML = html.join("");
  }

  var activeDetailId = null;
  var lastFocused = null;

  function detailRow(label, value) {
    if (!value) return "";
    return "<dt>" + esc(label) + "</dt><dd>" + esc(value) + "</dd>";
  }

  // Reviews are Markdown; fall back to one <p> per line if the renderer is
  // unavailable.
  function reviewHtml(text) {
    var s = String(text == null ? "" : text).replace(/\r\n?/g, "\n").trim();
    if (!s) return "";
    if (window.ConcertMarkdown && window.ConcertMarkdown.render) {
      return window.ConcertMarkdown.render(s);
    }
    return s.split(/\n+/).map(function (para) {
      return '<p class="detail-review-p">' + esc(para.trim()) + "</p>";
    }).join("");
  }

  function openDetail(id) {
    var c = concertById[id];
    if (!c || !fullDataset) return;
    var pieces = fullDataset.programmes
      .filter(function (p) { return p.concert_id === id; })
      .slice()
      .sort(function (a, b) { return (+a.piece_order || 0) - (+b.piece_order || 0); });

    var html = '<div class="detail-head"><span class="detail-date">' + esc(c.date || "") + "</span>";
    if (c.event_type && c.event_type !== "Concert") {
      html += ' <span class="type-badge">' + esc(badgeLabel(c.event_type)) + "</span>";
    }
    html += "</div>";
    html += '<dl class="detail-meta">';
    html += detailRow(I18n.t("detail.venue"), td("venues", c.venue_display || c.venue));
    html += detailRow(I18n.t("detail.city"), c.city);
    html += detailRow(I18n.t("detail.orchestra"), td("orchestras", c.orchestra));
    html += detailRow(I18n.t("detail.conductor"), td("conductors", c.conductor));
    html += detailRow(I18n.t("detail.soloists"), td("soloists", c.soloists));
    html += "</dl>";
    html += '<h3 class="detail-h">' + esc(I18n.t("detail.programme")) + "</h3>";
    if (pieces.length) {
      html += '<ul class="detail-pieces">' + pieces.map(function (p) {
        var line = '<li><span class="dp-work">' + esc(td("works", p.work_title));
        if (p.encore) line += ' <span class="type-badge encore-badge">' + esc(I18n.t("badge.encore")) + "</span>";
        if (p.weight != null && p.weight < 1) line += ' <span class="type-badge weight-badge" title="' + esc(I18n.t("row.weight")) + '">\u00d7' + esc(p.weight) + "</span>";
        line += "</span>";
        line += '<span class="dp-comp">' + esc(td("composers", p.composer_full || p.composer)) + "</span>";
        if (p.soloists) line += '<span class="dp-solo">' + esc(td("soloists", p.soloists)) + "</span>";
        if (p.rating != null) line += '<span class="dp-rating">' + stars(p.rating) + "</span>";
        if (p.notes) line += '<span class="dp-notes">' + esc(p.notes) + "</span>";
        return line + "</li>";
      }).join("") + "</ul>";
    } else {
      html += '<p class="muted">' + esc(I18n.t("detail.noPieces")) + "</p>";
    }
    html += '<h3 class="detail-h">' + esc(I18n.t("detail.review")) + "</h3>";
    if (c.review) {
      html += '<div class="detail-review">' + reviewHtml(c.review) + "</div>";
    } else {
      html += '<p class="muted">' + esc(I18n.t("detail.noReview")) + "</p>";
    }
    document.getElementById("detailBody").innerHTML = html;
    activeDetailId = id;
    lastFocused = document.activeElement;
    var modal = document.getElementById("detailModal");
    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    document.getElementById("detailClose").focus();
  }

  function closeDetail() {
    var modal = document.getElementById("detailModal");
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
    activeDetailId = null;
    if (lastFocused && lastFocused.focus) lastFocused.focus();
    lastFocused = null;
  }

  function renderAll() {
    if (!fullDataset) return;
    concertById = {};
    fullDataset.concerts.forEach(function (c) { concertById[c.concert_id] = c; });
    renderSubtitle();
    renderStats();
    renderFilters();
    renderCharts();
    renderRepeated();
    renderShelf();
    renderTable(document.getElementById("search").value || "");
    revealCards();
  }

  // ------------------------------------------------------- reveal on scroll
  var observer = null;
  function revealCards() {
    var els = document.querySelectorAll(".reveal:not(.in)");
    if (!("IntersectionObserver" in window)) {
      els.forEach(function (el) { el.classList.add("in"); });
      return;
    }
    if (!observer) {
      observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            observer.unobserve(entry.target);
          }
        });
      }, { rootMargin: "0px 0px -40px 0px", threshold: 0.05 });
    }
    els.forEach(function (el) { observer.observe(el); });
  }

  // ---------------------------------------------------------- data loading
  function showError(msg) {
    document.getElementById("subtitle").textContent = I18n.t("error.noData");
    document.getElementById("overlayMsg").textContent = msg;
    document.getElementById("overlay").classList.add("show");
  }

  function load() {
    document.getElementById("overlay").classList.remove("show");
    fetch(DATA_URL, { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (data) {
        fullDataset = data;
        renderAll();
      })
      .catch(function (err) {
        showError(I18n.t("error.fetch") + " (" + err.message + ")");
      });
  }

  // ------------------------------------------------------------- wire up
  function initEncores() {
    try {
      var v = localStorage.getItem(ENCORE_KEY);
      if (v !== null) showEncores = v === "1";
    } catch (e) { /* ignore */ }
    var cb = document.getElementById("showEncores");
    if (cb) cb.checked = showEncores;
  }

  function initComposerOpera() {
    try {
      var v = localStorage.getItem(COMPOSER_OPERA_KEY);
      if (v !== null) composerOpera = v === "1";
    } catch (e) { /* ignore */ }
    var cb = document.getElementById("composerOpera");
    if (cb) cb.checked = composerOpera;
  }

  function initIncludeWorld() {
    try {
      var v = localStorage.getItem(INCLUDE_WORLD_KEY);
      if (v !== null) includeWorld = v === "1";
    } catch (e) { /* ignore */ }
    var cb = document.getElementById("includeWorld");
    if (cb) cb.checked = includeWorld;
  }

  function renderScopedStats() {
    if (!fullDataset) return;
    renderSubtitle();
    renderStats();
    renderCharts();
    renderRepeated();
  }

  function initLang() {
    var l = "en";
    try { l = localStorage.getItem(LANG_KEY) || "en"; } catch (e) { /* ignore */ }
    I18n.setLang(l);
    I18n.applyStatic();
    var sel = document.getElementById("langSelect");
    if (sel) sel.value = I18n.getLang();
  }

  initLang();
  initTheme();
  initEncores();
  initComposerOpera();
  initIncludeWorld();

  document.getElementById("themeSelect").addEventListener("change", function (e) {
    applyTheme(e.target.value);
  });
  document.getElementById("langSelect").addEventListener("change", function (e) {
    var l = e.target.value;
    try { localStorage.setItem(LANG_KEY, l); } catch (err) { /* ignore */ }
    I18n.setLang(l);
    I18n.applyStatic();
    if (fullDataset) renderAll();
    if (activeDetailId) openDetail(activeDetailId);
  });

  document.getElementById("reloadBtn").addEventListener("click", load);
  document.getElementById("retryBtn").addEventListener("click", load);
  var shelfGrid = document.getElementById("recordingsGrid");
  if (shelfGrid) shelfGrid.addEventListener("scroll", updateShelfNav);
  var shelfPrev = document.getElementById("shelfPrev");
  if (shelfPrev) shelfPrev.addEventListener("click", function () { scrollShelf(-1); });
  var shelfNext = document.getElementById("shelfNext");
  if (shelfNext) shelfNext.addEventListener("click", function () { scrollShelf(1); });
  window.addEventListener("resize", function () {
    if (fullDataset) updateShelfNav();
  });
  document.getElementById("search").addEventListener("input", function (e) {
    if (fullDataset) renderTable(e.target.value);
  });
  document.getElementById("showEncores").addEventListener("change", function (e) {
    showEncores = e.target.checked;
    try { localStorage.setItem(ENCORE_KEY, showEncores ? "1" : "0"); } catch (err) { /* ignore */ }
    if (fullDataset) renderTable(document.getElementById("search").value);
  });
  document.getElementById("composerOpera").addEventListener("change", function (e) {
    composerOpera = e.target.checked;
    try { localStorage.setItem(COMPOSER_OPERA_KEY, composerOpera ? "1" : "0"); } catch (err) { /* ignore */ }
    renderScopedStats();
  });
  document.getElementById("includeWorld").addEventListener("change", function (e) {
    includeWorld = e.target.checked;
    try { localStorage.setItem(INCLUDE_WORLD_KEY, includeWorld ? "1" : "0"); } catch (err) { /* ignore */ }
    renderScopedStats();
  });

  // row click -> event detail
  var tbody = document.getElementById("tbody");
  tbody.addEventListener("click", function (e) {
    var tr = e.target.closest ? e.target.closest("tr[data-concert-id]") : null;
    if (tr) openDetail(tr.getAttribute("data-concert-id"));
  });
  tbody.addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    var tr = e.target.closest ? e.target.closest("tr[data-concert-id]") : null;
    if (tr) { e.preventDefault(); openDetail(tr.getAttribute("data-concert-id")); }
  });
  document.getElementById("detailClose").addEventListener("click", closeDetail);
  var detailBackdrop = document.querySelector("#detailModal .modal-backdrop");
  if (detailBackdrop) detailBackdrop.addEventListener("click", closeDetail);
  document.getElementById("chartModalClose").addEventListener("click", closeChart);
  var chartBackdrop = document.querySelector("#chartModal .modal-backdrop");
  if (chartBackdrop) chartBackdrop.addEventListener("click", closeChart);
  var chartSearch = document.getElementById("chartModalSearch");
  if (chartSearch) chartSearch.addEventListener("input", function () {
    if (activeChart) renderChartModal();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && activeDetailId) closeDetail();
    else if (e.key === "Escape" && activeChart) closeChart();
  });

  // sortable column headers
  function applySortClasses() {
    Array.prototype.forEach.call(document.querySelectorAll("th[data-sort]"), function (th) {
      th.classList.remove("sorted-asc", "sorted-desc");
      if (th.getAttribute("data-sort") === sort.key) {
        th.classList.add(sort.dir === "asc" ? "sorted-asc" : "sorted-desc");
      }
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll("th[data-sort]"), function (th) {
    th.addEventListener("click", function () {
      var key = th.getAttribute("data-sort");
      if (sort.key === key) {
        sort.dir = sort.dir === "asc" ? "desc" : "asc";
      } else {
        sort.key = key;
        sort.dir = key === "rating" ? "desc" : "asc";
      }
      applySortClasses();
      renderTable(document.getElementById("search").value);
    });
  });
  applySortClasses();

  load();
})();
