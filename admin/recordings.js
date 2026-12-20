/* Local editor for data/recordings.csv. Served at /admin/recordings.html. */
(function () {
  "use strict";

  var state = {
    recordings: [],
    works: [],
    id: null,
    artworkUrl: ""
  };
  var els = {};

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function workBase(title) {
    var s = String(title == null ? "" : title);
    var i = s.indexOf(":");
    return (i >= 0 ? s.slice(0, i) : s).trim();
  }

  function workKey(composer, workTitle) {
    return String(composer || "").trim() + "|" + workBase(workTitle);
  }

  function setStatus(msg, isErr) {
    els.status.textContent = msg || "";
    els.status.className = "status" + (isErr ? " err" : "");
  }

  function setLookupStatus(msg, isErr) {
    els.lookupStatus.textContent = msg || "";
    els.lookupStatus.className = "hint" + (isErr ? " err" : "");
  }

  function field(key) {
    return document.querySelector('[data-key="' + key + '"]');
  }

  function setField(key, value) {
    var el = field(key);
    if (el) el.value = value == null ? "" : String(value);
  }

  function getField(key) {
    var el = field(key);
    return el ? el.value : "";
  }

  function collect() {
    var out = {};
    Array.prototype.forEach.call(document.querySelectorAll("[data-key]"), function (el) {
      out[el.getAttribute("data-key")] = el.value;
    });
    if (state.id) out.recording_id = state.id;
    return out;
  }

  function workLabel(w) {
    var rating = w.best_rating == null ? "\u2014" : w.best_rating;
    var bits = [
      (w.composer_full || w.composer) + " \u2014 " + w.work_title,
      "\u2605 " + rating,
      w.heard_count + "\u00d7"
    ];
    if (w.has_notes) bits.push("notes");
    if (w.last_date) bits.push(w.last_date);
    return bits.join(" \u00b7 ");
  }

  function renderWorkOptions(selectedKey) {
    var q = (els.workSearch.value || "").trim().toLowerCase();
    var list = state.works.filter(function (w) {
      if (!q) return true;
      return [w.composer, w.composer_full, w.work_title, w.period, w.last_date]
        .join(" ").toLowerCase().indexOf(q) !== -1;
    });
    var html = '<option value="">\u2014 Select a heard work \u2014</option>' + list.map(function (w) {
      return '<option value="' + esc(w.key) + '">' + esc(workLabel(w)) + "</option>";
    }).join("");
    if (selectedKey && !state.works.some(function (w) { return w.key === selectedKey; })) {
      var cur = (getField("composer_full") || getField("composer")) + " \u2014 " + getField("work_title");
      html += '<option value="' + esc(selectedKey) + '">' + esc(cur + " (not matched to a heard work)") + "</option>";
    }
    els.workSelect.innerHTML = html;
    els.workSelect.value = selectedKey || "";
    updateWorkHint();
  }

  function updateWorkHint() {
    var key = els.workSelect.value;
    var w = state.works.filter(function (x) { return x.key === key; })[0];
    if (!w) { els.workHint.textContent = ""; return; }
    var bits = [];
    if (w.period) bits.push(w.period);
    bits.push("heard " + w.heard_count + "\u00d7");
    if (w.best_rating != null) bits.push("best \u2605 " + w.best_rating);
    if (w.last_date) bits.push("last " + w.last_date);
    els.workHint.textContent = bits.join(" \u00b7 ");
  }

  function orderedRecordings() {
    return state.recordings.slice().sort(function (a, b) {
      var ao = a.order == null ? Infinity : a.order;
      var bo = b.order == null ? Infinity : b.order;
      if (ao !== bo) return ao - bo;
      return (parseInt(a.recording_id, 10) || 0) - (parseInt(b.recording_id, 10) || 0);
    });
  }

  function updateOrderControls() {
    var list = orderedRecordings();
    var idx = state.id ? list.findIndex(function (r) {
      return String(r.recording_id) === String(state.id);
    }) : -1;
    els.orderPos.textContent = idx >= 0 ? "#" + (idx + 1) : "#new";
    els.moveUpBtn.disabled = idx <= 0;
    els.moveDownBtn.disabled = idx < 0 || idx >= list.length - 1;
  }

  function renderList() {
    var q = (els.listFilter.value || "").trim().toLowerCase();
    var list = orderedRecordings().filter(function (r) {
      if (!q) return true;
      return [r.work_title, r.composer, r.composer_full, r.album_title, r.album_artist, r.note]
        .join(" ").toLowerCase().indexOf(q) !== -1;
    });
    els.recordingList.innerHTML = list.map(function (r) {
      var active = String(r.recording_id) === String(state.id) ? ' class="active"' : "";
      var w = r.weight == null ? 1 : r.weight;
      var meta = [
        r.order ? "#" + r.order : "",
        w > 0 ? "home w" + w : "archive only",
        r.composer_full || r.composer || "",
        r.album_title || ""
      ].filter(Boolean).join(" \u00b7 ");
      return "<li" + active + ' data-id="' + esc(r.recording_id) + '">' +
        "<b>" + esc(r.work_title || "\u2014") + "</b>" +
        '<span class="meta">' + esc(meta) + "</span></li>";
    }).join("");
  }

  function updateCoverPreview(src, alt) {
    if (!src) {
      els.coverPreview.innerHTML = '<span class="hint">No cover</span>';
      return;
    }
    var url = /^https?:\/\//i.test(src) ? src : "/" + src.replace(/^\/+/, "");
    els.coverPreview.innerHTML = '<img src="' + esc(url) + '" alt="' + esc(alt || "Cover") + '">';
    var img = els.coverPreview.querySelector("img");
    if (img) {
      img.addEventListener("error", function () {
        els.coverPreview.innerHTML = '<span class="hint">Cover not found</span>';
      });
    }
  }

  function updateCoverFromField() {
    var src = getField("cover").trim() || state.artworkUrl;
    updateCoverPreview(src, getField("album_title") || getField("work_title"));
  }

  function renderNotePreview() {
    var src = getField("note").trim();
    if (!src) {
      els.notePreview.innerHTML = '<span class="muted">Nothing to preview.</span>';
      return;
    }
    els.notePreview.innerHTML = (window.ConcertMarkdown && window.ConcertMarkdown.render)
      ? window.ConcertMarkdown.render(src)
      : esc(src).replace(/\n/g, "<br>");
  }

  function fill(rec) {
    state.id = rec.recording_id ? String(rec.recording_id) : null;
    state.artworkUrl = "";
    setField("weight", rec.weight == null ? "1" : rec.weight);
    setField("composer", rec.composer || "");
    setField("composer_full", rec.composer_full || "");
    setField("work_title", rec.work_title || "");
    setField("apple_music_url", rec.apple_music_url || "");
    setField("album_title", rec.album_title || "");
    setField("album_artist", rec.album_artist || "");
    setField("album_year", rec.album_year || "");
    setField("cover", rec.cover || "");
    setField("note", rec.note || "");
    setField("tags", Array.isArray(rec.tags) ? rec.tags.join("; ") : (rec.tags || ""));
    els.editorTitle.textContent = state.id ? "Recording #" + state.id : "New recording";
    els.deleteBtn.disabled = !state.id;
    setLookupStatus("");
    renderWorkOptions(workKey(rec.composer || rec.composer_full, rec.work_title));
    updateCoverPreview(rec.cover || "", rec.album_title || rec.work_title);
    renderNotePreview();
    renderList();
    updateOrderControls();
  }

  function newRecording() {
    fill({
      order: "", weight: "1", composer: "", composer_full: "", work_title: "",
      apple_music_url: "", album_title: "", album_artist: "", album_year: "",
      cover: "", note: "", tags: ""
    });
    els.workSelect.value = "";
    renderWorkOptions("");
    setStatus("");
  }

  function move(dir) {
    if (!state.id) return;
    var list = orderedRecordings();
    var idx = list.findIndex(function (r) { return String(r.recording_id) === String(state.id); });
    var j = idx + dir;
    if (idx < 0 || j < 0 || j >= list.length) return;
    var ids = list.map(function (r) { return String(r.recording_id); });
    var tmp = ids[idx];
    ids[idx] = ids[j];
    ids[j] = tmp;
    els.moveUpBtn.disabled = true;
    els.moveDownBtn.disabled = true;
    setStatus("Updating order\u2026");
    fetch("/api/admin/recordings/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: ids })
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok || !res.d.ok) throw new Error(res.d.error || "reorder failed");
        var keepId = state.id;
        return refresh().then(function () {
          selectRecording(keepId);
          setStatus("Order updated.");
        });
      })
      .catch(function (e) {
        setStatus("Error: " + e.message, true);
        updateOrderControls();
      });
  }

  function selectRecording(id) {
    var rec = state.recordings.filter(function (r) { return String(r.recording_id) === String(id); })[0];
    if (!rec) return;
    fill(rec);
    setStatus("");
  }

  function refresh() {
    return fetch("/api/admin/recordings", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (d) {
        state.recordings = (d.recordings || []).slice();
        state.works = (d.works || []).slice();
      });
  }

  function save() {
    var rec = collect();
    setStatus("Saving\u2026");
    els.saveBtn.disabled = true;
    fetch("/api/admin/recordings/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recording: rec, artwork_url: state.artworkUrl })
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.d.error || "save failed");
        var savedId = res.d.recording_id;
        var warning = res.d.warning || "";
        return refresh().then(function () {
          selectRecording(savedId);
          setStatus("Saved." + (warning ? " " + warning : ""), !!warning);
        });
      })
      .catch(function (e) { setStatus("Error: " + e.message, true); })
      .then(function () { els.saveBtn.disabled = false; });
  }

  function remove() {
    if (!state.id) return;
    if (!confirm("Delete recording #" + state.id + " for \"" + getField("work_title") + "\"?")) return;
    setStatus("Deleting\u2026");
    fetch("/api/admin/recordings?id=" + encodeURIComponent(state.id), { method: "DELETE" })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok || !res.d.ok) throw new Error(res.d.error || "delete failed");
        return refresh().then(function () {
          var first = orderedRecordings()[0];
          if (first) selectRecording(first.recording_id);
          else newRecording();
          setStatus("Deleted.");
        });
      })
      .catch(function (e) { setStatus("Error: " + e.message, true); });
  }

  function lookup() {
    var url = getField("apple_music_url").trim();
    if (!url) { setLookupStatus("Paste an Apple Music album URL first.", true); return; }
    setLookupStatus("Fetching album info\u2026");
    els.lookupBtn.disabled = true;
    fetch("/api/admin/recordings/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: url })
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok || !res.d.ok) throw new Error(res.d.error || "lookup failed");
        var d = res.d;
        if (d.parsed_url) setField("apple_music_url", d.parsed_url);
        if (d.album_title) setField("album_title", d.album_title);
        if (d.album_artist) setField("album_artist", d.album_artist);
        if (d.album_year) setField("album_year", d.album_year);
        state.artworkUrl = d.artwork_url || "";
        if (state.artworkUrl) {
          updateCoverPreview(state.artworkUrl, d.album_title || getField("work_title"));
        } else {
          updateCoverFromField();
        }
        setLookupStatus("Album info fetched. Saving will download the cover.");
      })
      .catch(function (e) { setLookupStatus("Error: " + e.message, true); })
      .then(function () { els.lookupBtn.disabled = false; });
  }

  function load() {
    setStatus("Loading\u2026");
    refresh()
      .then(function () {
        renderWorkOptions("");
        renderList();
        var first = orderedRecordings()[0];
        if (first) selectRecording(first.recording_id);
        else newRecording();
        setStatus("");
      })
      .catch(function (e) { setStatus("Load failed: " + e.message, true); });
  }

  document.addEventListener("DOMContentLoaded", function () {
    els = {
      recordingList: $("recordingList"),
      listFilter: $("listFilter"),
      editorTitle: $("editorTitle"),
      orderPos: $("orderPos"),
      moveUpBtn: $("moveUpBtn"),
      moveDownBtn: $("moveDownBtn"),
      workSearch: $("workSearch"),
      workSelect: $("workSelect"),
      workHint: $("workHint"),
      lookupBtn: $("lookupBtn"),
      lookupStatus: $("lookupStatus"),
      coverPreview: $("coverPreview"),
      notePreview: $("notePreview"),
      saveBtn: $("saveBtn"),
      deleteBtn: $("deleteBtn"),
      status: $("status")
    };

    $("newBtn").addEventListener("click", newRecording);
    els.saveBtn.addEventListener("click", save);
    els.deleteBtn.addEventListener("click", remove);
    els.lookupBtn.addEventListener("click", lookup);
    els.moveUpBtn.addEventListener("click", function () { move(-1); });
    els.moveDownBtn.addEventListener("click", function () { move(1); });

    els.recordingList.addEventListener("click", function (e) {
      var li = e.target.closest ? e.target.closest("li[data-id]") : null;
      if (li) selectRecording(li.getAttribute("data-id"));
    });
    els.listFilter.addEventListener("input", renderList);
    els.workSearch.addEventListener("input", function () {
      renderWorkOptions(els.workSelect.value);
    });
    els.workSelect.addEventListener("change", function () {
      var w = state.works.filter(function (x) { return x.key === els.workSelect.value; })[0];
      if (w) {
        setField("composer", w.composer || "");
        setField("composer_full", w.composer_full || "");
        setField("work_title", w.work_title || "");
      }
      updateWorkHint();
    });
    $("f-note").addEventListener("input", renderNotePreview);
    $("f-cover").addEventListener("input", updateCoverFromField);
    $("f-album_title").addEventListener("input", updateCoverFromField);
    $("f-apple_music_url").addEventListener("input", function () {
      state.artworkUrl = "";
      if (!getField("cover").trim()) updateCoverPreview("", getField("work_title"));
    });

    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        save();
      }
    });

    load();
  });
})();
