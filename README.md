# Charta

Interactive chart cards for static websites. D3+Plot chart generated based on json, with an R utility to generate it from a long dataframe. Inspired by OWID Grapher. Mainly for use in my other projects -- this is vibecoded so likely not very extendable or particularly nice.

- **R** (`r/`, the package `charta`): `write_chart()` writes `chart_data/{id}.csv` with the data and `chart_data/{id}.json` with the chart specification.
- **JavaScript** (`js/`): `charts.js` turns every `<figure data-chart="id">` on a page into a chart card. A card has a title, a chart/table switch, tabs, a year slider, a facet toggle, a menu to select the categories shown, sources, and CSV and PNG download. A click on a table column header sorts by it: numbers highest first, text A–Z; a second click reverses the order, a third restores the order of the data. It is built on Observable Plot 0.6.17 and d3 7.9.0, served from `js/vendor/` with their ISC licences. There is no build step and no CDN.

The UI text and number formatting are Czech by default, English with `configure({ lang: "en" })`.

## Setup

Add the repository to a site as a git submodule. Use the https URL, because GitHub Pages fetches only public submodules over https:

```sh
git submodule add https://github.com/MatousFiala/charta.git lib/charta
git submodule update --init      # after cloning a site that uses it
git submodule update --remote    # to move to the newest charta
```

Install the R package from the same checkout, so the R and JS halves come from the same commit:

```r
remotes::install_local("lib/charta/r")
library(charta)
```

In the page `<head>`:

```html
<link rel="stylesheet" href="/lib/charta/js/charts.css">
<script src="/lib/charta/js/vendor/d3.min.js"></script>
<script src="/lib/charta/js/vendor/plot.umd.min.js"></script>
<script type="module" src="/assets/charts.js"></script>
```

`assets/charts.js` is the site's own small wrapper:

```js
import { configure, renderAll } from "../lib/charta/js/charts.js";
configure({
  root: new URL("..", import.meta.url),          // chart_data/ and geo/ live in the site root
  logo: new URL("img/logo.svg", import.meta.url), // top right corner of a PNG export
  address: "example.org",                         // after the sources in a PNG export
});
renderAll();
```

### `configure()` options

All of them are optional. The colours default to the Česko v číslech design.

| option | default | meaning |
|---|---|---|
| `lang` | `"cs"` | language of the interface, numbers and dates: `"cs"` or `"en"` (the texts are in `TEXTS` in `js/charts.js`). The titles, labels and data of the charts come from the data folder, so give each language its own `dataDir` |
| `root` | the page's base URL | base URL that `dataDir` and `geoDir` are resolved against |
| `dataDir` | `"chart_data/"` | folder of the `{id}.json` and `.csv` files |
| `geoDir` | `"geo/"` | folder of the map boundaries (GeoJSON) |
| `palette` | blue, red, green, amber, purple, pink, … | colours of the series, in order |
| `muted` | `#c9c5bc` | colour of the series that are not highlighted |
| `colors` | `{ ink, ink2, ink3, bg }` | text colours (primary, secondary, muted) and background of the PNG export |
| `font` | Inter, system-ui, … | CSS `font-family` of the chart text |
| `logo` | none | image URL for the PNG export |
| `address` | `<html data-address>`, else none | text after the sources in the PNG export, e.g. the page address |
| `selectGroups` | none | groups offered at the top of every selection menu, e.g. `{ "Sousedé": ["Česko", "Německo", …], "Státy EU": […] }`. A chart shows those that have at least one of its values |
| `fontCss` | `<link href*="fonts/inter.css">` | the `@font-face` stylesheet embedded in the PNG export |

The module also exports `renderChart(el, id)` for a single figure and `richText(root)` for the `[word::tooltip]` markup in page text. `renderAll(root = document, textRoot = <main>)` runs both.

`charts.css` takes its colours from the page's CSS variables: `--bg`, `--bg-2`, `--line`, `--text-primary`, `--text-secondary`, `--text-muted`, `--accent` and `--hover`. Each has a fallback.

## Charts
`write_chart()` writes `chart_data/{id}.json` and `.csv`; `dir =` changes the folder. Put this anywhere in a page:

```html
<figure data-chart="hdp-realne"></figure>
```

Chart types and their aesthetics (`labeller` = column shown to the reader instead of `field`):

| `type` | required `aes` | optional `aes` |
|---|---|---|
| `line` | `x`, `y` | `colour`, `linetype`, `highlight` |
| `bar` | `x` (category), `y` | `fill` (or `colour`), `highlight` |
| `dot` | `x` (category: one row each, in data order, first on top), `y` | `colour` (one point per series, joined by a grey line), `highlight` |
| `scatter` | `x`, `y` (both numeric: one point per row) | `colour`, `label` (names the point in the tooltip), `highlight` |
| `map` | `geometry` (region code), `fill` | `highlight` |
| `pyramid` | `x` (age), `y` (count), `fill` (the two sides, first value on the left), `frame` (year) | `linetype` |

A `pyramid` shows one value of `frame` at a time, chosen with a slider. It starts at `options$frame`, otherwise at the last frame of the first `linetype` value (the last actual year before a projection). Rows whose `linetype` is not the first value are drawn pale and the value is written next to the year, e.g. "2050 · Projekce ČSÚ". `options$reference` draws that frame as an outline over the others, to compare with.

In a line, bar or dot chart with tabs, each tab draws only the rows that have its `y`, so tabs can also use different rows of the CSV (e.g. one `colour` column per tab, left empty in the other tab's rows).

A projection on a line chart is a `linetype` (e.g. `Skutečnost` / `Projekce ČSÚ`): repeat the last actual year in the projection rows so that the dashed line starts where the solid one ends.

Each aesthetic can have a `format` and a `unit`. A short unit is shown on the axis ticks and in tooltips (`1 000 mld. Kč`); a long one (over 8 characters, e.g. `na 100 000 obyvatel`) goes to the axis title instead, so that it does not crowd every tick.

| `format` | 2005 is shown as | note |
|---|---|---|
| `number` | 2 005 | default for numeric columns |
| `year` | 2005 | on `x` of a line or bar chart it also adds the year slider |
| `percent` | 200 500 % | for shares (0.25 → 25 %); the unit defaults to `%` |

`highlight` points to a TRUE/FALSE column and makes the TRUE rows stand out. It is never shown in a legend or tooltip and needs no label. How it looks depends on what is free:

| chart | no `colour`/`fill` | with `colour`/`fill` |
|---|---|---|
| `line` | highlighted line in colour, the rest grey | highlighted line thicker, the rest thin and paler |
| `bar` | highlighted bar in colour, the rest grey | bold category label (also in facet panels) |
| `dot` | highlighted points in colour, the rest grey | bold category label |
| `scatter` | highlighted points in colour, the rest grey | dark ring around highlighted points |
| `map` | — | dark outline around highlighted regions |

For a line chart without `colour`, lines are told apart by `linetype` and `highlight` only, so several countries need a `colour` aesthetic too.

An aesthetic with `show = FALSE` is still drawn, but gets no legend (for `x`/`y` no axis title) and no row in the data tooltip, e.g. a `linetype` that only tells two sources apart.

In `title` and `subtitle`, and in the text of an article, `[word::tooltip]` underlines the word and shows the tooltip on hover, focus or tap: `"HDP v [paritě kupní síly::Přepočet podle cenových hladin]"`. Elsewhere (axis labels, data note, PNG) only the word is kept.

`source` is a list of sources, each `list(name, dataset, url, retrieved)`. A map credits its boundaries automatically, as their licences require: `geo_sources` (default `getOption("charta.geo_sources", default_geo_sources())`) maps each geo file to its source. The defaults are ČÚZK for SO ORP and okresy and Eurostat GISCO © EuroGeographics for kraje; another file gets no credit until you add it. Sources with the same `name` are shown together, one numbered link per dataset: "Zdroje: ČSÚ (1, 2), Maddison". `data_note` is shown in a tooltip next to the sources.

`tabs` puts a switch into the chart that swaps aesthetics, e.g. between two measures. It is a list of `list(id, label)`; an aesthetic with `tab = "id"` is drawn only in that tab, one without `tab` in every tab. All tabs of a map share `geometry`, and a year `x` is shared too (it drives the year slider); any other `x` can have a `tab`, e.g. wages in Kč in one tab and in % of the average wage in another. The first tab is shown first, and the table and CSV keep all columns. A tab of a line, bar or dot chart can draw as another of these types: `list(id = "progrese", label = "Progrese", type = "bar")`.

```r
tabs = list(list(id = "realna", label = "Reálná"), list(id = "nominalni", label = "Nominální")),
aes = list(
    list(type = "x", field = "year", label = "Rok", format = "year"),
    list(type = "y", field = "mzda_realna", label = "Reálná mzda", unit = "Kč", tab = "realna"),
    list(type = "y", field = "mzda_nominalni", label = "Nominální mzda", unit = "Kč", tab = "nominalni")
)
```

`options = list(...)` in `write_chart()`, all optional:

| option | applies to | meaning |
|---|---|---|
| `y_zero` | line, dot, scatter | start the value axis at zero (default `TRUE` on line, `FALSE` on dot) |
| `y_log` | line | logarithmic y axis |
| `trend` | scatter | `TRUE` adds a least-squares line with its 95 % band |
| `x_zero`, `x_domain` | scatter | start the x axis at zero (default `FALSE`, like `y_zero`); fixed x range |
| `y_domain` | line, bar, dot, scatter | fixed axis range, used exactly as given, e.g. `c(0, 10)`; bars are cut off at its lower end (an axis that does not start at zero). Set on a `y` aesthetic instead, it applies only in that tab |
| `highlight` | line, bar | series drawn in colour, the rest in grey |
| `colour_scheme` | line, bar, dot | ordered series (e.g. wage levels) in shades of one colour, light to dark in data order: any d3 scheme with one hue, e.g. `"blues"`, `"greens"`, `"purples"` |
| `horizontal` | bar | horizontal bars (default: when there are more than 6 text categories) |
| `stack` | bar | `FALSE` puts `fill` groups side by side instead of stacking |
| `totals` | bar | stacked bars: a dark tick at each bar's net total (negative parts subtracted) |
| `sort` | bar | `"desc"` or `"asc"` by value (stacked bars: by their total). Set on a `y` aesthetic instead, it applies only in that tab |
| `sort_last` | bar, dot | categories kept at the end of a sorted chart (and of each facet panel), e.g. `"Ostatní"` |
| `sort_by` | dot | a value of the `colour` column: rows ordered by that series (lowest on top; highest with `sort = "desc"`), again in each tab |
| `range` | dot | `c(from, point, to)`, three values of the `colour` column: each row (each year, when `x` is a year) becomes a line from `from` to `to` with end caps and a point at `point`; highlighted rows in colour, the rest grey; the tooltip lists every series |
| `timeline` | line, bar | `FALSE` hides the year slider |
| `from` | line, bar | year where the year slider starts; the reader can move it back to the first year |
| `frame`, `reference` | pyramid | first frame shown; a frame drawn as an outline over the others |
| `filter_latest` | all | name of a time column; only its newest period is drawn |
| `scheme`, `reverse` | map | colour scheme (default `"blues"`; any Observable Plot scheme, or a list of colours, e.g. `c("#d6453d", "#ffffff", "#2e9a4f")`) and its direction. One-hue schemes (`blues`, `greens`, `greys`, `oranges`, `purples`, `reds`) skip their palest 20 %, so low values do not vanish into the page; the maps use these, darker = more |
| `midpoint` | map | two-sided colour scale around this value, e.g. `0` for a change (default scheme `"rdylgn"`) |
| `fill_domain` | map | fixed range of the colour scale, e.g. `c(-0.15, 0.15)`; values outside get the end colours |
| `geo`, `geo_key` | map | file in `geo/` (default `kraje.geojson`) and the feature property matched to `geometry` (default `NUTS_ID`). Features without that property are drawn as plain lines, e.g. the frame of a cutout |
| `projection` | map | default `"mercator"` |
| `facet` | line, bar, dot | `TRUE` adds a toggle that splits the chart into one small chart per series (by `colour` on a line or dot chart, by `fill` on a bar chart), three across; each panel is titled with its series name. Bars over categories (e.g. countries) and dot charts become horizontal bars in each panel, sorted highest first |
| `panels` | bar | a text column: horizontal bars in one titled panel per value of it, below each other, with a shared value axis and one legend |
| `facet_columns` | line, bar, dot | at most this many panels across (default 3) |
| `facet_scale` | line, bar, dot | `"independent"` (default): each panel its own y axis, to show each series' trend; `"shared"`: every panel on the same axis, so sizes can be compared |
| `select` | line, bar, dot, scatter | the selection menu (see below): `FALSE` turns it off, `TRUE` shows it for two values too, `"column"` lists the values of that aesthetic's column |
| `select_default` | line, bar, dot, scatter | values shown at first, e.g. `c("Česko", "Německo", "EU")` (default all) |
| `select_groups` | line, bar, dot, scatter | groups offered at the top of the selection menu, e.g. `list("Sousedé" = c("Česko", "Německo", …))` |
| `height` | all | chart height in px |
| `annotations` | line, bar, dot, scatter | reference lines, see below |

**Value axis.** The axis ends at a tick at or above the highest value (annotations included), so there is always a grid line above the data. `y_domain` overrides this.

**Selection menu.** A chart with at least three categories gets a "Výběr" button with a list of checkboxes, where the reader chooses which of them are drawn. It lists the text categories of a bar or dot chart (e.g. one bar per country), else its colour series; the `colour` of a line chart; the `colour` of a scatter plot, else its `label`. The selection also applies to the facets, the table and the PNG; the CSV stays complete. With `select_default` the data can hold many countries and the chart open with a few; the menu then lists them alphabetically, while the chart keeps its own order:

```r
options = list(select_default = c("Česko", "Slovensko", "Německo", "EU"))
```

A list of more than 8 values gets a search field, which ignores case and diacritics ("cesko" finds "Česko"); Enter ticks the first match. Above the list, a button for each group selects just that group, e.g. "Sousedé" or "Státy EU". Groups for the whole site go to `configure({ selectGroups })`; a chart can add its own with `select_groups`, which wins over a site group of the same name. A group appears only when the chart has at least one of its values, and selects just those.

A series keeps its colour whatever is selected; those in `select_default` take the first colours of the palette. Maps, pyramids and the `colour` of a `range` chart have no menu.

A `colour` or `fill` aesthetic can fix the colour of each series with `colours`, e.g. `list(type = "fill", field = "polozka", colours = list("Příjmy" = "#2F6DB5", "Výdaje" = "#eb6834"))`; series not listed take the palette colour of their position. Facet panels use the same colours.

`fill_log = TRUE` on a map gives a logarithmic colour scale (ticks at 1, 2 and 5 × 10ⁿ; the legend title gets "(barva dle logaritmické škály)"), for counts that span orders of magnitude; every value must be above zero.

On a map, `scheme`, `reverse`, `midpoint`, `fill_domain` and `fill_log` can also be set on a `fill` aesthetic, where they override `options`. That gives each tab its own colour scale, e.g. `list(type = "fill", field = "exekuce", tab = "exekuce", scheme = "oranges")`.

`annotations` draws dashed reference lines with a label along them: `list(x = ...)` is a vertical line at a value of `x` (for bars, one of the categories), `list(y = ...)` a horizontal line at a value of `y`. A vertical line has vertical text, a horizontal one horizontal text above its right end. `dash = FALSE` makes the line solid; `label` is optional. `align` = `"top"` (default), `"centre"` or `"bottom"` places the label along a vertical line; for a horizontal line it puts the label above, on or below the line. Lines outside the years chosen with the slider are not drawn. With `tab = "..."` a line is drawn only in that tab. `point` adds a dot on the line at that value of the other axis, e.g. `list(y = 1000, point = 2010)`. `from` starts a horizontal line at that year on a line chart, e.g. a target that came into force: `list(y = 2, from = 2010)`; its label then stands at that start, `offset` pixels further from the line if the data are in the way. On horizontal bars, `outside = TRUE` writes the label horizontally above the bars instead of across them.

A pair of values, `list(x = c(from, to))` or `list(y = c(from, to))`, draws a span instead: a grey band behind the data, like recession bars (a recession, a reform period), with its label horizontal inside it, at the top of an x span, left-aligned and wrapped to the width of the band (`align = "bottom"` or `"centre"` moves it) and at the right end of a y span. A span is cut at the edge of the years chosen with the slider. Spans work on line, dot and scatter charts, not on bars.

```r
options = list(annotations = list(
    list(x = 2008, label = "Finanční krize"),
    list(x = 2020, label = "Covid"),
    list(x = c(2008, 2009), label = "Recese"),
    list(y = 0.05, label = "Cíl", dash = FALSE, align = "bottom")
))
```

`write_geo(dir = "geo")` downloads the kraje boundaries (Eurostat GISCO) into `geo/kraje.geojson`; its `NUTS_ID` equals the ČSÚ kraj code (`CZ010`, …). It also writes `geo/orp.geojson` (správní obvody ORP from the `RCzechia` package, simplified; needs `sf`), used with `options = list(geo = "orp.geojson", geo_key = "KOD_ORP")`; `KOD_ORP` equals the ČSÚ ORP code, Praha is `1000`. And `geo/okresy.geojson` (okresy, same source), used with `options = list(geo = "okresy.geojson", geo_key = "KOD_LAU1")`; `KOD_LAU1` equals the okres code in DataStat (`CZ0201`, …), Praha is `CZ0100`.

**PNG export.** "Stáhnout PNG" draws the chart again off screen at a fixed width (760 px, at 2× resolution), so an export has the same proportions whatever the screen it came from. Title, subtitle (with the current tab) and sources wrap onto several lines; legends and facet panels are included, and the chart text uses the embedded Inter.

## Claude Code skill
`skill/` is a Claude Code skill with the editorial rules for charts and the text around them: titles, subtitles, labels, sources, data notes, Czech typography and a consistency checklist. To use it in a site, link it into the site's skills:

```sh
mkdir -p .claude/skills && ln -s ../../lib/charta/skill .claude/skills/charta
```
