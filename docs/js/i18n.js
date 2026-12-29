/* =====================================================================
   i18n.js — EN / 中文 UI strings
   Only the interface is translated; data (composers, works, venues,
   conductors, notes) stays exactly as recorded in the CSVs.
   ===================================================================== */
window.ConcertI18n = (function () {
  "use strict";

  var DICT = {
    en: {
      "app.title": "Concert Record",
      "theme.label": "Theme",
      "lang.label": "Language",
      "btn.reload": "Reload data",
      "title.reload": "Re-fetch the dataset",
      "title.includeOpera": "Include opera works in the statistics",
      "title.encores": "Show or hide encore pieces",
      "title.includeWorld": "Include world-music events in the statistics",
      "sub.loading": "Loading data\u2026",
      "view.label": "Statistics",
      "unit.events": "events",
      "unit.pieces": "pieces",

      "chart.composers": "Most-Heard Composers",
      "chart.conductors": "Concerts by Conductor",
      "chart.periodRating": "Average Rating by Period",
      "chart.period": "Pieces by Period",
      "chart.composerRating": "Average Rating by Composer",
      "chart.ratings": "Ratings",
      "chart.venues": "Venues",
      "chart.repeated": "Repeated Works",
      "chart.allPieces": "All Pieces",
      "chart.weightedNote": "Excerpts & encores count \u00d70.1",
      "chart.noData": "No data.",
      "chart.expand": "Click to enlarge",
      "chart.repeatedNote": "Counted by piece weight",
      "chart.searchPlaceholder": "Filter by name\u2026",
      "chart.noMatches": "No matching entries.",
      "repeat.empty": "No work heard more than once yet.",

      "stat.events": "Events",
      "stat.pieces": "Pieces heard",
      "stat.avgRating": "Avg rating",
      "stat.composers": "Composers",
      "stat.works": "Unique works",
      "stat.orchestras": "Orchestras",
      "stat.years": "Years",

      "filter.all": "All",
      "filter.concerts": "Concerts",
      "filter.operas": "Operas",
      "filter.ballets": "Ballets",
      "filter.world": "World",

      "badge.opera": "Opera",
      "badge.ballet": "Ballet",
      "badge.world": "World",
      "badge.encore": "Encore",

      "toggle.includeOpera": "Include opera",
      "toggle.encores": "Encores",
      "toggle.includeWorld": "Include world music",

      "th.date": "Date",
      "th.composer": "Composer",
      "th.work": "Work",
      "th.opus": "Opus",
      "th.period": "Period",
      "th.conductor": "Conductor",
      "th.soloists": "Soloists",
      "th.orchestra": "Orchestra",
      "th.rating": "Rating",

      "search.placeholder": "Filter by composer, work, conductor, orchestra, period\u2026",
      "sort.hint": "Click <b>Date</b>, <b>Composer</b> or <b>Rating</b> to sort \u00b7 click a row for details",

      "period.Classical": "Classical",
      "period.Romantic": "Romantic",
      "period.Post-Romantic": "Post-Romantic",
      "period.20th Century": "20th Century",
      "period.Contemporary": "Contemporary",
      "period.World": "World",

      "shelf.title": "Record Shelf",
      "shelf.intro": "Works I've heard live, paired with the recording I keep returning to.",
      "shelf.pick": "My Pick",
      "shelf.heard": "Heard live",
      "shelf.best": "Best live",
      "shelf.listen": "Apple Music",
      "shelf.viewAll": "View all recordings",
      "shelf.prev": "Scroll records left",
      "shelf.next": "Scroll records right",
      "shelf.allTitle": "All Recordings",
      "shelf.allIntro": "All chosen recordings for works I've heard live.",
      "shelf.back": "Back to concert log",
      "shelf.unit": "recordings",
      "shelf.allEmpty": "No recordings yet.",

      "footer.source": "Source",
      "overlay.title": "Couldn\u2019t load the concert data",
      "overlay.msg": "The dataset could not be fetched.",
      "overlay.retry": "Retry",
      "overlay.hint": "Start the backend with <code>node server.js</code> (or <code>serve.cmd</code>) and open the URL it prints (usually <code>http://localhost:3000</code>).",
      "detail.close": "Close",
      "detail.venue": "Venue",
      "detail.city": "City",
      "detail.orchestra": "Orchestra",
      "detail.conductor": "Conductor",
      "detail.soloists": "Soloists",
      "detail.programme": "Programme",
      "detail.review": "My review",
      "detail.noReview": "No review yet.",
      "detail.noPieces": "No pieces recorded.",
      "row.hasReview": "Has a review",
      "row.weight": "Statistical weight",
      "error.noData": "No data loaded.",
      "error.fetch": "The dataset could not be fetched"
    },
    zh: {
      "app.title": "观演记录",
      "theme.label": "主题",
      "lang.label": "语言",
      "btn.reload": "重新加载",
      "title.reload": "重新获取数据",
      "title.includeOpera": "把歌剧作品计入统计",
      "title.encores": "显示/隐藏加演曲目",
      "title.includeWorld": "把世界音乐演出计入统计",
      "sub.loading": "正在加载\u2026",
      "view.label": "统计",
      "unit.events": "场",
      "unit.pieces": "首",

      "chart.composers": "最常听的作曲家",
      "chart.conductors": "各指挥场次",
      "chart.periodRating": "各时期平均评分",
      "chart.period": "各时期曲目数",
      "chart.composerRating": "各作曲家平均评分",
      "chart.ratings": "评分分布",
      "chart.venues": "场馆",
      "chart.repeated": "重复听过的作品",
      "chart.allPieces": "全部曲目",
      "chart.weightedNote": "节选与返场按 \u00d70.1 计",
      "chart.noData": "暂无数据。",
      "chart.expand": "点击放大查看",
      "chart.repeatedNote": "按作品权重计次",
      "chart.searchPlaceholder": "按名称筛选\u2026",
      "chart.noMatches": "没有匹配的条目。",
      "repeat.empty": "还没有重复听过的作品。",

      "stat.events": "场次",
      "stat.pieces": "曲目数",
      "stat.avgRating": "平均评分",
      "stat.composers": "作曲家",
      "stat.works": "作品数",
      "stat.orchestras": "乐团",
      "stat.years": "年份",

      "filter.all": "全部",
      "filter.concerts": "音乐会",
      "filter.operas": "歌剧",
      "filter.ballets": "芭蕾",
      "filter.world": "世界音乐",

      "badge.opera": "歌剧",
      "badge.ballet": "芭蕾",
      "badge.world": "世界音乐",
      "badge.encore": "加演",

      "toggle.includeOpera": "含歌剧",
      "toggle.encores": "加演",
      "toggle.includeWorld": "含世界音乐",

      "th.date": "日期",
      "th.composer": "作曲家",
      "th.work": "作品",
      "th.opus": "作品号",
      "th.period": "时期",
      "th.conductor": "指挥",
      "th.soloists": "独奏/独唱",
      "th.orchestra": "乐团",
      "th.rating": "评分",

      "search.placeholder": "按作曲家、作品、指挥、乐团、时期筛选\u2026",
      "sort.hint": "点击 <b>日期</b>、<b>作曲家</b> 或 <b>评分</b> 排序 \u00b7 点击行查看详情",

      "period.Classical": "古典",
      "period.Romantic": "浪漫",
      "period.Post-Romantic": "后浪漫",
      "period.20th Century": "20世纪",
      "period.Contemporary": "当代",
      "period.World": "世界音乐",

      "shelf.title": "唱片架",
      "shelf.intro": "现场听过的作品，以及我反复回到的那张录音。",
      "shelf.pick": "首选",
      "shelf.heard": "现场听过",
      "shelf.best": "现场最佳",
      "shelf.listen": "Apple Music",
      "shelf.viewAll": "查看全部唱片",
      "shelf.prev": "向左浏览唱片",
      "shelf.next": "向右浏览唱片",
      "shelf.allTitle": "全部推荐唱片",
      "shelf.allIntro": "所有现场听过作品的推荐唱片。",
      "shelf.back": "返回观演记录",
      "shelf.unit": "张唱片",
      "shelf.allEmpty": "还没有唱片。",

      "footer.source": "数据来源",
      "overlay.title": "无法加载演出数据",
      "overlay.msg": "数据集获取失败。",
      "overlay.retry": "重试",
      "overlay.hint": "运行 <code>node server.js</code>（或 <code>serve.cmd</code>），打开它打印的地址（通常是 <code>http://localhost:3000</code>）。",
      "detail.close": "关闭",
      "detail.venue": "场馆",
      "detail.city": "城市",
      "detail.orchestra": "乐团",
      "detail.conductor": "指挥",
      "detail.soloists": "独奏/独唱",
      "detail.programme": "曲目",
      "detail.review": "我的评论",
      "detail.noReview": "暂无评论。",
      "detail.noPieces": "暂无曲目。",
      "row.hasReview": "有评论",
      "row.weight": "统计权重",
      "error.noData": "未加载数据。",
      "error.fetch": "数据集获取失败"
    }
  };

  var lang = "en";

  function setLang(l) {
    lang = DICT[l] ? l : "en";
    document.documentElement.setAttribute("lang", lang === "zh" ? "zh-Hans" : "en");
  }

  function getLang() { return lang; }

  function t(key) {
    var v = (DICT[lang] && DICT[lang][key]);
    if (v == null) v = DICT.en[key];
    return v == null ? key : v;
  }

  function each(sel, fn) {
    Array.prototype.forEach.call(document.querySelectorAll(sel), fn);
  }

  // Apply translations to static markup.
  function applyStatic() {
    document.documentElement.setAttribute("lang", lang === "zh" ? "zh-Hans" : "en");
    document.title = t("app.title");
    each("[data-i18n]", function (el) { el.textContent = t(el.getAttribute("data-i18n")); });
    each("[data-i18n-html]", function (el) { el.innerHTML = t(el.getAttribute("data-i18n-html")); });
    each("[data-i18n-placeholder]", function (el) { el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder"))); });
    each("[data-i18n-title]", function (el) { el.setAttribute("title", t(el.getAttribute("data-i18n-title"))); });
    each("[data-i18n-aria]", function (el) { el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria"))); });
  }

  return { setLang: setLang, getLang: getLang, t: t, applyStatic: applyStatic };
})();
