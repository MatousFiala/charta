---
name: charta
description: House rules for Charta chart cards (write_chart() in R + charts.js) and the Czech text around them. Use when adding or editing a write_chart() call; when writing a chart's title, subtitle, axis/legend/tab labels, sources or data note; when writing article text that comments on a chart; or when reviewing charts and texts for consistency.
---

# Charta: charts, labels and text

Charta turns an R `write_chart()` call into `chart_data/{id}.json` + `.csv`, which `charts.js` renders into any
`<figure data-chart="id">`. **Mechanics** (chart types, aesthetics, every option, tabs, annotations, maps, PNG
export) are documented in the library's `README.md`: read it before using an option you have not used before. This
skill covers the **editorial rules**: what goes where and how it is worded. They were set while building Česko v
číslech and are meant to carry over to any Czech data site that uses Charta.

`references/ceskovcislech-terms.md` lists the topic-specific wording decided for Česko v číslech: use it there, and
as a model for the glossary of another project.

## Workflow

- **Edit the R, never the JSON.** `chart_data/` is generated; a fix in the JSON is lost on the next run. Rerun the
  script after changing it and check the CSV/JSON it wrote.
- **New charts: the author writes the reader-facing text.** While building a chart, leave `title`, `subtitle`,
  `data_note` and aesthetic labels empty (`""`) and put your suggestion in a comment on the same line
  (`title = "", # "Nájemné"`). Exceptions you may fill in yourself: a year axis labelled `"Rok"`, and the year of a
  single-year chart built with `str_glue(... {max(df$year)})`. Once the author has written the text, keep your
  older suggestion in the comment.
- **Never hard-code a year that comes from the data.** Single-year charts, maps and "last N years" ranges take
  their years from the data (`max(df$year)`), so a rerun with new data stays correct.
- **Share one source object per dataset** (`csu_src <- function(dataset, tabulka) ...`), so the same dataset is
  cited the same way in every chart.

## Titles

- Short noun phrase naming **what** is shown: `Reálné HDP`, `Míra nezaměstnanosti`, `Index závislosti`.
- **No country and no period.** Drop "v ČR", "České republiky" and "od roku 1990": the site is about one country
  and the axis and slider show the range. Keep a period only when it is the point of the chart
  (`Změna počtu obyvatel v posledních 10 letech`).
- Regional charts: `X v krajích`, `X podle SO ORP`, `X podle okresů`.
- International comparisons: `X ve srovnání s vybranými zeměmi`, always this phrase. Leave the data publisher
  (OECD, …) out of the title; the source line names it.
- No two charts on a site share a title.

## Subtitles

Formula: **what exactly is measured** + **the year, for single-year charts and maps** + **"skutečnost a projekce
ČSÚ" or "odhad", only when the chart contains a projection or estimate**.

- No unit at the end (`, %`, `, mld. Kč`): the axis has it, and a tabbed chart would show the wrong one in another
  tab.
- Method, coverage and caveats go to the data note, not the subtitle. When you shorten a subtitle, move what you
  removed to the data note unless it is already there.
- Every map states its year: `podle kraje v roce 2025`, `k 31. 12. 2025`. Use the singular "podle kraje" and
  "podle SO ORP".
- Explain a technical term the first time it appears with an inline tooltip: `[term::explanation]`. It works in
  titles, subtitles and article text and is shown as plain text in the PNG. Write the explanation as a full
  sentence or definition (`[míra nezaměstnanosti::Podíl lidí v pracovní síle, kteří si hledají práci, ale v danou
  chvíli žádnou nemají]`). Every SO ORP map carries the same SO ORP tooltip. Define the term once and reuse it from
  a shared R variable (`orp_subtitle`).
- A subtitle may say how to read the colours when that is not obvious (`Vyšší&nbsp;=&nbsp;horší`) or add one
  sentence of context that the author asked for. Do this rarely.
- Keep grammatical agreement in lists of attributes (`očištěné … a přepočtené`, not `očištěné … přepočteno`).

## Labels: axes, legends, tabs, table

- **Czech, sentence case**, no raw column names. Every column the table shows comes from an aesthetic (or from
  `options$table`), so every aesthetic with data needs a label. The table drops `highlight` columns and puts key
  columns (x, geometry, frame) first.
- Name a map region by its name, not its code: use `labeller = "orp_nazev"` on the `geometry` aesthetic.
- **Units belong in `unit`, not in the label.** Write label `Výdaje`, unit `% HDP`. If the unit were in the label,
  the table would print `Výdaje (% HDP) (%)`. A long unit (over 8 characters, e.g. `na 100 000 obyvatel`) moves
  to the axis title by itself.
- Shares: `format = "percent"` on values from 0 to 1, with a label starting with `Podíl …`. Never use "Procento …"
  or a trailing ", %".
- Real and nominal values: label `Reálné X` and `Nominální X` (`Reálné příjmy`, not `Příjmy v cenách roku 2020`).
  All real values on a site use one base year (`ceny roku 2020`, without "z"). If an article needs another base
  year, the author decides that explicitly.
- **Tab name = label of what the tab shows.** If the tab says `% výdajů`, the axis says `% výdajů` too.
- **Tab order:** Reálné (ceny roku 2020) → Nominální → shares (% …). A single-year money tab is called `mld. Kč`.
- Legends and facet titles must be short enough to print as facet panel titles. Shorten them in the data; do not
  append values to them (`Nezvládne nečekaný výdaj`, not `… 18.2%`).
- Age groups: `0–14`, `15–64`, `65+`, `80+` (write `AGE+`, not "a více let"). In a tooltip, add `let`.
- Colour/fill aesthetic for countries: label `Země`, also when EU or Svět are among them.
- Keep every label that names the same quantity identical across charts (`Celková sazba`, `% průměrné mzdy`).
- Round displayed money to a sensible precision (wages to the nearest 1 000 Kč).
- Pick the unit a reader can picture: per mille (‰) for infant mortality, plain numbers "na 100 osob" for a
  dependency ratio.

## Sources

`source = list(list(name, dataset, url, retrieved))`. Sources with the same `name` are grouped into one entry with
a link per dataset: "ČSÚ (1, 2)".

- **`name` = the institution, in its usual Czech short form:** `ČSÚ`, `MF ČR`, `MMR`, `ÚZIS`, `Eurostat`, `OECD`,
  `MMF`, `Světová banka`, `WHO`, `Deloitte`, `Maddison Project`, `WID`, `Washington University`. Name the
  publisher, not the portal (`MF ČR`, with `Monitor státní pokladny – …` as the dataset).
- **`dataset` = the dataset's official title, followed by its code in parentheses**: `Míra inflace (CEN0101H)`,
  `At-risk-of-poverty rate (ilc_li02)`. International datasets keep their English title.
- An aggregator is not a source. Data that came through Our World in Data are cited to the original publisher,
  with `(přes Our World in Data)` in the dataset string.
- In dataset names, use an en dash with spaces (` – `), never ` - `.
- List every input of a derived series: the population weights, the inflation index used to deflate, the
  exchange rate.
- Map boundaries are credited automatically (`geo_sources`); a new geo file needs an entry there.

## Data notes

The data note opens from a link next to the sources, as a tooltip, so it must read well as a short paragraph.

- **Lead with the one sentence the reader needs**: what the number is and how it was derived. Caveats come next,
  and code lists (MKN-10, NACE, COFOG) go at the end in parentheses.
- Aim for under ~60 words. Split anything longer, or move it into the article text.
- Use the legend's exact category names when you explain them.
- State what the chart leaves out or joins: spliced sources and the year they meet, gaps, territory ("na území
  dnešního Česka"), the base year and which index was used for real values ("indexem spotřebitelských cen ČSÚ"),
  exchange rates, an incomplete last year ("Rok 2026: průměr 3 čtvrtletí").
- Explain non-obvious conventions: sign conventions, why a share is of costs and not of the wage, why a value looks
  wrong but isn't (`1 $ PPP = 12,07 Kč`).
- Write age-standardisation as "originální dataset standardizoval … kvůli mezinárodní srovnatelnosti", not as if
  the site had done it.
- Charts without a note show no "Poznámka k datům" link. That is fine, but most charts have something worth one
  line.

## Chart choices and colours

- **Projections** are a `linetype` (`Skutečnost` / `Projekce ČSÚ`). Repeat the last actual year in the projection
  rows so that the dashed line continues from the solid one. A `linetype` that only separates sources gets
  `show = FALSE`.
- **Highlight the home country** with a `highlight` aesthetic (TRUE/FALSE column, e.g. `cesko`) in every
  comparison. Make it blue when the colours are free.
- **Comparisons with many countries** open with a few: put them all in the data and set `select_default` to the ones
  the text talks about, always including Česko. The reader adds others from the "Výběr" menu.
- `Ostatní` always comes last (`sort_last = "Ostatní"`), also in sorted bars and facets.
- Ordered categories (wage levels, age groups) get a one-hue `colour_scheme`, light to dark.
- **Maps:** use one-hue gradients, with darker meaning more. Never use viridis. Use a two-sided scale
  (`midpoint`) for changes, with **red meaning an increase in something bad**, e.g. rents. Keep the low end of
  the scale distinguishable from the page background.
- Fixed colours for recurring meanings: `Příjmy` blue `#2F6DB5`, `Výdaje` orange `#eb6834`, `Schodek` red
  `#D7141A`, `Přebytek` green `#1E9E77`.
- Fold closely related views into **tabs** of one chart (`Podíl na úmrtích` / `Počet úmrtí`) rather than two
  charts. Add `facet = TRUE` when many series overlap.
- Use few annotations. Draw a period as a grey span (`x = c(from, to)`) and an event as a dashed line, with a
  short label.

## Czech typography

These rules apply in labels, notes, sources and article text.

- Sentence dash: an **en dash with spaces**, ` – `. Never `--`; in R strings it is not converted.
- Ranges: an **en dash without spaces**, `2015–2025`, `0–14`, `12–13 tisíc`. In prose, `od 50 % do 250 %` or
  `50 % až 250 %`. Never a hyphen.
- Quotes: `„…“`, never `"…"`.
- A non-breaking space between a number and its unit, and inside fixed pairs: `54 m²` in R and `54&nbsp;m²` in
  HTML/Markdown; `1 000` (charts.js formats numbers in `cs-CZ` itself); `Vyšší&nbsp;=&nbsp;horší`. Write `%` with a
  space: `30 %`.
- Ellipsis: `…`. Use no exclamation marks.
- Write ordinals and decades in the Czech way: `90. let`, `1. 7.`, `31. 12. 2025`.

## Article text around charts

- **Each paragraph adds context the chart cannot show**: a cause, a comparison, a turning point, a number to
  remember. "X vzrostlo od roku 2010" is useless. "X vzrostlo po zrušení superhrubé mzdy v roce 2021" is
  useful. Name crises and reforms explicitly (finanční krize 2008, covid 2020, energetická krize 2022) instead of
  listing bare years.
- **Check every number in the text against the chart's CSV** before writing it (e.g. 594 960 / 13 552 = 44krát,
  not 43krát). Make claims that the chart's selection supports: if the chart shows only selected countries, do
  not claim "nejvyšší v OECD".
- Prefer short sentences: at most one aside per sentence. Avoid nested clauses and repeated words, and split a
  definition from its alternatives.
- Define an abbreviation once, at its first use in the article (`daň z příjmů fyzických osob (DPFO)`).
- Notes inside the text are written in italics with `Pozn.:` (`*Pozn.: WID používá jinou metodiku než Eurostat …*`).
- Section headings are **questions** (`## Jak dostupné jsou nájmy?`). The first section of an article has no
  heading.
- Keep each paragraph right above the chart it comments on, and move a paragraph that describes a different chart.
- Say what the reader may misread: average vs median, gross vs net, flats vs households, census years that are
  not evenly spaced, periods of unequal length.

## Consistency review

When asked for a consistency review, check these points, cite each finding by its number, and write the findings
to a Markdown file with one `#` per article and one `##` per chart or paragraph. Do not edit anything until the
author answers, and then record the author's decisions in the project glossary.

1. **Sources**: each institution named the same way, dataset codes present, dashes normalised.
2. **Wording**: one term per concept across the site (country, units, real/nominal, regions, age groups).
3. **Table columns**: Czech, sentence case, no raw names, codes or `true/false` columns, no doubled units.
4. **Titles and subtitles**: follow the formulas above, with no country or period in titles and the year in every
   map.
5. **Data notes**: readable, short, and using the legend's terms.
6. **Dashes and typography**: `--`, hyphen ranges, straight quotes, missing non-breaking spaces.
7. **Awkward phrasing**: nested clauses, repeated words, broken agreement, typos.
8. **"Useless" comments**: text that only restates the chart without context.
9. **Confusing or wrong for readers**: numbers that don't match the CSV, claims the chart can't support, missing
   definitions, sign conventions.

Check every number you quote in the report against `chart_data/*.csv`.
