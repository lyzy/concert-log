# Classical Music Concert Log

A CSV-based performance log — concerts, opera, ballet, and world music — with a clean **front-end / back-end** separation.

## Architecture

```
concert-log/
├── server.js               # Backend: Node.js (built-in http, no dependencies)
│                           #   - serves the frontend from docs/
│                           #   - serves /api/dataset, /api/concerts,
│                           #     /api/programmes, /api/stats, /api/health
├── lib/
│   ├── parse.js            # Parses the CSV sources into row objects
│   ├── dataset.js          # Builds the dataset (concerts + programmes + stats + recordings)
│   ├── recordings.js       # Record-shelf work matching and heard-work hints
│   ├── apple-music.js      # Apple Music URL parsing, iTunes lookup and cover download
│   └── admin-store.js      # Local admin CSV read/write helpers
│                           #   shared by the server (API) and the build script
├── data/
│   ├── concerts.csv        # Source of truth — one row per event
│   ├── programmes.csv      # Source of truth — one row per piece
│   └── recordings.csv      # Source of truth — chosen recording per important work
├── scripts/
│   ├── build-data.js       # Generates docs/data/concert.json for static hosting
│   └── validate-data.js    # Checks encoding, columns, dates, referential integrity
├── docs/                   # Frontend (static, deployable to GitHub Pages)
│   ├── index.html
│   ├── css/
│   │   ├── themes.css      # All theming (5 themes)
│   │   └── styles.css      # Components; reads only theme variables
│   ├── js/
│   │   ├── charts.js       # Inline SVG bar / donut builders
│   │   └── app.js          # Renders the dataset, theme switching, search
│   └── data/
│       └── concert.json    # Precomputed dataset the frontend fetches
├── serve.cmd               # One-click launcher (runs server.js)
└── .gitattributes          # Normalizes CSV line endings to LF
```

**Backend** — `server.js` reads the CSVs via `lib/parse.js`, builds the dataset
in `lib/dataset.js`, and serves it as JSON. **Frontend** — `docs/` is a static
page that fetches `data/concert.json` and renders it. The same dataset is
produced for both: the server serves it live, and `scripts/build-data.js` writes
it to disk for static hosts.

## Run

Requires Node.js (no dependencies, no internet needed).

```bash
node server.js            # open the printed URL (usually http://localhost:3000)
```

On Windows you can double-click **`serve.cmd`** instead.

If port 3000 is unavailable (some Windows setups reserve 2948-3047 for Hyper-V/WSL),
the server automatically tries `8080`, `8081`, `5173`, `4321`, `9000` and prints the
port it picked. Set the `PORT` environment variable to force a specific port.

- `GET /api/dataset` — the full dataset
- `GET /api/concerts` — concerts only
- `GET /api/programmes` — programmes only
- `GET /api/recordings` — chosen recordings (Record Shelf)
- `GET /api/stats` — counts, stats, chart series, repeated works
- `GET /api/health` — health check

## Local editor (no Excel)

`node server.js` also serves a local-only editor at **http://localhost:3000/admin**.
Use it to add or edit events, their pieces, ratings and reviews without touching
Excel. Saving writes back to `data/concerts.csv` / `data/programmes.csv` (same
BOM + LF + quoting as the rest of the project), rebuilds `docs/data/concert.json`,
and keeps a timestamped copy of the previous CSVs in `.backups/`.

- The editor works only from the same machine (`127.0.0.1`). The published GitHub
  Pages site is static and cannot write data.
- Reviews go in the `review` column of `concerts.csv`; multi-line text is quoted
  automatically.
- The links at the top of the editor open the raw CSV at any time.
- Deleting an event removes its rows from both CSVs (after a confirmation).

### Record Shelf editor

`http://localhost:3000/admin/recordings.html` (also linked from the top of `/admin`)
manages `data/recordings.csv`:

- Pick one of the works you have heard live (the dropdown shows best rating,
  listen count and note hints), paste an Apple Music album URL, and click
  **Fetch album info**. The local server queries Apple's public iTunes Lookup API
  and fills the album title, artist, year and artwork.
- Saving downloads the 600×600 cover into `docs/img/recordings/<albumId>.jpg`,
  writes the CSV row, backs up the previous CSV in `.backups/`, and rebuilds
  `docs/data/concert.json`. If the cover download fails the row still saves.
- One row per work; importance is curated by you via `order` and `note`.
  `order` is a unique global display order `1..N` (`1` is **My Pick**); use the
  ↑/↓ **Move up / Move down** buttons to reorder, and all rows are automatically
  renumbered. New rows are appended at the end.
- `weight` only controls homepage visibility: `0` hides the album from the
  homepage (still shown on `docs/recordings.html`), positive values show it;
  both pages display albums by `order`.
- The homepage shelf shows two cards at a time and scrolls horizontally with
  arrow buttons / swipe; **View all recordings** opens the separate page with
  every recording. The optional `tags` column is reserved (semicolon-separated)
  but not displayed yet.

After editing, commit and push to publish the change.

## One-command update

After editing the CSVs (or using the local editor), run:

```bat
update.cmd                       :: message defaults to "data: update"
update.cmd "data: add review for event 20"
```

It validates the CSVs, rebuilds `docs/data/concert.json`, runs the translation
check (informational), then commits everything and pushes to `main`. If only the
`generatedAt` timestamp in the JSON changed, it skips the commit instead of
creating an empty update.

`serve.cmd` starts the local server (including the editor at `/admin`).

## Deploy to a static host

```bash
node scripts/build-data.js   # writes docs/data/concert.json
# then publish the docs/ folder (e.g. copy it to your Pages repo)
```

The frontend is fully static; the only requirement is that `docs/data/concert.json`
is regenerated whenever the CSVs change.

## Theming

Five themes ship by default — **Everforest** (default, the original dark look),
**Light**, **Dark**, **Nord**, and **Gruvbox** — switchable from the **Theme**
dropdown in the top-right corner. The choice is remembered in the browser.

All theming lives in `docs/css/themes.css`. Each theme is a block of CSS custom
properties:

```css
[data-theme="mytheme"] {
  --bg-page: #101418;
  --bg-card: #1a2029;
  --text: #e6e6e6;
  --accent: #7aa2f7;
  /* ... */
  --chart-1: #7aa2f7;
  /* ... */
}
```

To add a theme:

1. Copy an existing block in `themes.css` and rename the selector.
2. Change the values.
3. Add `<option value="mytheme">My Theme</option>` to the `<select id="themeSelect">`
   in `docs/index.html`.

`styles.css` contains no hardcoded colors — it only references the variables, so
a new theme automatically applies everywhere, including the charts.

## Translations

The site has an **EN / 中文** switch (top right). Two layers are translated:

- **Interface** — `docs/js/i18n.js` (headings, labels, buttons, messages, periods).
- **Data** — `docs/js/i18n-data.js` (composers, works, conductors, orchestras,
  venues, soloists; recordings' composer/work titles are checked too). Album
  metadata and Record Shelf notes are not translated, like concert reviews. A
  value with no entry falls back to the original English, so the Chinese view
  never breaks.

After adding events or pieces, check for gaps:

```bash
node scripts/check-i18n.js
```

It lists any UI string or data value without a Chinese rendering. Reviews and
free-text notes are not translated automatically.

## Data entry

Edit `data/concerts.csv` and `data/programmes.csv`, then:

```bash
node scripts/validate-data.js   # check encoding, columns, dates, links
node scripts/build-data.js      # regenerate docs/data/concert.json
node server.js                  # or restart the running server
```

### CSV format & Excel

CSV has no single standard, and spreadsheet editors rewrite the whole file, which
makes Git merges painful (every line shows as changed). To keep the files
merge-safe:

- **Encoding:** UTF-8 **with BOM**, **LF** line endings. `.gitattributes` pins the
  line endings (`*.csv text eol=lf`), overriding Git-for-Windows' `core.autocrlf`.
- **Dates:** ISO `YYYY-MM-DD`. The backend also accepts `2025/5/8` and normalizes it.
- **Columns:** no trailing empty columns; quote only fields that contain a comma,
  quote, or newline.

If you edit in **Excel**, save with **File → Save As → CSV UTF-8 (Comma delimited)**
and set the `date` column format to **Text** before typing dates — otherwise Excel
rewrites `2026-09-10` as `2026/9/10` and reformats quoting. After any Excel edit,
run `node scripts/validate-data.js`.

One-time, after `.gitattributes` is committed, normalize the existing history so
the line-ending rule takes effect:

```bash
git add --renormalize .
git commit -m "Normalize CSV line endings"
```

## Schema

### concerts.csv

| Column | Type | Description | Example |
|--------|------|-------------|---------|
| `concert_id` | integer | Unique ID (auto-increment, starts at 1) | `1` |
| `date` | date | Concert date (YYYY-MM-DD) | `2026-09-10` |
| `venue` | text | Concert hall / location name | `Musikverein` |
| `city` | text | City | `Vienna` |
| `orchestra` | text | Orchestra name | `Vienna Philharmonic` |
| `conductor` | text | Conductor name (leave empty if none) | `Andris Nelsons` |
| `soloists` | text | Soloists, semicolon-separated (if any) | `Hilary Hahn; Lang Lang` |
| `event_type` | text | Event type: `Concert`, `Opera`, `Ballet`, `World` (empty = `Concert`) | `Concert` |
| `ticket_price` | number | Ticket cost (numeric only) | `90` |
| `currency` | text | Currency code | `EUR` |
| `companion` | text | Who you went with (leave empty if solo) | `Wife` |
| `notes` | text | Personal notes, memories, highlights | `Incredible Beethoven 7th` |
| `review` | text | Longer concert review (Markdown), shown when you click a row in All Pieces | `A remarkable evening\u2026` |

The `review` column is optional and may span several lines. In Excel use **Alt+Enter**
inside a cell; the CSV is quoted automatically.

Reviews support a small Markdown subset: **bold**, *italic*, ~~strikethrough~~,
`inline code`, fenced code blocks, headings (`#`), bullet/numbered lists,
`>` blockquotes and `[links](https://…)`. Raw HTML is escaped. The local editor
(`/admin`) shows a live preview under the review box.

### programmes.csv

| Column | Type | Description | Example |
|--------|------|-------------|---------|
| `concert_id` | integer | Links to `concerts.csv` | `1` |
| `piece_order` | integer | Order in the programme (starts at 1) | `1` |
| `composer` | text | Composer surname | `Beethoven` |
| `composer_full` | text | Full name | `Ludwig van Beethoven` |
| `work_title` | text | Work name | `Symphony No. 7` |
| `opus` | text | Opus number (if applicable) | `Op. 102` |
| `catalog` | text | Catalog number: K. (Mozart), BWV (Bach), RV (Vivaldi), etc. | `K. 525` |
| `period` | text | One of: `Classical`, `Romantic`, `Post-Romantic`, `20th Century`, `Contemporary`, `World` | `Romantic` |
| `conductor` | text | Conductor name (duplicated from concerts.csv for easy querying) | `Andris Nelsons` |
| `soloists` | text | Featured soloists for this piece (leave empty for symphonies, etc.) | `Lang Lang (piano)` |
| `performers` | text | Ensemble / chorus specific to this piece (if any) | `Hong Kong Philharmonic Chorus` |
| `rating` | number | Your rating for this piece: `0` to `5` (0.5 steps recommended; empty = unrated, `0` = unacceptable) | `4.5` |
| `notes` | text | Notes on this particular piece | `First time hearing live` |
| `tag` | text | Optional badge shown next to the work, e.g. `Opera` for opera excerpts | `Opera` |
| `section` | text | `Encore` (or `Encore 1`, `Encore 2`, `Encore 3` …) for encore pieces; blank for the announced programme | `Encore` |
| `weight` | number | Statistical weight for the composer/period charts: empty = auto (0.1 for encores and `tag = Opera` excerpts, else 1); a number overrides (0 < weight ≤ 1) | `0.1` |

### recordings.csv

The Record Shelf (唱片架): one row per important work you have heard live and
chosen a recording for. The frontend section is hidden while the file has no
rows.

| Column | Type | Description | Example |
|--------|------|-------------|---------|
| `recording_id` | integer | Unique ID (auto-increment) | `1` |
| `order` | integer | Unique global display order `1..N` (auto-renumbered); `1` is the top pick / **My Pick** | `1` |
| `weight` | number | Homepage visibility: `0` hides from the homepage (archive-only); positive values show on the homepage; blank defaults to `1`. Display order on both pages is always `order` | `1` |
| `composer` | text | Composer surname, matching `programmes.csv` | `Beethoven` |
| `composer_full` | text | Composer full name | `Ludwig van Beethoven` |
| `work_title` | text | Work title, matching `programmes.csv` | `Symphony No. 5` |
| `album_title` | text | Chosen album title | `Beethoven: Symphonies Nos. 5 & 7` |
| `album_artist` | text | Album performers | `Vienna Philharmonic & Carlos Kleiber` |
| `album_year` | text | Album release year | `1995` |
| `apple_music_url` | text | `https://music.apple.com/<store>/album/.../<id>` | `https://music.apple.com/hk/album/beethoven-symphonies-nos-5-7/1644892939` |
| `cover` | text | Local cover path under `docs/` (auto-filled by the editor) | `img/recordings/1644892939.jpg` |
| `note` | text | Personal note (Markdown subset) — why it matters / why this recording | `Live tension and clarity…` |
| `tags` | text | Optional reserved labels, semicolon-separated; not displayed yet | `favorite; milestone` |

The build derives `period`, `heard_count`, `best_rating` and `performances`
from the concert log using the same work key as Repeated Works (`composer` +
`work_title`, ignoring text after `:` for excerpts). Validation warns when a
recording's work does not match any non-encore programme, and errors on
duplicate works, invalid URLs or missing local cover files. Album metadata and
notes stay exactly as entered; composer and work titles use the Chinese data
dictionary.

### Piece weight

`weight` is used by the **Most-Heard Composers**, **Pieces by Period** charts and
the **Repeated Works** count. Leave it empty for the automatic rule: encores and
`tag = Opera` excerpts count **0.1**, everything else **1**. Enter a number
(0 < weight ≤ 1) to override — e.g. `0.5` for a half-work, or `0.1` for a Lieder
excerpt or a single dance/movement from a suite/set. Repeated Works sums the weights
of each work's non-encore performances (so two full performances show `2×`, while a
full performance plus an excerpt at `0.5` shows `1.5×`, and Opera excerpts can total
less than `1×`). Rating statistics are never weighted: each performance is a complete
experience.

### Period conventions

`period` is a **pragmatic, style-first** classification, not a single
"official" chronology. The standard music-history periods are Medieval,
Renaissance, Baroque, Classical, Romantic, and 20th-century/Modern, with
Contemporary usually beginning around 1945; **Post-Romantic / Late Romantic is
a transitional sub-period (c. 1880–1920)**, not a peer of the 20th century.
This log is centred on the 18th–21st centuries and uses these categories:

| Period | Used for | Approx. dates |
|--------|----------|---------------|
| `Classical` | Haydn, Mozart, early Beethoven | c. 1750–1820 |
| `Romantic` | 19th-century tonal and expressive works | c. 1800–1910 |
| `Post-Romantic` | late-Romantic / transitional works (Mahler, R. Strauss, Sibelius, Puccini) | c. 1880–1920 |
| `20th Century` | modernist, neoclassical or nationalist works (Stravinsky, Bartók, Shostakovich, Ravel, Falla) | c. 1890/1900–2000 |
| `Contemporary` | post-1945 / living composers | c. 1945–present |
| `World` | non-Western or traditional genres — a genre, not a historical period | — |

The boundary is **stylistic, not a hard date**: a work composed in the 20th
century can still be `Post-Romantic` if its language is late-Romantic (Mahler 8,
1906; Sibelius 5, 1919), while *The Rite of Spring* (1913) is `20th Century`.
When in doubt, classify by how the music behaves, not by the composer's birth
year. `World` rows also use `period = World` because the field doubles as the
event-genre marker for non-classical programmes, not because "World" is a
chronological era.

The conventional scheme is summarised by [Britannica, "Western
music"](https://www.britannica.com/art/Western-music) and [Britannica,
"Classical music"](https://www.britannica.com/art/classical-music), and by
[Wikipedia, "Romantic music"](https://en.wikipedia.org/wiki/Romantic_music)
(whose period infobox places **Post-romanticism** as the transition to
Modernism and dates Modernism from c. 1890 and Contemporary from c. 1945; see
also [Wikipedia, "Post-romanticism"](https://en.wikipedia.org/wiki/Post-romanticism)).
For the academic standard, see [Grove Music Online](https://www.oxfordmusiconline.com),
Richard Taruskin's *The Oxford History of Western Music*, and
Grout/Palisca's *A History of Western Music*.

## Rating rubric

Ratings are **per piece**, on a **0–5** scale (0.5 steps are enough; `0` = unacceptable).
Leave a rating **empty when you have no clear impression**.

A rating is for **one specific performance**, not a verdict on the work itself.
From now on it judges the **pure musical performance**: how the performers played
and communicated the music on the night. Do **not** let the audience, hall comfort,
seat or external distractions affect the score; mention those in the concert review
(`concerts.csv` → `review`) instead. It still reflects **how much you personally
enjoy the work** — some contemporary pieces are hard to grasp, so they rarely score
high. The goal is consistency in your own terms, not precision.

### What to weigh (five lenses)

1. **Technical execution** — accuracy, intonation, ensemble, coordination.
2. **Interpretation & style** — phrasing, tempo, dynamics, structure, stylistic fit.
3. **Sound & balance** — tone, blend, dynamic range, balance and clarity on stage (audience noise belongs in comments, not the score).
4. **Communication & presence** — soloist charisma, conductor's control, risk, spontaneity.
5. **Impact & memorability** — did it move you? would you seek it out again? did it change how you hear the work?

*Optional:* **programme/context** (rarity, new work, comparison with reference recordings) —
this is more about the event; note it in the piece's `notes` if it matters.

### Anchors

| Score | Meaning |
|---|---|
| **5.0** | Reference-level: among the best you have heard live; nothing you would change; worth travelling for |
| **4.5** | Outstanding: clearly above routine, memorable, only tiny flaws; would strongly recommend |
| **4.0** | Very good: satisfying and well executed, but not transcendent; minor reservations |
| **3.5** | Good: competent and pleasant, with a clear weak spot (routine reading, uneven ensemble); glad you went, wouldn't rush back |
| **3.0** | Adequate: passes, no highlights, flaws present but not ruinous |
| **2.5** | Below par: problems start to interfere; would not recommend |
| **2.0** | Poor: clear technical or interpretive failures; hard to enjoy |
| **1.0–1.5** | Bad: serious problems; you wanted it to end |
| **0** | Unacceptable / failed |

### Calibration

- **3.0 is neutral**, not "bad". Most "it was fine" performances belong at **3–3.5**.
- Reserve **4.5–5** for roughly the top **10%** of experiences.
- Anchor **relative to your best live hearing or a reference recording**, not to the rest of the same evening.
- Score the five lenses first; if two are clearly weak, the total should not be 4.5+.
- Score the musical performance only; put audience behaviour and venue discomfort in the review, not the rating.
- Re-check the next day, when the buzz has faded.
- If more than half your scores are ≥4, you are probably being generous.

## Data Entry

### Manual Entry

1. Add one row to `concerts.csv` with the concert details
2. Add N rows to `programmes.csv` (one per piece), all sharing the same `concert_id`

### Event types (concert / opera / ballet / world)

`concerts.csv` holds every kind of event. Set `event_type` to `Concert`, `Opera`,
or `Ballet` (blank is treated as `Concert`). Since an opera or a ballet is a
single work, it gets **one row** in `programmes.csv` — put principals (singers or
dancers) in `soloists`, and production credits (choreographer, stage director,
librettist) in `notes`.

For **world / traditional / non-classical** events, use `event_type = World`
(the filter chip and badge read "World"). This covers gamelan, folk, percussion
theatre and similar productions. Put the ensemble or troupe in `orchestra`,
featured performers in `soloists`, production credits (director, arranger,
choreographer) in `notes`, and set `period = World` on those rows.

The **Include world music** and **Include opera** switches at the top scope the
**statistics and charts** only — the All Pieces table always shows every piece.
Turning off world music removes World events from the stats; turning off opera
removes opera pieces (and any event left with no pieces) from the stats. The
World filter chip stays available for the table. Both preferences are remembered
per browser.

For a **gala or recital** made of excerpts, use `event_type = Concert` and give
each excerpt its own row titled `Opera: Excerpt` (e.g. `La Cenerentola: Overture`).
The rows stay separate so you can rate each, but two excerpts from the same opera
are counted as **one work** in the statistics. Set `tag = Opera` on those rows to
show an `OPERA` badge next to each excerpt.

### Encores

Record encores as extra rows with `section = Encore` (or `Encore 1`, `Encore 2`, `Encore 3` …).
Set `piece_order` to the real performance order — encores keep their actual place
in the programme, including between halves.

- Encores are shown in the table and also carry a `0.1` weight in the
  composer/period counts. They never enter rating statistics; `Pieces heard` and
  `Unique works` stay based on the announced (non-encore) programme.
- Encore rows carry a dashed `ENCORE` badge and are otherwise listed like any other
  piece (no separate section).
- The **Encores** checkbox above the table shows/hides them (remembered per browser).
- If you can't remember a concert's encores, just leave them out — the log makes no
  claim that a concert had none.

An opera:

```csv
# concerts.csv
15,2026-10-02,Hong Kong Cultural Centre Grand Theatre,Hong Kong,Hong Kong Philharmonic Orchestra,Conductor Name,,Opera,,,,,
# programmes.csv
15,1,Verdi,Giuseppe Verdi,La traviata,,,Romantic,Conductor Name,"Singer A (Violetta); Singer B (Alfredo)",,4.5,
```

A ballet:

```csv
# concerts.csv
16,2026-11-05,Hong Kong Cultural Centre Grand Theatre,Hong Kong,Hong Kong Ballet,,Ballet,,,,,
# programmes.csv
16,1,Tchaikovsky,Pyotr Ilyich Tchaikovsky,Swan Lake,Op. 20,,Romantic,Conductor Name,"Dancer A (Odette); Dancer B (Siegfried)",,5,Choreography by Choreographer Name.
```

### Via URL (Automated)

Paste a concert URL and I will:
1. Fetch the page and extract concert details
2. Append one row to `concerts.csv`
3. Append the programme rows to `programmes.csv`
4. Ask you to fill in the per-piece ratings, plus companion and notes

## Statistics

### Most Listened Composers

Open `programmes.csv` in Excel/Google Sheets, then:

**Excel:** Use `=COUNTIF(B:B, "Beethoven")` or PivotTable on `composer` column.

**Google Sheets:** Use `=COUNTIF(B:B, "Beethoven")` or Pivot Table.

**SQL (if imported to a DB):**
```sql
SELECT composer, COUNT(*) AS times_heard
FROM programmes
GROUP BY composer
ORDER BY times_heard DESC;
```

### Most Performed Works

```sql
SELECT composer, work_title, COUNT(*) AS times_heard
FROM programmes
GROUP BY composer, work_title
ORDER BY times_heard DESC;
```

### Period Distribution

```sql
SELECT period, COUNT(*) AS count
FROM programmes
GROUP BY period
ORDER BY count DESC;
```

### Most Visited Venues

```sql
SELECT venue, city, COUNT(*) AS visits
FROM concerts
GROUP BY venue, city
ORDER BY visits DESC;
```

### Concerts Per Year

```sql
SELECT strftime('%Y', date) AS year, COUNT(*) AS concerts
FROM concerts
GROUP BY year
ORDER BY year;
```

### Spending by Year

```sql
SELECT strftime('%Y', date) AS year, SUM(ticket_price) AS total_spent, currency
FROM concerts
WHERE ticket_price > 0
GROUP BY year, currency;
```

### Average Rating by Composer

```sql
SELECT composer, AVG(rating) AS avg_rating
FROM programmes
WHERE rating > 0
GROUP BY composer
ORDER BY avg_rating DESC;
```

### Frequent Conductors

```sql
SELECT conductor, COUNT(*) AS times
FROM concerts
WHERE conductor != ''
GROUP BY conductor
ORDER BY times DESC;
```

### Frequent Soloists

```sql
SELECT soloists, COUNT(*) AS times
FROM concerts
WHERE soloists != ''
GROUP BY soloists
ORDER BY times DESC;
```

## Sample Data

The CSV files include sample data to demonstrate the format. Delete or keep as reference when you start logging your own concerts.
