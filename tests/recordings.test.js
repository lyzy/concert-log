"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const appleMusic = require("../lib/apple-music");
const { workBase, workKey, parseTags, heardWorks, buildRecordings } = require("../lib/recordings");

test("parseAlbumUrl accepts storefront and store-less Apple Music album links", function () {
  const hk = appleMusic.parseAlbumUrl("https://music.apple.com/hk/album/beethoven-symphonies-nos-5-7/1644892939?uo=4");
  assert.equal(hk.store, "hk");
  assert.equal(hk.albumId, "1644892939");
  assert.equal(hk.url, "https://music.apple.com/hk/album/beethoven-symphonies-nos-5-7/1644892939");

  const noStore = appleMusic.parseAlbumUrl("https://music.apple.com/album/foo/123456");
  assert.equal(noStore.store, "us");
  assert.equal(noStore.albumId, "123456");
});

test("parseAlbumUrl rejects non-Apple, non-https and non-album URLs", function () {
  assert.throws(() => appleMusic.parseAlbumUrl(""));
  assert.throws(() => appleMusic.parseAlbumUrl("http://music.apple.com/hk/album/x/123"));
  assert.throws(() => appleMusic.parseAlbumUrl("https://example.com/hk/album/x/123"));
  assert.throws(() => appleMusic.parseAlbumUrl("https://music.apple.com/hk/playlist/x/123"));
  assert.throws(() => appleMusic.parseAlbumUrl("https://music.apple.com/hk/album/x/abc"));
});

test("artworkUrl scales Apple artwork URLs", function () {
  const src = "https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/aa/bb/cc/cover.jpg/100x100bb.jpg";
  assert.equal(
    appleMusic.artworkUrl(src, 600),
    "https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/aa/bb/cc/cover.jpg/600x600bb.jpg"
  );
  assert.equal(appleMusic.artworkUrl("", 600), "");
});

test("work matching, tags and heard hints are derived from the log", function () {
  const concerts = [
    { concert_id: "1", date: "2026-01-01", conductor: "A" },
    { concert_id: "2", date: "2026-02-01", conductor: "B" }
  ];
  const programmes = [
    { concert_id: "1", composer: "Mozart", composer_full: "Wolfgang Amadeus Mozart", work_title: "Piano Concerto No. 23 in A major", period: "Classical", rating: 3, conductor: "A", notes: "", section: "" },
    { concert_id: "2", composer: "Mozart", composer_full: "Wolfgang Amadeus Mozart", work_title: "Piano Concerto No. 23 in A major", period: "Classical", rating: 4.5, conductor: "B", notes: "great", section: "" },
    { concert_id: "2", composer: "Mozart", composer_full: "Wolfgang Amadeus Mozart", work_title: "Piano Concerto No. 23 in A major", period: "Classical", rating: null, conductor: "B", notes: "", section: "encore" }
  ];
  const raw = [
    { recording_id: "1", order: "2", weight: "3", composer: "Mozart", composer_full: "Wolfgang Amadeus Mozart", work_title: "Piano Concerto No. 23 in A major", album_title: "Mozart 23", album_artist: "Player", album_year: "1990", apple_music_url: "https://music.apple.com/hk/album/x/123", cover: "", note: "", tags: "favorite; milestone" }
  ];
  const recs = buildRecordings(raw, concerts, programmes);
  assert.equal(workBase("La Cenerentola: Overture"), "La Cenerentola");
  assert.equal(workKey("Mozart", "Piano Concerto No. 23 in A major"), "Mozart|Piano Concerto No. 23 in A major");
  assert.deepEqual(parseTags("favorite; milestone"), ["favorite", "milestone"]);

  assert.equal(recs.length, 1);
  assert.equal(recs[0].heard_count, 2);
  assert.equal(recs[0].best_rating, 4.5);
  assert.equal(recs[0].period, "Classical");
  assert.equal(recs[0].weight, 3);
  assert.deepEqual(recs[0].tags, ["favorite", "milestone"]);

  const works = heardWorks(concerts, programmes);
  assert.equal(works.length, 1);
  assert.equal(works[0].heard_count, 2);
  assert.equal(works[0].best_rating, 4.5);
  assert.equal(works[0].has_notes, true);
  assert.equal(works[0].last_date, "2026-02-01");
});

test("recordings sort by order, then id, with blank orders last", function () {
  const raw = [
    { recording_id: "4", order: "", composer: "A", composer_full: "A", work_title: "W4", weight: "0" },
    { recording_id: "3", order: "", composer: "A", composer_full: "A", work_title: "W3" },
    { recording_id: "2", order: "2", composer: "A", composer_full: "A", work_title: "W2" },
    { recording_id: "1", order: "1", composer: "A", composer_full: "A", work_title: "W1" }
  ];
  const recs = buildRecordings(raw, [], []);
  assert.deepEqual(recs.map(r => r.recording_id), ["1", "2", "3", "4"]);
  assert.equal(recs[2].heard_count, 0);
  assert.equal(recs[2].period, "");
  assert.equal(recs[2].weight, 1);
  assert.equal(recs[3].weight, 0);
});
