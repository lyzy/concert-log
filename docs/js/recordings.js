/* =====================================================================
   recordings.js — full Record Shelf page (all recommended recordings)
   Fetches docs/data/concert.json and renders every recording, regardless
   of its homepage weight. Shares theme + language preferences with app.js.
   ===================================================================== */
(function () {
  "use strict";

  var I18n = window.ConcertI18n;
  var DataI18n = window.ConcertDataI18n || { zh: {} };
  var DATA_URL = "data/concert.json";
  var THEME_KEY = "concert-theme";
  var LANG_KEY = "concert-lang";
  var DEFAULT_THEME = "everforest";
  var dataset = null;

  var APPLE_ICON = '<svg class="rec-apple" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.365 1.43c0 1.14-.42 2.2-1.25 3.02-.84.82-1.93 1.29-3.02 1.2-.11-1.07.4-2.2 1.2-3.01.84-.86 2.1-1.37 3.07-1.21zM20.9 17.2c-.55 1.27-.82 1.84-1.54 2.96-1 1.56-2.42 3.5-4.17 3.51-1.56.02-1.96-1.02-4.08-1.01-2.12.01-2.56 1.03-4.12 1.01-1.75-.02-3.09-1.77-4.09-3.33-2.8-4.36-3.1-9.48-1.37-12.2 1.23-1.94 3.17-3.07 4.99-3.07 1.85 0 3.02 1.02 4.55 1.02 1.49 0 2.4-1.02 4.55-1.02 1.62 0 3.34.89 4.57 2.42-4.02 2.2-3.37 7.94.76 9.71z"/></svg>';

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function td(cat, value) {
    var s = String(value == null ? "" : value);
    if (I18n.getLang() !== "zh") return s;
    var m = (DataI18n.zh || {})[cat];
    return (m && m[s] != null) ? m[s] : s;
  }

  function periodLabel(p) {
    var k = "period." + p;
    var v = I18n.t(k);
    return v === k ? p : v;
  }

  function stars(rating) {
    var pct = Math.max(0, Math.min(5, rating)) / 5 * 100;
    return '<span class="stars" style="--pct:' + pct + '%" title="' + esc(rating) + ' / 5">' +
      '<span class="stars-bg">\u2605\u2605\u2605\u2605\u2605</span>' +
      '<span class="stars-fg">\u2605\u2605\u2605\u2605\u2605</span>' +
      '</span>';
  }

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

  function shelfCover(rec) {
    var initial = String(rec.composer_full || rec.composer || "?").trim().charAt(0).toUpperCase();
    var fallback = '<div class="rec-cover-fallback" aria-hidden="true"><span>' + esc(initial || "?") + '</span></div>';
    if (!rec.cover) return '<div class="rec-cover">' + fallback + '</div>';
    return '<div class="rec-cover"><img class="rec-cover-img" loading="lazy" src="' + esc(rec.cover) +
      '" alt="' + esc(rec.album_title || rec.work_title || "") + '">' + fallback + '</div>';
  }

  function cardHtml(r, i) {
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

  function sortAll(list) {
    return list.slice().sort(function (a, b) {
      var ao = a.order == null ? Infinity : a.order;
      var bo = b.order == null ? Infinity : b.order;
      if (ao !== bo) return ao - bo;
      return (parseInt(a.recording_id, 10) || 0) - (parseInt(b.recording_id, 10) || 0);
    });
  }

  function render() {
    var grid = document.getElementById("allGrid");
    var sub = document.getElementById("recSubtitle");
    if (!grid) return;
    var list = sortAll((dataset && dataset.recordings) || []);
    if (sub) sub.textContent = list.length + " " + I18n.t("shelf.unit");
    if (!list.length) {
      grid.innerHTML = '<p class="muted">' + esc(I18n.t("shelf.allEmpty")) + '</p>';
      return;
    }
    grid.innerHTML = list.map(cardHtml).join("");
    Array.prototype.forEach.call(grid.querySelectorAll(".rec-cover-img"), function (img) {
      img.addEventListener("error", function () { img.style.display = "none"; });
    });
  }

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

  function setDocTitle() {
    document.title = I18n.t("shelf.allTitle") + " \u00b7 " + I18n.t("app.title");
  }

  function initLang() {
    var l = "en";
    try { l = localStorage.getItem(LANG_KEY) || "en"; } catch (e) { /* ignore */ }
    I18n.setLang(l);
    I18n.applyStatic();
    setDocTitle();
    var sel = document.getElementById("langSelect");
    if (sel) sel.value = I18n.getLang();
  }

  function load() {
    fetch(DATA_URL, { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (data) {
        dataset = data;
        render();
      })
      .catch(function (err) {
        var sub = document.getElementById("recSubtitle");
        var grid = document.getElementById("allGrid");
        if (sub) sub.textContent = I18n.t("error.fetch");
        if (grid) {
          grid.innerHTML = '<p class="muted">' + esc(I18n.t("error.fetch") + " (" + err.message + ")") + '</p>';
        }
      });
  }

  initLang();
  initTheme();

  document.getElementById("themeSelect").addEventListener("change", function (e) {
    applyTheme(e.target.value);
  });
  document.getElementById("langSelect").addEventListener("change", function (e) {
    var l = e.target.value;
    try { localStorage.setItem(LANG_KEY, l); } catch (err) { /* ignore */ }
    I18n.setLang(l);
    I18n.applyStatic();
    setDocTitle();
    if (dataset) render();
  });

  load();
})();
