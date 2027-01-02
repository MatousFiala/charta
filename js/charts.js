// Charta: renders every <figure data-chart="id"> from {dataDir}{id}.json + its CSV.
// The JSON is written by write_chart() in the charta R package (r/ in this repository).
// Needs d3 7.9.0 and Observable Plot 0.6.17 on `window` (js/vendor/, loaded as plain scripts before this module)
// and the styles in js/charts.css.
//
//   import { configure, renderAll } from "./charta/js/charts.js";
//   configure({ root: "/", logo: "/img/logo.svg", address: "example.org" });
//   renderAll();
const { d3, Plot } = window;

// ---------- configuration (see configure()) ----------
let ROOT = new URL(".", document.baseURI); // chart_data/ and geo/ are resolved against it
let DATA_DIR = "chart_data/", GEO_DIR = "geo/";
// series colours: blue and red of the Czech flag, then green, amber, purple, pink
let PALETTE = ["#2F6DB5", "#D7141A", "#1E9E77", "#E3A008", "#7A5CC8", "#E87BA4", "#008300", "#eb6834", "#8a5a2b", "#5c6670"];
let MUTED = "#c9c5bc";
let INK = "#161616", INK_2 = "#45433E", INK_3 = "#6B675F", BG = "#FBFAF7"; // match --text-*, --bg of the page
const DASHES = [null, "6 4", "2 3", "10 4 2 4"];
let FONT = '"Inter", system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
let LOGO = null; // URL of the image in the top right corner of a PNG export
let ADDRESS = null; // shown after the sources of a PNG export, e.g. "example.org/page"
let FONT_CSS = null; // URL of the @font-face CSS embedded in a PNG export (else a stylesheet link to fonts/inter.css)
let LANG = "cs"; // language of the interface and of the numbers and dates: a key of TEXTS
let SELECT_GROUPS = {}; // groups of values offered at the top of every selection menu, e.g. { "Sousedé": ["Česko", …] }

// ---------- texts of the interface ----------
// One set per language; T is the one in use. locale: for numbers and sorting, dates: options of toLocaleDateString()
const TEXTS = {
  cs: {
    locale: "cs-CZ", dates: {}, percentGap: "\u00a0",
    noData: "Bez dat", logScale: "(barva dle logaritmické škály)",
    range: (label, from, to, mid) => `${label}: čára ${from} až ${to}, bod ${mid}`,
    source: "Zdroj", sources: "Zdroje", updated: "Aktualizováno", dataNote: "Poznámka k datům",
    fromYear: "Od roku", toYear: "Do roku", year: "Rok",
    groups: "Skupiny", noMatch: "Nic nenalezeno", searchHint: "Hledat…", search: "Hledat",
    pickTitle: "Vybrat zobrazené položky", pick: "Výběr", pickMenu: "Zobrazené položky",
    pickAll: "Vybrat vše", pickNone: "Zrušit vše", pickDefault: "Výchozí výběr",
    pickEmpty: "Vyberte alespoň jednu položku.", pickNoData: "Pro tento výběr nejsou žádná data.",
    facetTitle: "Samostatný graf pro každou řadu", facet: "Rozdělit",
    chart: "Graf", table: "Tabulka", measure: "Zobrazený ukazatel",
    png: "Stáhnout PNG", csv: "Stáhnout data (CSV)",
    failed: (id, message) => `Graf „${id}“ se nepodařilo načíst (${message}).`,
  },
  en: {
    locale: "en-GB", dates: { day: "numeric", month: "short", year: "numeric" }, percentGap: "",
    noData: "No data", logScale: "(logarithmic colour scale)",
    range: (label, from, to, mid) => `${label}: line from ${from} to ${to}, dot at ${mid}`,
    source: "Source", sources: "Sources", updated: "Updated", dataNote: "Note on the data",
    fromYear: "From year", toYear: "To year", year: "Year",
    groups: "Groups", noMatch: "Nothing found", searchHint: "Search…", search: "Search",
    pickTitle: "Choose what is shown", pick: "Selection", pickMenu: "Items shown",
    pickAll: "Select all", pickNone: "Clear all", pickDefault: "Default selection",
    pickEmpty: "Select at least one item.", pickNoData: "There are no data for this selection.",
    facetTitle: "A separate chart for each series", facet: "Split",
    chart: "Chart", table: "Table", measure: "Indicator shown",
    png: "Download PNG", csv: "Download data (CSV)",
    failed: (id, message) => `The chart “${id}” could not be loaded (${message}).`,
  },
};
let T = TEXTS[LANG];

// Every option is optional; colours default to the Česko v číslech design.
//   lang      language of the interface, numbers and dates: "cs" (default) or "en"; the texts of the charts
//             themselves come from their data, so each language needs its own dataDir
//   root      base URL of the data (a string or URL; default: the page's base URL)
//   dataDir   folder of the {id}.json + .csv files, relative to root (default "chart_data/")
//   geoDir    folder of the map boundaries, relative to root (default "geo/")
//   palette   series colours; muted: colour of the non-highlighted series
//   colors    { ink, ink2, ink3, bg }: text (primary, secondary, muted) and background of the PNG export
//   font      CSS font-family of the chart text
//   logo      image URL for the PNG export (none by default)
//   address   text after the sources in the PNG export (default: <html data-address="…">, else none)
//   fontCss   URL of the @font-face CSS embedded in the PNG export
//   selectGroups  { name: [values] }: groups offered at the top of the selection menu ("Sousedé", "Státy EU", …);
//             a chart shows those that have at least one of its values
export function configure(o = {}) {
  if (o.lang != null) {
    if (!TEXTS[o.lang]) throw new Error(`unknown language "${o.lang}" (known: ${Object.keys(TEXTS).join(", ")})`);
    LANG = o.lang;
    T = TEXTS[LANG];
  }
  if (o.root != null) ROOT = new URL(o.root, document.baseURI);
  if (o.dataDir != null) DATA_DIR = o.dataDir.replace(/\/?$/, "/");
  if (o.geoDir != null) GEO_DIR = o.geoDir.replace(/\/?$/, "/");
  if (o.palette) PALETTE = o.palette;
  if (o.muted) MUTED = o.muted;
  if (o.colors) ({ ink: INK = INK, ink2: INK_2 = INK_2, ink3: INK_3 = INK_3, bg: BG = BG } = o.colors);
  if (o.font) FONT = o.font;
  if (o.logo !== undefined) LOGO = o.logo && String(o.logo);
  if (o.address !== undefined) ADDRESS = o.address;
  if (o.fontCss !== undefined) FONT_CSS = o.fontCss && String(o.fontCss);
  if (o.selectGroups) SELECT_GROUPS = o.selectGroups;
}

// ---------- formatting ----------
// Every aesthetic may carry a `format` (see write_chart() in R/utils.R):
//   number  2005 -> "2 005" (default for numeric columns)
//   year    2005 -> "2005"
//   percent 0.25 -> "25 %"  (a share; the unit defaults to "%")
// (as written in Czech; in English "2,005" and "25%")
const NBSP = "\u00a0";
const number = (v, digits) => v.toLocaleString(T.locale, { maximumFractionDigits: digits });
const date = (v) => new Date(v).toLocaleDateString(T.locale, T.dates);
const FORMATS = {
  // ticks keep their precision, values are rounded to about three significant digits
  number: (v, tick) => number(v, tick ? 3 : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2),
  year: (v) => (Number.isInteger(v) ? String(v) : ""),
  percent: (v, tick) => FORMATS.number(v * 100, tick),
};
const unitOf = (a) => a?.unit || (a?.format === "percent" ? "%" : null);

// Formats value `v` of aesthetic `a`; `unit` appends the unit ("1 000 mld. Kč"), `tick` is for axis ticks
function fmt(a, v, { unit = false, tick = false } = {}) {
  if (v == null || v === "") return "–";
  if (v instanceof Date) return date(v);
  if (typeof v !== "number") return String(v);
  const text = (FORMATS[a?.format] ?? FORMATS.number)(v, tick);
  return unit && text && unitOf(a) ? text + (/^[%‰]$/.test(unitOf(a)) ? T.percentGap : NBSP) + unitOf(a) : text;
}
// a long unit ("na 100 000 obyvatel") would crowd every tick: it goes to the axis title instead
const longUnit = (a) => (unitOf(a)?.length ?? 0) > 8;
const tickOf = (a) => (v) => fmt(a, v, { unit: !longUnit(a), tick: true });
const axisLabel = (a) => (longUnit(a) ? `${a.label} (${unitOf(a)})` : a.label);
// a label that already says "%" ("% HDP", "Výdaje (% HDP)") does not get the default "(%)" again
const withUnit = (a) => (unitOf(a) && (a.unit || !String(a.label).includes("%")) ? `${a.label} (${unitOf(a)})` : a.label);
// Columns no aesthetic describes are shown as they are
const raw = (v) => (v == null || v === "" ? "–" : v instanceof Date ? date(v) : String(v));

// ---------- value axes ----------
// Every value axis ends at a tick at or above the highest value, so there is always a grid line above the data.
// The ticks are passed to Plot as an array: the axis and the grid then use the very ticks the domain was made from.
const measure = document.createElement("canvas").getContext("2d");

// `hi` raised to the next tick of about `count` ticks from `lo` (like d3's nice(), but the lower end stays)
function raiseTop(lo, hi, count) {
  // rounded shares can add up to 1.0001: an excess too small to see (under half a pixel) does not need another tick
  const slack = (hi - lo) * 5e-4;
  for (let i = 0, last; i < 10; i++) {
    const step = d3.tickIncrement(lo, hi, count); // a negative step means 1 / -step
    if (!step || !Number.isFinite(step) || step === last) break;
    hi = step > 0 ? Math.ceil((hi - slack) / step) * step : Math.ceil((hi - slack) * -step) / -step;
    last = step;
  }
  return hi;
}

// Range of the axis before rounding; null when there are no values
function valueRange(values, o, zero) {
  const [lo, hi] = o.y_domain ?? d3.extent(values);
  if (lo == null) return null;
  return o.y_domain || !zero ? [lo, hi] : [Math.min(0, lo), Math.max(0, hi)];
}

// {domain, ticks} of a vertical value axis with about `count` ticks. options.y_domain is kept as it is
function valueScale(a, values, o, { zero = true, log = false, count = tickCount(o) } = {}) {
  const range = valueRange(values, o, zero && !log);
  if (!range) return {};
  let [lo, hi] = range;
  if (log && lo > 0) {
    // 1, 2 and 5 × 10^k, fewer (1 and 3, then 1) when there would be too many
    for (const steps of [[1, 2, 5], [1, 3], [1]]) {
      const all = d3.range(Math.floor(Math.log10(lo)), Math.ceil(Math.log10(hi)) + 1).flatMap((k) => steps.map((m) => +`${m}e${k}`));
      const top = o.y_domain ? hi : all.find((t) => t >= hi);
      const ticks = all.filter((t) => t >= lo && t <= top);
      if (ticks.length < 2) break; // a narrow range: ticks as on a linear axis
      if (ticks.length <= count || steps.length === 1) return { domain: [lo, top], ticks };
    }
  }
  if (!o.y_domain) hi = raiseTop(lo, hi, count);
  return { domain: [lo, hi], ticks: d3.ticks(lo, hi, count) };
}
// one tick per 35 px of a plot `height` px high (Plot's own density)
const tickCount = (o, height = o.height ?? 400, marginBottom = 30) => Math.max(2, (height - 32 - marginBottom) / 35);

// {domain, ticks, right} of a horizontal value axis, labels side by side: as many ticks as fit `avail` px (a count
// would only be a hint, and d3 may return more ticks than that). right = margin that holds half of the last label.
// raise = false only picks the ticks and leaves the range alone
function fitScale(a, values, o, avail, { zero = true, raise = true } = {}) {
  const range = valueRange(values, o, zero);
  if (!range) return { ticks: 2, right: 20 };
  const [lo, hi] = range;
  measure.font = `13px ${FONT}`;
  const textWidth = (t) => measure.measureText(tickOf(a)(t)).width;
  const at = (n) => {
    const top = raise && !o.y_domain ? raiseTop(lo, hi, n) : hi;
    const ticks = d3.ticks(lo, top, n);
    return { domain: [lo, top], ticks, right: Math.max(20, Math.ceil(textWidth(ticks.at(-1) ?? top) / 2) + 4) };
  };
  // at least two ticks: a count of 1 can step past the end of the data (0–716 → step 1000) and leave only 0,
  // i.e. no labels and no grid at all
  let fallback = null;
  for (let n = Math.max(2, Math.floor(avail / 60)); n >= 1; n--) {
    const scale = at(n);
    if (scale.ticks.length < 2) continue;
    fallback = scale;
    if (scale.ticks.length * (d3.max(scale.ticks, textWidth) + 16) <= avail) return scale;
  }
  return fallback ?? at(2);
}

// Left margin that fits the widest tick label of a value axis
function axisMargin(a, ticks) {
  measure.font = `13px ${FONT}`;
  return Math.ceil(d3.max(ticks ?? [], (t) => measure.measureText(tickOf(a)(t)).width) ?? 34) + 14;
}

// ---------- small DOM helper ----------
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, "");
    else if (v != null && v !== false) el.setAttribute(k, v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

// ---------- inline tooltips: "HDP v [paritě kupní síly::Přepočet podle cenových hladin]" ----------
// "::" or "|" separates the word from its tooltip; Markdown needs "::", since a "|" there starts a table
const TERM = /\[([^\[\]|]+?)(?:\||::)([^\[\]]+)\]/g;
const plain = (text) => String(text ?? "").replace(TERM, "$1"); // where a tooltip cannot be shown (SVG, PNG)
let terms = 0;

// Text with its [word|tooltip] parts turned into underlined words that show the tooltip
function rich(text) {
  const parts = String(text ?? "").split(TERM); // [text, word, tooltip, text, word, tooltip, ...]
  return parts.map((part, i) => {
    if (i % 3 === 0) return part;
    if (i % 3 === 2) return null; // the tooltip, used together with its word
    const id = `chart-term-${++terms}`;
    const tip = h("span", { class: "chart-term-tip", role: "tooltip", id }, parts[i + 1]);
    const place = () => { // keep the tooltip inside the chart card (or, in article text, the text column)
      tip.style.left = "0";
      const card = (term.closest(".chart-card") ?? term.parentElement)?.getBoundingClientRect();
      if (!card) return;
      const box = tip.getBoundingClientRect();
      const shift = Math.max(card.left - box.left, Math.min(0, card.right - box.right));
      tip.style.left = `${shift}px`;
    };
    const term = h("span", {
      class: "chart-term", tabindex: 0, "aria-describedby": id,
      onmouseenter: place, onfocus: place,
      onkeydown: (e) => e.key === "Escape" && term.blur(),
    }, part, tip);
    return term;
  });
}

// ---------- shared plot pieces ----------
const shown = (a) => a && a.show !== false; // aes with show = false: no legend, no axis title, no tooltip row
const label = (a) => a.labeller ?? a.field; // column shown to the reader
const base = (o, width) => ({
  width,
  height: o.height,
  marginTop: 32, // room for the y-axis label above the chart
  style: { fontFamily: FONT, fontSize: "13px", overflow: "visible" },
});

// Tooltip text: one line per aesthetic, e.g. "Rok: 2020"
function tipText(aes) {
  const seen = new Set();
  const rows = aes.filter((a) => shown(a) && !seen.has(label(a)) && seen.add(label(a)));
  return (d) => rows.map((a) => `${a.label}: ${fmt(a, d[label(a)], { unit: true })}`).join("\n");
}

// The `highlight` aesthetic marks rows to emphasise (TRUE/FALSE or 1/0 column). How they stand out depends on
// what is free: by colour (the rest goes grey), or, when colour already means something, by weight:
// thicker lines, undimmed bars, outlined regions. Returns null when the chart has no highlight.
const isOn = (v) => v === true || v === 1 || /^(true|1)$/i.test(String(v));
const highlighter = (A) => (A.highlight ? (d) => isOn(d?.[A.highlight.field]) : null);

// The values of a categorical column in the order they take their colours: as in the data, but the values shown by
// default (options.select_default) come first, so that a few countries out of many get the first palette colours;
// not with a colour_scheme, whose shades follow the order of the data. `hi` (line charts): series whose rows are
// all highlighted come before everything else
function seriesOrder(all, a, o, hi) {
  const field = label(a);
  let values = [...new Set(all.map((d) => d[field]))];
  const front = (test) => { values = [...values.filter(test), ...values.filter((v) => !test(v))]; };
  if (o.select_default != null && !o.colour_scheme) {
    const first = new Set([o.select_default].flat().map(String));
    front((v) => first.has(String(v)));
  }
  if (hi) {
    const partly = new Set(all.filter((d) => !hi(d)).map((d) => d[field]));
    front((v) => !partly.has(v));
  }
  return values;
}

// Whether a value of the column is chosen in the selection menu (o.picked, set by renderChart)
const isPicked = (a, o, v) => o.picked?.field !== label(a) || v == null || o.picked.values.has(v);

// Colour scale for a categorical column, with optional highlighting. `all` = the whole dataset: a series keeps its
// colour whatever is selected, and the legend lists the selected ones
function colourScale(all, a, o, hi) {
  const values = seriesOrder(all, a, o, hi);
  const domain = o.highlight ? values.filter((v) => [o.highlight].flat().includes(v)) : values;
  const shades = a.colours ? null : gradient(o, domain.length);
  const colours = new Map(domain.map((v, i) => [v, shades ? shades[i] : seriesColour(a, v, i)]));
  const picked = domain.filter((v) => isPicked(a, o, v));
  return { domain: picked, range: picked.map((v) => colours.get(v)), unknown: MUTED, legend: values.length > 1 && shown(a) };
}

// fixed colours of a colour/fill aesthetic (colours = list(Příjmy = "#2F6DB5", …)), else the palette in order
const seriesColour = (a, v, i) => a?.colours?.[v] ?? PALETTE[i % PALETTE.length];

// options.colour_scheme (e.g. "blues"): ordered series in shades of one colour, light to dark in data order;
// the lightest shades are left out, so that every series stays visible on white
function gradient(o, n) {
  if (!o.colour_scheme) return null;
  const name = String(o.colour_scheme);
  const f = d3[`interpolate${name[0].toUpperCase()}${name.slice(1).toLowerCase()}`];
  if (!f) throw new Error(`neznámá barevná škála „${name}“`);
  return d3.range(n).map((i) => f(n > 1 ? 0.55 + (0.45 * i) / (n - 1) : 0.8));
}

// ---------- annotations ----------
// Reference lines from options.annotations, each {x | y, label, dash, align}: `x` is a value of the x aesthetic
// (a category for bars), `y` a value of y. Dashed unless dash = false; the label runs along the line,
// so a vertical line has vertical text. align (top | centre | bottom, default top): where the label sits
// along a vertical line; for a horizontal line, whether it sits above, on or below the line (at its right end). `ch` = which scale x and y values are on (swapped for horizontal bars),
// `xValue` turns an x value into the one in the data, or null when it is not shown (year slider).
// A pair of values, {x: [from, to]} or {y: [from, to]}, is a span instead: a shaded band with the label
// horizontal inside it (at the top of an x span, at the right end of a y span). `xRange` = the x values shown,
// to cut an x span at the edge of the years chosen; `spans = false` where x is a category (bars): none drawn.
// The band goes under the data (a solid grey, like recession bars): call with layer = "under" before the data
// marks; the default layer "over" gives the lines and labels.
const annotationValues = (o) => (o.annotations ?? []).filter((a) => a.y != null).flatMap((a) => [a.y].flat().map(Number));
function annotationMarks(o, { ch = { x: "x", y: "y" }, xValue = (v) => v, xRange = null, spans = true, layer = "over" } = {}) {
  return (o.annotations ?? []).flatMap((a) => {
    const along = a.x != null ? "x" : "y";
    if (Array.isArray(a[along])) {
      if (!spans) return [];
      const [band, text] = spanMarks(a, along, ch[along], along === "x" ? xRange : null);
      return (layer === "under" ? [band] : [text]).filter(Boolean);
    }
    if (layer === "under") return [];
    const v = along === "x" ? xValue(a.x) : +a.y;
    if (v == null || Number.isNaN(v)) return [];
    const channel = ch[along];
    const vertical = channel === "x";
    // `from`: a horizontal line that starts at this x (a target that came into force), cut at the years shown
    const start = a.from != null && !vertical && xRange ? (xRange[0] instanceof Date ? new Date(a.from) : +a.from) : null;
    if (start != null && start >= xRange[1]) return [];
    const rule = (vertical ? Plot.ruleX : Plot.ruleY)([v], {
      ...(start != null && start > xRange[0] ? { x1: start, x2: xRange[1] } : {}),
      stroke: vertical && a.outside ? INK : INK_3, strokeWidth: 1, strokeDasharray: a.dash === false ? null : "4 3",
    });
    // `point`: a dot on the line, at this value of the other axis
    const p = a.point == null ? null : along === "y" ? xValue(a.point) : +a.point;
    const dot = p == null ? [] : [Plot.dot([{ v, p }], { [channel]: "v", [ch[along === "x" ? "y" : "x"]]: "p", r: 5, fill: INK, stroke: BG, strokeWidth: 1.5 })];
    if (!a.label) return [rule, ...dot];
    // `outside = true`: horizontal text above the top end of a vertical line, clear of the bars
    if (vertical && a.outside) {
      if (o.panel && !o.panel.first) return [rule, ...dot];
      return [rule, ...dot, Plot.text([{ v, label: plain(a.label) }], {
        x: "v", text: "label", frameAnchor: "top", textAnchor: "start", lineAnchor: "bottom", dx: -2, dy: -4, fill: INK_2, fontSize: 12,
      })];
    }
    const align = { center: "middle", centre: "middle", middle: "middle", bottom: "bottom" }[a.align] ?? "top";
    const text = Plot.text([{ v, label: plain(a.label) }], {
      [channel]: "v", text: "label",
      fill: INK_2, fontSize: 12, stroke: BG, strokeWidth: 3, paintOrder: "stroke",
      ...(vertical
        ? { // reads upwards, just left of the line
          rotate: -90, lineAnchor: "bottom", dx: -3, frameAnchor: align,
          textAnchor: { top: "end", middle: "middle", bottom: "start" }[align],
          dy: { top: 2, middle: 0, bottom: -2 }[align],
        }
        : { // at the right end of the line
          frameAnchor: "right", textAnchor: "end",
          // a line that starts at `from` has its label there, `offset` px higher to clear the data
          ...(start != null ? { frameAnchor: "left", textAnchor: "start", ...(start > xRange[0] ? { x: () => start } : {}) } : {}),
          lineAnchor: { top: "bottom", middle: "middle", bottom: "top" }[align],
          dy: { top: -3 - (a.offset ?? 0), middle: 0, bottom: 3 + (a.offset ?? 0) }[align],
        }),
    });
    return [rule, text, ...dot];
  });
}

// A shaded band from a.x (or a.y) = [from, to] on the scale `channel`; `range` = [lo, hi] shown, or null.
// Returns [band, label] (label null without a.label), or [] when the span is outside the range.
function spanMarks(a, along, channel, range) {
  let [v1, v2] = a[along].map((v) => (along === "y" ? +v : v));
  if (range) {
    const [lo, hi] = range;
    if (lo instanceof Date) [v1, v2] = [new Date(v1), new Date(v2)];
    if (v2 < lo || v1 > hi) return []; // outside the chosen years: not drawn
    [v1, v2] = [v1 < lo ? lo : v1, v2 > hi ? hi : v2];
  }
  const vertical = channel === "x";
  const band = Plot.rect([{ v1, v2 }], {
    [`${channel}1`]: "v1", [`${channel}2`]: "v2", fill: INK_3, fillOpacity: 0.28,
  });
  if (!a.label) return [band, null];
  const mid = v1 instanceof Date ? new Date((+v1 + +v2) / 2) : (v1 + v2) / 2; // (y span)
  const align = { center: "middle", centre: "middle", middle: "middle", bottom: "bottom" }[a.align] ?? "top";
  if (vertical) return [band, spanLabel(a.label, v1, v2, channel, align)];
  const text = Plot.text([{ v: mid, label: plain(a.label) }], {
    [channel]: "v", text: "label",
    fill: INK_2, fontSize: 12, stroke: BG, strokeWidth: 3, paintOrder: "stroke",
    frameAnchor: "right", textAnchor: "end", lineAnchor: "middle", dx: -4,
  });
  return [band, text];
}

// The label of an x span: wrapped to the width of the band (a word per line at least) and left-aligned in it,
// at its top, middle or bottom. A function mark, because the width of the band is known only once x is scaled.
function spanLabel(label, v1, v2, channel, align) {
  return (index, scales, values, dim) => {
    const pad = 4, size = 12, lineHeight = 14;
    const left = scales[channel](v1), right = scales[channel](v2);
    const font = measure.font; // other code measures with the font it last set: put it back
    measure.font = `${size}px ${FONT}`;
    const lines = wrapLines(measure, plain(label), Math.max(right - left - 2 * pad, 0));
    measure.font = font;
    const top = dim.marginTop, bottom = dim.height - dim.marginBottom;
    const block = lines.length * lineHeight;
    const y0 = align === "bottom" ? bottom - pad - block : align === "middle" ? (top + bottom - block) / 2 : top + pad;
    const text = d3.create("svg:text")
      .attr("font-size", size).attr("text-anchor", "start").attr("fill", INK_2).attr("stroke", BG).attr("stroke-width", 3)
      .attr("paint-order", "stroke").attr("stroke-linejoin", "round");
    lines.forEach((l, i) => text.append("tspan").attr("x", left + pad).attr("y", y0 + i * lineHeight).attr("dy", "0.8em").text(l));
    return text.node();
  };
}

// ---------- chart types ----------
// `data` is what the year slider leaves, `all` the whole dataset (keeps colours and dashes stable)
function lineChart(spec, data, A, o, width, all) {
  const x = A.x.field, y = A.y.field;
  const colour = A.colour && label(A.colour);
  const dash = A.linetype && label(A.linetype);
  const dashValues = dash ? [...new Set(all.map((d) => d[dash]))] : [null];
  const hi = highlighter(A);
  const series = (d) => `${colour ? d[colour] : ""}|${dash ? d[dash] : ""}|${hi ? hi(d) : ""}`;
  const multi = new Set(all.map(series)).size > 1;
  const zero = !o.y_log && (o.y_zero ?? true);
  const years = A.x.format === "year" ? d3.extent(data, (d) => d[x]) : null;
  // highlight: in colour among grey lines, or thicker among thin ones when colour is taken
  const stroke = colour ?? (hi ? (d) => (hi(d) ? PALETTE[0] : MUTED) : PALETTE[0]);
  const weight = hi && colour ? { strokeWidth: (d) => (hi(d) ? 3.5 : 2.5), strokeOpacity: (d) => (hi(d) ? 1 : 0.75) } : { strokeWidth: hi ? (d) => (hi(d) ? 2.5 : 1.5) : 2 };
  const pointer = multi ? Plot.pointer : Plot.pointerX;
  if (hi) data = d3.sort(data, hi); // highlighted lines last, on top
  if (o.highlight && colour) {
    const hl = [o.highlight].flat(); // draw highlighted series last, on top
    data = d3.sort(data, (d) => hl.includes(d[colour]));
  }

  const { domain, ticks } = valueScale(A.y, [...data.map((d) => d[y]), ...annotationValues(o)], o, { zero, log: o.y_log });
  return Plot.plot({
    ...base(o, width),
    marginLeft: axisMargin(A.y, ticks),
    x: {
      label: years || !shown(A.x) ? null : axisLabel(A.x), tickFormat: tickOf(A.x),
      // whole years only, however short the chosen range is
      ticks: years ? Math.max(1, Math.min(years[1] - years[0], Math.floor(width / 70))) : undefined,
    },
    y: {
      label: shown(A.y) ? axisLabel(A.y) : null, grid: true, tickFormat: tickOf(A.y),
      type: o.y_log ? "log" : undefined, domain, ticks,
    },
    color: colour ? colourScale(all, A.colour, o, hi) : undefined,
    marks: [
      ...annotationMarks(o, { xRange: d3.extent(data, (d) => d[x]), layer: "under" }),
      zero ? Plot.ruleY([0]) : null,
      ...dashValues.map((v, i) =>
        Plot.lineY(dash ? data.filter((d) => d[dash] === v) : data, {
          x, y, z: series, stroke, ...weight,
          strokeDasharray: DASHES[i % DASHES.length],
        })),
      ...annotationMarks(o, { xRange: d3.extent(data, (d) => d[x]), xValue: (v) => {
        const [lo, hi] = d3.extent(data, (d) => d[x]);
        if (lo instanceof Date) v = new Date(v);
        return v >= lo && v <= hi ? v : null; // outside the chosen years: not drawn
      } }),
      Plot.dot(data, pointer({ x, y, fill: stroke, r: 4, stroke: BG })),
      Plot.tip(data, pointer({ x, y, title: tipText(spec.aes) })),
    ],
  });
}

function barChart(spec, data, A, o, width, all) {
  const cat = label(A.x), y = A.y.field;
  const fillA = A.fill ?? A.colour;
  const hi = highlighter(A);
  // highlight: in colour among grey bars, or at full strength among dimmed ones when colour is taken
  const fill = fillA ? label(fillA) : hi ? (d) => (hi(d) ? PALETTE[0] : MUTED) : PALETTE[0];
  const cats = [...new Set(data.map((d) => d[cat]))];
  const textual = typeof cats[0] === "string";
  // text categories lie down when there are many, or when their labels would not fit side by side under the bars;
  // judged on all of them, so that the bars do not turn round while the reader selects some
  const allCats = [...new Set(all.map((d) => d[cat]))];
  measure.font = `13px ${FONT}`;
  const crowded = textual && d3.max(allCats, (c) => measure.measureText(fmt(A.x, c, { tick: true })).width) > width / allCats.length - 12;
  const horizontal = o.horizontal ?? (textual && (allCats.length > 6 || crowded));
  const grouped = fillA && o.stack === false;

  let domain = cats;
  const sort = A.y.sort ?? o.sort; // a sort on the y aesthetic wins over options: each tab can have its own order
  if (sort) {
    const total = d3.rollup(data, (v) => d3.sum(v, (d) => d[y]), (d) => d[cat]);
    domain = sortLast(d3.sort(cats, (c) => (sort === "asc" ? total.get(c) : -total.get(c))), o);
  }
  const every = Math.ceil(cats.length / Math.min(12, Math.max(2, Math.floor(width / 60)))); // thin out crowded labels (e.g. years)
  const catScale = {
    label: null, domain,
    tickFormat: (d, i) => (textual || horizontal || i % every === 0 ? fmt(A.x, d, { tick: true }) : ""),
  };
  // stacked bars reach the sum of the positive parts of their category, and down to that of the negative ones
  const tops = grouped ? data.map((d) => d[y])
    : d3.rollups(data, (v) => [d3.sum(v, (d) => Math.max(0, d[y])), d3.sum(v, (d) => Math.min(0, d[y]))], (d) => d[cat]).flatMap((r) => r[1]);
  tops.push(...annotationValues(o), ...(o.panel?.tops ?? []));
  const longest = d3.max(o.panel?.cats ?? cats, (c) => String(c).length);
  const left = horizontal ? Math.min(250, longest * 7.5 + 12) : null;
  const { domain: valDomain, ticks, right } = horizontal ? fitScale(A.y, tops, o, width - left) : valueScale(A.y, tops, o);
  const title = tipText(spec.aes);
  const mark = horizontal ? Plot.barX : Plot.barY;
  const [catCh, valCh, facetCh] = horizontal ? ["y", "x", "fy"] : ["x", "y", "fx"];

  const plot = Plot.plot({
    ...base(o, width),
    height: o.height ?? (horizontal ? domain.length * (grouped ? 44 : 26) + 50 : undefined),
    marginLeft: left ?? axisMargin(A.y, ticks),
    marginRight: right,
    marginBottom: horizontal ? (o.panel && !o.panel.last ? 8 : 48) : undefined,
    ...(o.panel ? { marginTop: 32, height: domain.length * 26 + 32 + (o.panel.last ? 48 : 8) } : {}),
    [catCh]: grouped ? { axis: null } : catScale,
    [facetCh]: grouped ? catScale : undefined,
    [valCh]: { label: shown(A.y) ? axisLabel(A.y) : null, grid: true, tickFormat: tickOf(A.y), domain: valDomain, ticks,
      ...(o.panel && !o.panel.last ? { axis: null } : {}) },
    color: fillA ? { ...colourScale(all, fillA, o), ...(o.panel && !o.panel.first ? { legend: false } : {}) } : undefined,
    marks: [
      o.panel ? Plot.text([o.panel.title], { frameAnchor: "top-left", dx: -left, dy: -24, fontWeight: 600, fontSize: 13.5, fill: "currentColor", text: (d) => d }) : null,
      mark(data, {
        [grouped ? facetCh : catCh]: cat,
        ...(grouped ? { [catCh]: fill } : {}),
        [valCh]: y, fill, title, tip: true,
        clip: o.y_domain ? true : undefined, // a fixed axis range that leaves out zero would let bars spill out
      }),
      horizontal ? Plot.ruleX([0]) : Plot.ruleY([0]),
      ...totalMarks(data, { cat, y, catCh, valCh, on: o.totals && fillA && !grouped }),
      ...annotationMarks(o, {
        ch: { x: catCh, y: valCh }, spans: false,
        // a category that is shown; none for side-by-side groups, whose categories are facets
        xValue: (v) => (grouped ? null : domain.find((c) => String(c) === String(v)) ?? null),
      }),
    ],
  });
  // fill already gives the colours: the highlighted categories get a bold label instead
  if (hi && fillA) boldTicks(plot, data.filter(hi).map((d) => d[cat]));
  return plot;
}

// options.panels = a text column: horizontal bars in one panel per value of it, below each other, with one value axis
// and one legend for all
function panelBars(spec, data, A, o, width, all) {
  const cat = label(A.x), y = A.y.field, groups = distinct(data, o.panels);
  // the ends of the bars: sums of the positive and of the negative parts
  const tops = d3.rollups(data, (v) => [d3.sum(v, (d) => Math.max(0, d[y])), d3.sum(v, (d) => Math.min(0, d[y]))], (d) => d[o.panels], (d) => d[cat])
    .flatMap(([, cats]) => cats.flatMap(([, ends]) => ends));
  return h("div", {}, groups.map((title, i) => barChart(spec, data.filter((d) => d[o.panels] === title), A, {
    ...o, horizontal: true, height: undefined,
    panel: { title, tops, cats: distinct(data, cat), first: i === 0, last: i === groups.length - 1 },
  }, width, all)));
}

// options.range = c(from, point, to) on a dot chart: three values of the colour column. Each row (or year, when x is
// a number) gets a line from its `from` value to its `to` value with short caps at both ends and a point at `point`;
// highlighted rows in colour, the rest grey. The tooltip lists every colour series of the row.
function rangeChart(spec, data, A, o, width) {
  const cat = label(A.x), y = A.y.field, colour = label(A.colour);
  const [from, mid, to] = o.range.map(String);
  const hi = highlighter(A);
  const vertical = typeof data[0]?.[cat] === "number"; // years along x, values up
  let cats = [...new Set(data.map((d) => d[cat]))];
  if (o.sort_by != null) {
    const v = new Map(data.filter((d) => String(d[colour]) === String(o.sort_by)).map((d) => [d[cat], d[y]]));
    cats = d3.sort(cats, (c) => (o.sort === "desc" ? -v.get(c) : v.get(c)));
  }
  cats = sortLast(cats, o);
  const rows = d3.rollups(data, (v) => {
    const at = (s) => v.find((d) => String(d[colour]) === s)?.[y];
    const tip = [fmt(A.x, v[0][cat]), ...v.map((d) => `${fmt(A.colour, d[colour])}: ${fmt(A.y, d[y], { unit: true })}`)].join("\n");
    return { lo: at(from), mid: at(mid), hi: at(to), on: hi ? v.some(hi) : true, tip };
  }, (d) => d[cat]).map(([c, r]) => ({ c, ...r })).filter((r) => r.lo != null && r.hi != null);
  const stroke = (r) => (r.on ? PALETTE[0] : "#9b9993"); // darker than MUTED: thin lines in light grey are hard to see
  const values = [...rows.flatMap((r) => [r.lo, r.mid, r.hi]), ...annotationValues(o)];
  const valAxis = { label: shown(A.y) ? axisLabel(A.y) : null, grid: true, tickFormat: tickOf(A.y) };
  const zero = o.y_zero ?? false;
  const key = h("div", { class: "chart-legend" },
    T.range(A.colour.label, fmt(A.colour, from), fmt(A.colour, to), fmt(A.colour, mid)));
  let plot;
  if (vertical) {
    const cap = 0.3; // half-width of the end caps, in years
    const [x0, x1] = d3.extent(rows, (r) => r.c);
    const { domain, ticks } = valueScale(A.y, values, o, { zero });
    plot = Plot.plot({
      ...base(o, width),
      marginLeft: axisMargin(A.y, ticks),
      x: { label: null, tickFormat: tickOf(A.x), ticks: Math.max(2, Math.min(x1 - x0, Math.floor(width / 70))) },
      y: { ...valAxis, domain, ticks },
      marks: [
        ...annotationMarks(o, { xRange: [x0, x1], layer: "under" }),
        ...annotationMarks(o, { xRange: [x0, x1], xValue: (v) => (v >= x0 && v <= x1 ? v : null) }),
        Plot.ruleX(rows, { x: "c", y1: "lo", y2: "hi", stroke, strokeWidth: 2 }),
        Plot.ruleY(rows, { y: "lo", x1: (r) => r.c - cap, x2: (r) => r.c + cap, stroke, strokeWidth: 2 }),
        Plot.ruleY(rows, { y: "hi", x1: (r) => r.c - cap, x2: (r) => r.c + cap, stroke, strokeWidth: 2 }),
        Plot.dot(rows, { x: "c", y: "mid", fill: stroke, r: 4, stroke: BG, strokeWidth: 1 }),
        Plot.tip(rows, Plot.pointerX({ x: "c", y: "mid", title: "tip" })),
      ],
    });
  } else {
    const left = Math.min(250, d3.max(cats, (c) => String(c).length) * 7.5 + 12);
    const { domain, ticks, right } = fitScale(A.y, values, o, width - left, { zero });
    plot = Plot.plot({
      ...base(o, width),
      height: o.height ?? cats.length * 26 + 50,
      marginLeft: left,
      marginRight: right,
      marginBottom: 48,
      y: { label: null, domain: cats, tickFormat: (d) => fmt(A.x, d, { tick: true }) },
      x: { ...valAxis, domain, ticks },
      marks: [
        ...annotationMarks(o, { ch: { x: "y", y: "x" }, spans: false, xValue: (v) => cats.find((c) => String(c) === String(v)) ?? null }),
        Plot.ruleY(rows, { y: "c", x1: "lo", x2: "hi", stroke, strokeWidth: 2 }),
        Plot.tickX(rows, { y: "c", x: "lo", stroke, strokeWidth: 2, insetTop: 7, insetBottom: 7 }),
        Plot.tickX(rows, { y: "c", x: "hi", stroke, strokeWidth: 2, insetTop: 7, insetBottom: 7 }),
        Plot.dot(rows, { y: "c", x: "mid", fill: stroke, r: 5, stroke: BG, strokeWidth: 1 }),
        Plot.tip(rows, Plot.pointerY({ y: "c", x: "mid", title: "tip" })),
      ],
    });
    if (hi) boldTicks(plot, rows.filter((r) => r.on).map((r) => r.c));
  }
  return h("div", {}, key, plot);
}

// Dot plot: one row per category (x, in data order, first on top), one point per colour series at its value (y),
// joined by a grey line from the lowest to the highest point of the row
function dotChart(spec, data, A, o, width, all) {
  const cat = label(A.x), y = A.y.field;
  const colour = A.colour && label(A.colour);
  const hi = highlighter(A);
  if (o.range && colour) return rangeChart(spec, data, A, o, width);
  let cats = [...new Set(data.map((d) => d[cat]))];
  // options.sort_by = a colour series: rows ordered by its value (lowest first, or highest with sort = "desc"), in each tab
  if (o.sort_by != null && colour) { // (`all`: that series may be deselected)
    const v = new Map(all.filter((d) => String(d[colour]) === String(o.sort_by)).map((d) => [d[cat], d[y]]));
    cats = d3.sort(cats, (c) => (o.sort === "desc" ? -v.get(c) : v.get(c)));
  }
  cats = sortLast(cats, o);
  const values = [...data.map((d) => d[y]), ...annotationValues(o)];
  const left = Math.min(250, d3.max(cats, (c) => String(c).length) * 7.5 + 12);
  const rows = d3.rollups(data, (v) => d3.extent(v, (d) => d[y]), (d) => d[cat]).map(([c, [lo, hi]]) => ({ c, lo, hi }));
  const fill = colour ?? (hi ? (d) => (hi(d) ? PALETTE[0] : MUTED) : PALETTE[0]);

  const { domain, ticks, right } = fitScale(A.y, values, o, width - left, { zero: o.y_zero ?? false });
  const plot = Plot.plot({
    ...base(o, width),
    height: o.height ?? cats.length * 26 + 50,
    marginLeft: left,
    marginRight: right,
    marginBottom: 48,
    y: { label: null, domain: cats, tickFormat: (d) => fmt(A.x, d, { tick: true }) },
    x: {
      label: shown(A.y) ? axisLabel(A.y) : null, grid: true, tickFormat: tickOf(A.y), domain, ticks,
    },
    color: colour ? colourScale(all, A.colour, o) : undefined,
    marks: [
      Plot.ruleY(rows, { y: "c", x1: "lo", x2: "hi", stroke: "#d6d4cd", strokeWidth: 2 }),
      ...annotationMarks(o, { ch: { x: "y", y: "x" }, spans: false, xValue: (v) => cats.find((c) => String(c) === String(v)) ?? null }),
      Plot.dot(data, { y: cat, x: y, fill, r: 5, stroke: BG, strokeWidth: 1, title: tipText(spec.aes), tip: true }),
    ],
  });
  // colour already gives the series: the highlighted categories get a bold label instead
  if (hi && colour) boldTicks(plot, data.filter(hi).map((d) => d[cat]));
  return plot;
}

// Scatter plot: one point per row at (x, y), both numeric. colour: groups of points; highlight: points in colour
// among grey ones (or a dark ring when colour is taken). A `label` aesthetic only names the point in the tooltip.
// options.trend = TRUE adds a least-squares line with its 95 % band; x_zero / y_zero start an axis at zero,
// x_domain / y_domain fix its range.
function scatterChart(spec, data, A, o, width, all) {
  const x = A.x.field, y = A.y.field;
  const colour = A.colour && label(A.colour);
  const hi = highlighter(A);
  const fill = colour ?? (hi ? (d) => (hi(d) ? PALETTE[0] : MUTED) : PALETTE[0]);
  if (hi) data = d3.sort(data, hi); // highlighted points last, on top
  const xs = data.map((d) => d[x]), ys = [...data.map((d) => d[y]), ...annotationValues(o)];
  const height = o.height ?? Math.round(Math.min(520, Math.max(320, width * 0.62)));
  const { domain, ticks } = valueScale(A.y, ys, o, { zero: o.y_zero ?? false, count: tickCount(o, height, 44) });
  const left = axisMargin(A.y, ticks);
  return Plot.plot({
    ...base(o, width),
    height,
    marginLeft: left,
    marginBottom: 44,
    x: {
      label: shown(A.x) ? axisLabel(A.x) : null, labelAnchor: "center", labelOffset: 38, grid: true,
      tickFormat: tickOf(A.x), domain: o.x_domain, zero: o.x_zero ?? false,
      ticks: fitScale(A.x, xs, { y_domain: o.x_domain }, width - left - 20, { zero: o.x_zero ?? false, raise: false }).ticks,
    },
    y: {
      label: shown(A.y) ? axisLabel(A.y) : null, grid: true, tickFormat: tickOf(A.y), domain, ticks,
    },
    color: colour ? colourScale(all, A.colour, o) : undefined,
    marks: [
      ...annotationMarks(o, { layer: "under" }),
      ...annotationMarks(o),
      o.trend ? Plot.linearRegressionY(data, { x, y, stroke: INK_3, fill: INK_3, fillOpacity: 0.08, strokeWidth: 1.5 }) : null,
      Plot.dot(data, {
        x, y, fill, r: 4.5, fillOpacity: 0.85, stroke: BG, strokeWidth: 0.8,
        title: tipText(spec.aes), tip: true,
      }),
      hi && colour ? Plot.dot(data.filter(hi), { x, y, r: 6.5, stroke: INK, strokeWidth: 1.5 }) : null,
    ],
  });
}

// options.totals on a stacked bar chart: a dark tick at each category's net total (negative parts subtracted)
function totalMarks(data, { cat, y, catCh, valCh, on }) {
  if (!on) return [];
  const rows = d3.rollups(data, (v) => d3.sum(v, (d) => d[y]), (d) => d[cat]).map(([c, net]) => ({ c, net }));
  return [(valCh === "y" ? Plot.tickY : Plot.tickX)(rows, { [catCh]: "c", [valCh]: "net", stroke: INK, strokeWidth: 2.5 })];
}

// Bold tick labels for the given categories (highlight on bar charts whose fill is taken)
function boldTicks(node, cats) {
  const names = new Set(cats.map(String));
  for (const t of node.querySelectorAll('g[aria-label$="tick label"] text')) {
    if (names.has(t.textContent)) t.setAttribute("font-weight", 700);
  }
}

const geoCache = new Map();
function loadGeo(file) {
  if (!geoCache.has(file)) {
    geoCache.set(file, d3.json(new URL(GEO_DIR + file, ROOT)).then((fc) => {
      // d3 wants clockwise rings; standard GeoJSON is the other way round
      for (const f of fc.features) {
        if (d3.geoArea(f) <= 2 * Math.PI) continue;
        const g = f.geometry;
        (g.type === "Polygon" ? [g.coordinates] : g.coordinates).forEach((p) => p.forEach((r) => r.reverse()));
      }
      return fc;
    }));
  }
  return geoCache.get(file);
}

async function mapChart(spec, data, A, o, width) {
  const fc = await loadGeo(o.geo ?? "kraje.geojson");
  const key = o.geo_key ?? "NUTS_ID";
  const rows = new Map(data.map((d) => [String(d[A.geometry.field]), d]));
  const row = (f) => rows.get(String(f.properties[key]));
  // features without the key are not regions: lines such as the frame of a cutout
  const regions = fc.features.filter((f) => f.properties[key] != null), frames = fc.features.filter((f) => f.properties[key] == null);
  const title = tipText(spec.aes);
  const hi = highlighter(A);
  // colour settings on the fill aesthetic win over options: each tab can have its own scale
  const c = { ...o };
  for (const k of ["scheme", "reverse", "midpoint", "fill_domain", "fill_log"]) if (A.fill[k] != null) c[k] = A.fill[k];
  const diverging = c.midpoint != null;
  // fill_log: logarithmic colour scale, for counts spanning orders of magnitude (all values must be > 0)
  const log = !diverging && c.fill_log === true;
  width = Math.min(width, 760);
  const [, [, height]] = d3.geoPath(d3.geoMercator().fitWidth(width, fc)).bounds(fc);

  const plot = Plot.plot({
    ...base(o, width),
    height: o.height ?? Math.ceil(height),
    projection: { type: o.projection ?? "mercator", domain: fc, inset: frames.length ? 1 : 0 }, // so a frame at the edge is not cut off
    color: {
      // midpoint: two-sided scale around that value (e.g. 0 for a change); scheme: a name, or a list of colours
      type: diverging ? "diverging" : log ? "log" : "linear", pivot: diverging ? c.midpoint : undefined,
      ...(Array.isArray(c.scheme) ? { interpolate: d3.piecewise(d3.interpolateRgb, c.scheme) }
        : paleStart(c.scheme ?? (diverging ? null : "blues"), diverging) ? { interpolate: paleStart(c.scheme ?? "blues", diverging) }
        : { scheme: c.scheme ?? "rdylgn" }), // default: blues, or red–yellow–green around a midpoint
      domain: c.fill_domain, clamp: c.fill_domain ? true : undefined, // values outside get the end colours
      reverse: c.reverse, unknown: "#eeede8",
    },
    marks: [
      // a two-sided scale is pale in the middle, where white borders would vanish
      // thin dark borders keep neighbours with similar colours apart and pale areas off the page
      Plot.geo(regions, { fill: (f) => row(f)?.[A.fill.field], stroke: INK, strokeWidth: 0.4 }),
      frames.length ? Plot.geo(frames, { fill: "none", stroke: INK_3, strokeWidth: 0.8 }) : null,
      // highlight: colour is the data here, so highlighted regions get a dark outline
      // (white under dark, so that the outline shows on both ends of the colour scale)
      hi ? Plot.geo(regions.filter((f) => hi(row(f))), { fill: "none", stroke: BG, strokeWidth: 5 }) : null,
      hi ? Plot.geo(regions.filter((f) => hi(row(f))), { fill: "none", stroke: INK, strokeWidth: 2.5 }) : null,
      // tooltip of the region whose centre is nearest to the pointer
      Plot.tip(regions, Plot.pointer(Plot.centroid({
        title: (f) => (row(f) ? title(row(f)) : T.noData),
        maxRadius: 100,
      }))),
    ],
  });
  if (!shown(A.fill)) return plot;

  // Colour legend, drawn separately so that it is wide enough and has only as many ticks as fit
  const tickWidth = axisMargin(A.fill, d3.scaleLinear(d3.extent(data, (d) => d[A.fill.field])).nice().ticks());
  const legendWidth = Math.min(width, 360);
  const fit = Math.max(2, Math.floor((legendWidth - 40) / (tickWidth + 12)));
  const legend = plot.legend("color", {
    label: withUnit(A.fill) + (log ? ` ${T.logScale}` : ""), width: legendWidth, height: 54, marginLeft: 20, marginRight: 20,
    ticks: log ? logTicks(c.fill_domain ?? d3.extent(data, (d) => d[A.fill.field]), legendWidth - 40, (v) => fmt(A.fill, v, { tick: true })) : fit,
    tickFormat: (v) => fmt(A.fill, v, { tick: true }),
    style: { fontFamily: FONT, fontSize: "13px" },
  });
  return h("div", {}, legend, plot); // the map stays the last svg (see downloadPng)
}

// Ticks of a log scale: 1, 2 and 5 × 10^k within [lo, hi], fewer (1 and 3, then 1) when their labels would not
// fit side by side in `avail` px. On a log scale the gaps are uneven, so the narrowest gap must hold both labels.
function logTicks([lo, hi], avail, format) {
  measure.font = `13px ${FONT}`;
  const x = d3.scaleLog([lo, hi], [0, avail]);
  for (const steps of [[1, 2, 5], [1, 3], [1]]) {
    const ticks = d3.range(Math.floor(Math.log10(lo)), Math.ceil(Math.log10(hi)) + 1)
      .flatMap((k) => steps.map((m) => m * 10 ** k)).filter((t) => t >= lo && t <= hi);
    const w = ticks.map((t) => measure.measureText(format(t)).width);
    if (ticks.every((t, i) => i === 0 || x(t) - x(ticks[i - 1]) >= (w[i] + w[i - 1]) / 2 + 8)) return ticks;
  }
  return d3.range(Math.ceil(Math.log10(lo)), Math.floor(Math.log10(hi)) + 1).map((k) => 10 ** k);
}

// Population pyramid: x = age (vertical axis, one bar per age), y = count, fill = the two sides (first value on
// the left), frame = the year shown (`data` holds that year only). Rows whose linetype is not its first value
// (e.g. a projection) are drawn pale. options.reference: a frame drawn as an outline over the others.
function pyramidChart(spec, data, A, o, width, all) {
  const age = A.x.field, y = A.y.field, side = label(A.fill), frame = A.frame.field;
  const sides = [...new Set(all.map((d) => d[side]))];
  const sign = (d) => (d[side] === sides[0] ? -1 : 1);
  const max = d3.max(all, (d) => d[y]);
  const kind = A.linetype && label(A.linetype);
  const firstKind = kind ? all[0][kind] : null;
  const pale = kind && data[0]?.[kind] !== firstKind;
  const now = data[0]?.[frame];
  // outline of the reference frame: a step line along the ages of each side
  const ref = o.reference != null && String(o.reference) !== String(now)
    ? d3.sort(all.filter((d) => String(d[frame]) === String(o.reference)), (d) => d[age])
      .flatMap((d) => [0, 1].map((k) => ({ s: d[side], x: sign(d) * d[y], y: d[age] + k })))
    : [];
  const ages = d3.extent(all, (d) => d[age]);
  const corner = [fmt(A.frame, now), pale ? data[0][kind] : null].filter(Boolean).join(" · ");

  return Plot.plot({
    ...base(o, width),
    height: o.height ?? Math.min(560, Math.max(380, width * 0.75)),
    marginLeft: 40,
    x: {
      domain: [-max, max], nice: true, grid: true, label: shown(A.y) ? withUnit(A.y) : null, labelAnchor: "center",
      ticks: Math.max(4, Math.floor(width / 90)),
      tickFormat: (v) => fmt(A.y, Math.abs(v), { tick: true }),
    },
    y: { domain: [ages[0], ages[1] + 1], label: shown(A.x) ? A.x.label : null, ticks: d3.range(0, ages[1] + 1, 10), tickFormat: (v) => fmt(A.x, v) },
    color: colourScale(all, A.fill, o),
    marks: [
      Plot.rectX(data, {
        x1: 0, x2: (d) => sign(d) * d[y], y1: (d) => d[age], y2: (d) => d[age] + 1, inset: 0,
        fill: side, fillOpacity: pale ? 0.4 : 0.9,
        title: tipText(spec.aes), tip: { pointer: "y" },
      }),
      Plot.ruleX([0], { stroke: BG, strokeWidth: 1 }),
      ref.length ? Plot.line(ref, { x: "x", y: "y", z: "s", stroke: INK, strokeWidth: 1.2 }) : null,
      Plot.text([corner], { frameAnchor: "top-right", fontSize: 18, fontWeight: 600, fill: INK, dy: 4 }),
      ref.length ? Plot.text([`Obrys: ${fmt(A.frame, o.reference)}`], { frameAnchor: "top-right", dy: 30, fill: INK_2, fontSize: 12 }) : null,
    ],
  });
}

// options.sort_last: categories that stay at the end of a sorted bar chart (e.g. "Ostatní")
function sortLast(cats, o) {
  const last = [o.sort_last ?? []].flat().map(String);
  return [...cats.filter((c) => !last.includes(String(c))), ...cats.filter((c) => last.includes(String(c)))];
}

const TYPES = { line: lineChart, bar: barChart, dot: dotChart, scatter: scatterChart, map: mapChart, pyramid: pyramidChart };

// ---------- facets (small multiples) ----------
// options.facet = TRUE adds a toggle that splits a line or dot chart (by colour) or a stacked bar chart (by fill) into one
// small chart per series, three across (two on narrow screens or for four series). Each panel has its own y scale
// (it is there to show each series' trend); options.facet_scale = "shared" puts every panel on the same scale,
// so sizes can be compared. Each panel's title gives the series and its latest value.
const facetAes = (spec, A) => (spec.type === "bar" ? A.fill ?? A.colour : spec.type === "line" || spec.type === "dot" ? A.colour : null);

// ---------- selection menu ----------
// The aesthetic whose values the reader can choose: the text categories of a bar or dot chart, else its colour series;
// the colours of a line chart; the colours (else the named points) of a scatter plot. options.select = "column" names
// another one, FALSE turns the menu off. Maps, pyramids and the three series of options.range have none.
function selectAes(type, A, o, data) {
  if (o.select === false || type === "map" || type === "pyramid") return null;
  const fill = A.fill ?? A.colour;
  const isText = (a) => a && typeof data.find((d) => d[label(a)] != null)?.[label(a)] === "string";
  const a = typeof o.select === "string"
    ? Object.values(A).find((a) => a.type !== "highlight" && (a.field === o.select || label(a) === o.select))
    : type === "bar" || type === "dot" ? (isText(A.x) ? A.x : fill)
      : type === "scatter" ? A.colour ?? A.label : A.colour;
  return a && !(o.range && type === "dot" && a === A.colour) ? a : null;
}
const distinct = (data, field) => [...new Set(data.map((d) => d[field]))].filter((v) => v != null);

// A one-hue scheme ("reds", "blues"…) starts almost white, which vanishes into the page: on maps it starts at a
// visible tint instead (the palest 20 % of the scheme is skipped)
const ONE_HUE = ["blues", "greens", "greys", "oranges", "purples", "reds"];
function paleStart(scheme, diverging) {
  if (diverging || typeof scheme !== "string" || !ONE_HUE.includes(scheme.toLowerCase())) return null;
  const f = d3[`interpolate${scheme[0].toUpperCase()}${scheme.slice(1).toLowerCase()}`];
  return (t) => f(0.2 + 0.8 * t);
}

// `text` shortened with "…" to at most `max` px (in the current font of `measure`)
function clip(text, max) {
  if (measure.measureText(text).width <= max) return text;
  while (text.length > 1 && measure.measureText(text + "…").width > max) text = text.slice(0, -1);
  return text.trimEnd() + "…";
}

function facetChart(spec, data, A, o, width, all) {
  const by = facetAes(spec, A), key = label(by), x = A.x.field, y = A.y.field;
  const order = seriesOrder(all, by, o); // order and colours of the whole dataset
  const colours = new Map(order.map((s, i) => [s, seriesColour(by, s, i)]));
  const series = order.filter((s) => isPicked(by, o, s));
  const n = series.length;
  const cols = Math.min(n, o.facet_columns ?? 3, width >= 720 && n !== 4 ? 3 : 2), gap = 24;
  const pw = Math.floor((width - gap * (cols - 1)) / cols);
  const extent = (rows) => [Math.min(0, d3.min(rows, (d) => d[y]) ?? 0), Math.max(0, d3.max(rows, (d) => d[y]) ?? 1)];
  const shared = o.facet_scale === "shared" ? extent(data) : null;
  const xs = d3.sort(new Set(data.map((d) => d[x])));
  const title = tipText(spec.aes);
  const dash = A.linetype && label(A.linetype); // dashes as in the whole chart
  const dashValues = dash ? [...new Set(all.map((d) => d[dash]))] : [null];
  // highlight: bold category label, as in a bar chart whose fill is taken
  const hi = highlighter(A);
  // categories instead of years (e.g. countries): each panel is a horizontal bar chart, sorted highest first
  const textual = typeof xs[0] === "string";
  // a dot chart (one row per category) always splits into horizontal bar panels
  const horizontal = spec.type === "dot" || (spec.type === "bar" && (o.horizontal ?? (textual && new Set(all.map((d) => d[x])).size > 6)));
  if (horizontal) {
    measure.font = `13px ${FONT}`;
    // row labels get up to half a panel; longer ones are shortened with "…"
    const labelW = Math.min(Math.max(160, Math.floor(pw / 2)), Math.ceil(d3.max(xs, (c) => measure.measureText(String(c)).width)) + 12);
    const rowLabel = (c) => { measure.font = `13px ${FONT}`; return clip(String(c), labelW - 12); };
    const panels = series.map((s) => {
      const rows = data.filter((d) => d[key] === s);
      const colour = colours.get(s);
      measure.font = `600 13.5px ${FONT}`;
      const head = clip(String(s), pw - 4);
      const dom = shared ?? extent(rows);
      const { domain, ticks, right } = fitScale(A.y, dom, {}, pw - labelW);
      const order = sortLast(d3.sort(rows, (d) => -d[y]).map((d) => d[x]), o);
      const panel = Plot.plot({
        ...base(o, pw),
        height: order.length * 18 + 62,
        marginTop: 32,
        marginLeft: labelW,
        marginRight: Math.max(30, right), // room for half of the last tick label
        // ticks with the unit ("200 mld. Kč"): only as many as fit side by side
        x: { label: null, grid: true, tickFormat: tickOf(A.y), domain, ticks },
        y: { label: null, domain: order, tickSize: 0, tickFormat: rowLabel },
        marks: [
          Plot.barX(rows, { y: x, x: y, fill: colour, title, tip: true }),
          Plot.ruleX([0]),
          Plot.text([head], { frameAnchor: "top-left", dx: -labelW, dy: -26, fontWeight: 600, fontSize: 13.5, fill: "currentColor", text: (d) => d }),
        ],
      });
      if (hi) boldTicks(panel, rows.filter(hi).map((d) => d[x]));
      return panel;
    });
    return h("div", { class: "chart-facets", style: `grid-template-columns: repeat(${cols}, ${pw}px); column-gap: ${gap}px` }, panels);
  }
  const panels = series.map((s) => {
    const rows = data.filter((d) => d[key] === s);
    const last = rows.length ? rows.reduce((a, b) => (b[x] > a[x] ? b : a)) : null;
    measure.font = `600 13.5px ${FONT}`;
    const head = clip(String(s), pw - 4); // the series name only (its latest value is in the tooltip)
    const colour = colours.get(s);
    const dom = shared ?? extent(rows);
    // ticks with the unit; the left margin below fits the widest one
    const yTick = tickOf(A.y);
    const { domain, ticks } = valueScale(A.y, dom, {}, { count: 3 });
    const yScale = { label: null, grid: true, tickFormat: yTick, domain, ticks };
    measure.font = `13px ${FONT}`; // the chart font size; + tick (6 px), its padding and a little room
    const left = Math.ceil(d3.max(ticks, (t) => measure.measureText(yTick(t)).width)) + 24;
    // labels that fit side by side: years need about 42 px, longer category labels their own width
    const widest = d3.max(xs, (c) => measure.measureText(fmt(A.x, c, { tick: true })).width) ?? 0;
    const every = Math.ceil(xs.length / Math.max(2, Math.floor((pw - left) / Math.max(42, widest + 12))));
    const marks = spec.type === "bar"
      ? [Plot.barY(rows, { x, y, fill: colour, title, tip: true }), Plot.ruleY([0])]
      : [Plot.ruleY([0]),
        ...dashValues.map((v, i) => Plot.line(dash ? rows.filter((d) => d[dash] === v) : rows,
          { x, y, stroke: colour, strokeWidth: 2, strokeDasharray: DASHES[i % DASHES.length] })),
        Plot.dot(last ? [last] : [], { x, y, fill: colour, r: 3.5 }),
        Plot.tip(rows, Plot.pointerX({ x, y, title }))];
    return Plot.plot({
      ...base(o, pw),
      height: 176,
      marginTop: 32,
      marginLeft: left,
      x: spec.type === "bar"
        ? { label: null, domain: xs, ticks: xs.filter((_, j) => j % every === 0), tickFormat: (d) => fmt(A.x, d, { tick: true }) }
        : { label: null, tickFormat: tickOf(A.x), ticks: Math.max(2, Math.floor(pw / 80)) },
      y: yScale,
      marks: [
        ...marks,
        // panel title inside the SVG, so it is also in the PNG
        Plot.text([head], { frameAnchor: "top-left", dx: -left, dy: -26, fontWeight: 600, fontSize: 13.5, fill: "currentColor", text: (d) => d }),
      ],
    });
  });
  return h("div", { class: "chart-facets", style: `grid-template-columns: repeat(${cols}, ${pw}px); column-gap: ${gap}px` }, panels);
}

// ---------- card: title, tabs, table, footer ----------
function dashLegend(data, A) {
  if (!shown(A.linetype)) return null;
  const values = [...new Set(data.map((d) => d[label(A.linetype)]))];
  return h("div", { class: "chart-legend" }, values.map((v, i) => {
    const item = h("span", { class: "chart-legend-item" });
    item.innerHTML = `<svg width="28" height="10"><line x1="0" x2="28" y1="5" y2="5" stroke="currentColor" stroke-width="2" stroke-dasharray="${DASHES[i % DASHES.length] ?? ""}"/></svg>`;
    item.append(String(v));
    return item;
  }));
}

// Table columns: the aesthetics (keys first: x, geometry, frame; then categories; then values) and the extra
// columns of options.table (each {field, label, unit, format}). Highlight flags, geometry codes that have a
// labeller and columns nobody described are left out.
function tableColumns(spec, data) {
  const isText = (f) => typeof data.find((d) => d[f] != null)?.[f] === "string";
  const col = (a) => ({ field: a.labeller ?? a.field, a: a.labeller ? null : a, label: a.label });
  const aes = spec.aes.filter((a) => a.type !== "highlight" && data.columns.includes(a.labeller ?? a.field));
  const keys = aes.filter((a) => ["x", "geometry", "frame"].includes(a.type));
  const rest = aes.filter((a) => !keys.includes(a));
  const cols = [...keys, ...rest.filter((a) => isText(a.field)), ...rest.filter((a) => !isText(a.field))].map(col);
  for (const a of spec.options?.table ?? []) if (data.columns.includes(a.field)) cols.push({ field: a.field, a, label: a.label });
  return cols.filter((c, i) => cols.findIndex((d) => d.field === c.field) === i);
}

// A click on a column header sorts by that column: numbers from the highest, text from A; a second click
// turns the order round, a third brings back the order of the data. Empty cells stay last. The sort of each
// chart is kept (per spec) when the table is drawn again, e.g. after the year slider moves.
const tableSorts = new WeakMap();
function dataTable(spec, data) {
  const cols = tableColumns(spec, data);
  const head = (c) => (c.a ? withUnit(c.a) : c.label);
  const cell = (c, v) => (c.a ? fmt(c.a, v) : raw(v));
  const isNum = (c) => typeof data.find((d) => d[c.field] != null)?.[c.field] === "number";
  const collator = new Intl.Collator(LANG, { numeric: true });
  const table = h("table", { class: "chart-table" });
  const draw = () => {
    const sort = tableSorts.get(spec);
    const col = sort && cols.find((c) => c.field === sort.field);
    let rows = data;
    if (col) {
      const sign = sort.dir === "asc" ? 1 : -1;
      const cmp = isNum(col) ? (a, b) => a - b : (a, b) => collator.compare(String(a), String(b));
      rows = [...data].sort((p, q) => {
        const a = p[col.field], b = q[col.field];
        if (a == null || b == null) return (a == null) - (b == null); // empty last, either way
        return sign * cmp(a, b);
      });
    }
    const click = (c) => () => {
      const first = isNum(c) ? "desc" : "asc";
      const next = !sort || sort.field !== c.field ? first : sort.dir === first ? (first === "asc" ? "desc" : "asc") : null;
      if (next) tableSorts.set(spec, { field: c.field, dir: next }); else tableSorts.delete(spec);
      draw();
    };
    table.replaceChildren(
      h("thead", {}, h("tr", {}, cols.map((c) => {
        const dir = col === c ? sort.dir : null;
        return h("th", { class: isNum(c) ? "num" : null, "aria-sort": dir ? (dir === "asc" ? "ascending" : "descending") : null },
          h("button", { type: "button", class: "chart-sort", onclick: click(c) }, head(c),
            h("span", { class: "chart-sort-mark", "aria-hidden": "true" }, dir === "asc" ? "▲" : dir === "desc" ? "▼" : "")));
      }))),
      h("tbody", {}, rows.map((d) =>
        h("tr", {}, cols.map((c) => h("td", { class: typeof d[c.field] === "number" ? "num" : null }, cell(c, d[c.field])))))));
  };
  draw();
  return table;
}

// Sources grouped by publisher: "ČSÚ (1, 2), Maddison Project". Each link opens one dataset.
function sourceGroups(spec) {
  const sources = [spec.source ?? []].flat().filter((s) => s?.name);
  return d3.groups(sources, (s) => s.name);
}

function sourceLine(spec) {
  const link = (s, text) =>
    s.url ? h("a", { href: s.url, title: s.dataset, target: "_blank", rel: "noopener" }, text) : h("span", { title: s.dataset }, text);
  const groups = sourceGroups(spec);
  const parts = groups.flatMap(([name, list], i) => [
    i ? ", " : "",
    ...(list.length === 1
      ? [link(list[0], name)]
      : [`${name} (`, ...list.flatMap((s, j) => [j ? ", " : "", link(s, String(j + 1))]), ")"]),
  ]);
  return h("div", { class: "chart-source" },
    groups.length ? [groups.length > 1 || groups[0][1].length > 1 ? `${T.sources}: ` : `${T.source}: `, ...parts] : null,
    spec.last_updated ? ` · ${T.updated} ${date(spec.last_updated)}` : null,
    spec.data_note ? [" · ", dataNote(spec)] : null);
}

// Data note: hidden until its button is hovered, focused or tapped (styled in site.css)
function dataNote(spec) {
  const id = `chart-note-${spec.id}`;
  const button = h("button", {
    class: "chart-note-button", type: "button", "aria-describedby": id,
    onclick: () => button.focus(), // Safari does not focus buttons on click
    onkeydown: (e) => e.key === "Escape" && button.blur(),
  }, `ⓘ ${T.dataNote}`);
  return h("span", { class: "chart-note" }, button, h("span", { class: "chart-note-tip", role: "tooltip", id }, plain(spec.data_note)));
}

// Year slider with two handles; calls onChange(firstYear, lastYear). `gap` = fewest steps between the handles,
// `first` = the year where the left handle starts.
function yearSlider(years, gap, first, onChange) {
  const last = years.length - 1;
  const input = (name, at) => h("input", { type: "range", min: 0, max: last, step: 1, value: at, "aria-label": name });
  const from = input(T.fromYear, Math.max(0, years.indexOf(first))), to = input(T.toYear, last);
  const fromLabel = h("span", { class: "timeline-year" }), toLabel = h("span", { class: "timeline-year" });
  const track = h("div", { class: "timeline-track" }, h("div", { class: "timeline-fill" }), from, to);
  const sync = (moved) => {
    // the handles cannot cross: the one being dragged stops next to the other
    if (moved === from) from.value = Math.min(+from.value, +to.value - gap);
    else to.value = Math.max(+to.value, +from.value + gap);
    const i0 = +from.value, i1 = +to.value;
    fromLabel.textContent = years[i0];
    toLabel.textContent = years[i1];
    track.style.setProperty("--from", i0 / last);
    track.style.setProperty("--to", i1 / last);
    from.style.zIndex = i0 > last / 2 ? 3 : 1; // keeps a handle reachable when both sit at one end
    if (moved) onChange(years[i0], years[i1]);
  };
  for (const el of [from, to]) el.addEventListener("input", () => sync(el));
  sync();
  return h("div", { class: "chart-timeline" }, fromLabel, track, toLabel);
}

// Slider with one handle over `values`, starting at `start`; calls onChange(value)
function frameSlider(values, start, onChange) {
  const last = values.length - 1;
  const input = h("input", { type: "range", min: 0, max: last, step: 1, value: Math.max(0, values.indexOf(start)), "aria-label": T.year });
  const text = h("span", { class: "timeline-year" });
  const track = h("div", { class: "timeline-track" }, h("div", { class: "timeline-fill" }), input);
  const sync = (moved) => {
    const i = +input.value;
    text.textContent = values[i];
    track.style.setProperty("--to", last ? i / last : 1);
    if (moved) onChange(values[i]);
  };
  input.addEventListener("input", () => sync(true));
  sync(false);
  return h("div", { class: "chart-timeline" }, track, text);
}

// Text for a search that ignores case and diacritics: "cesko" finds "Česko"
const searchable = (text) => String(text).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// Button with a popover of checkboxes; onChange(values) gets the values ticked. show({a, values, chosen, defaults,
// groups}) fills it (null hides it: a tab without categories). groups = [{name, values}], one button each at the top,
// which selects just that group. A long list (over 8 values) gets a search field.
function selectMenu(id, onChange) {
  const text = h("span"), head = h("div", { class: "chart-select-head" });
  const groupBar = h("div", { class: "chart-select-groups", role: "group", "aria-label": T.groups });
  const nothing = h("p", { class: "chart-select-none", hidden: true }, T.noMatch);
  const search = h("input", {
    type: "search", class: "chart-select-search", placeholder: T.searchHint, "aria-label": T.search, autocomplete: "off",
    oninput: () => filter(),
    // Enter ticks (or unticks) the first match, so that one can type a name and press Enter
    onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); boxes.find((b) => !b.closest("label").hidden)?.click(); } },
  });
  const list = h("div", { class: "chart-select-list" }), actions = h("div", { class: "chart-select-actions" });
  const menu = h("div", { class: "chart-select-menu", id, role: "group", hidden: true }, head, groupBar, search, list, nothing, actions);
  const filter = () => {
    const q = searchable(search.value.trim());
    let any = false;
    for (const b of boxes) {
      const label = b.closest("label");
      label.hidden = !!q && !searchable(label.textContent).includes(q);
      any ||= !label.hidden;
    }
    nothing.hidden = any;
  };
  const button = h("button", {
    class: "chart-tab chart-select-button", type: "button", "aria-expanded": "false", "aria-controls": id, title: T.pickTitle,
    onclick: () => toggle(menu.hidden),
  });
  button.innerHTML = '<svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><path d="M1 3.5l1.5 1.5L5 2M1 10l1.5 1.5L5 8.5M7.5 3.5H13M7.5 10H13"/></svg>';
  button.append(text);
  const outside = (e) => { if (!node.contains(e.target)) toggle(false); };
  const node = h("div", {
    class: "chart-select",
    onkeydown: (e) => { if (e.key === "Escape" && !menu.hidden) { toggle(false); button.focus(); } },
    onfocusout: (e) => { if (e.relatedTarget && !node.contains(e.relatedTarget)) toggle(false); },
  }, h("div", { class: "chart-tabs" }, button), menu);
  function toggle(open) {
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    document[open ? "addEventListener" : "removeEventListener"]("pointerdown", outside);
    if (!open) { search.value = ""; return filter(); }
    menu.style.left = "0"; // under the button, moved left as far as needed to stay inside the card
    const card = node.closest(".chart-card").getBoundingClientRect(), box = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(card.left - box.left, Math.min(0, card.right - box.right))}px`;
    if (!search.hidden) search.focus();
  }
  let values = null, boxes = [], groupButtons = [];
  const show = (p) => {
    node.hidden = !p;
    if (!p) { values = null; return toggle(false); }
    const all = p.chosen.length === p.values.length;
    text.textContent = all ? T.pick : `${T.pick} ${p.chosen.length}/${p.values.length}`;
    const same = values?.length === p.values.length && values.every((v, i) => v === p.values[i]);
    if (!same) { // other values (first time, or another tab); otherwise the checkboxes stay, and with them the focus
      values = p.values;
      boxes = values.map(() => h("input", { type: "checkbox", onchange: () => onChange(values.filter((_, i) => boxes[i].checked)) }));
      list.replaceChildren(...values.map((v, i) => h("label", { class: "chart-select-item" }, boxes[i], h("span", {}, fmt(p.a, v)))));
      search.hidden = values.length <= 8;
      search.value = "";
      filter();
      groupButtons = p.groups.map((g) => h("button", { type: "button", class: "chart-select-group", onclick: () => onChange(g.values) }, g.name));
      groupBar.replaceChildren(...groupButtons);
      groupBar.hidden = !groupButtons.length;
      const action = (name, pickValues) => h("button", { type: "button", class: "chart-action", onclick: () => onChange(pickValues()) }, name);
      actions.replaceChildren(...[
        action(T.pickAll, () => values),
        action(T.pickNone, () => []),
        p.defaults && action(T.pickDefault, () => values.filter((v) => p.defaults.has(v))),
      ].filter(Boolean));
    }
    head.textContent = p.a.label;
    head.hidden = !p.a.label;
    menu.setAttribute("aria-label", p.a.label || T.pickMenu);
    boxes.forEach((b, i) => { b.checked = p.chosen.includes(values[i]); });
    // a group is pressed while exactly its values are selected
    p.groups.forEach((g, i) => groupButtons[i]?.setAttribute("aria-pressed",
      String(g.values.length === p.chosen.length && g.values.every((v) => p.chosen.includes(v)))));
  };
  return { node, show };
}

// PNG = title, subtitle, legends, chart and source, with the site's mark in the top right corner (the version for
// a light background). The chart is drawn again off screen at a fixed width, so every export has the same
// proportions whatever the size of the screen it came from
const EXPORT_WIDTH = 760;

// Splits `text` into lines no wider than `max` (in the current font of `ctx`)
function wrapLines(ctx, text, max) {
  const lines = [];
  let line = "";
  for (const word of String(text ?? "").split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) { lines.push(line); line = word; } else line = next;
  }
  return line ? [...lines, line] : lines;
}

// An SVG drawn as an image cannot reach the page's web fonts: the Inter of the page (assets/fonts/inter.css) goes in
// as data (once)
let fontCss;
const embeddedFont = () => (fontCss ??= (async () => {
  const href = FONT_CSS ?? document.querySelector('link[rel="stylesheet"][href*="fonts/inter.css"]')?.href;
  if (!href) return "";
  const link = { href: new URL(href, document.baseURI).href };
  const css = await (await fetch(link.href)).text();
  const rules = css.split("}").filter((r) => /@font-face/.test(r));
  const out = await Promise.all(rules.map(async (rule) => {
    const url = rule.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
    if (!url) return "";
    const blob = await (await fetch(new URL(url, link.href))).blob();
    const data = await new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(blob); });
    return rule.replace(url, data) + "}";
  }));
  return out.join("\n");
})().catch(() => "")); // the system font rather than no PNG

const svgImage = async (svg, w, h) => {
  const copy = svg.cloneNode(true);
  const font = await embeddedFont();
  if (font) copy.prepend(Object.assign(document.createElementNS("http://www.w3.org/2000/svg", "style"), { textContent: font }));
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", w);
  copy.setAttribute("height", h);
  copy.style.color = INK;
  const src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  // the embedded font loads only once the image exists: the first copy can still show the fallback font,
  // so it is drawn once and thrown away, and the second copy is used
  let img;
  for (let i = 0; i < (font ? 2 : 1); i++) {
    img = new Image();
    img.src = src;
    await img.decode();
    if (font && i === 0) {
      document.createElement("canvas").getContext("2d").drawImage(img, 0, 0);
      await new Promise((r) => setTimeout(r, 60));
    }
  }
  return img;
};

// `render(width)` returns the nodes of the chart (legends and plot) drawn at that width
async function downloadPng(spec, render, host) {
  const stage = h("div", { class: "chart-body", "aria-hidden": "true",
    style: `position: absolute; left: -100000px; top: 0; width: ${EXPORT_WIDTH}px` });
  document.body.append(stage); // not inside the card, whose zoom would scale the export
  try {
    stage.replaceChildren(...(await render(EXPORT_WIDTH)));
    await document.fonts?.ready;
    const frame = stage.getBoundingClientRect();
    const at = (r) => ({ x: r.left - frame.left, y: r.top - frame.top, w: r.width, h: r.height });
    // every svg (plot, panels, legend swatches and colour ramps) where the browser laid it out
    const svgs = await Promise.all([...stage.querySelectorAll("svg")]
      .filter((svg) => !svg.parentElement.closest("svg") && svg.getBoundingClientRect().width > 0)
      .map(async (svg) => { const r = at(svg.getBoundingClientRect()); return { ...r, img: await svgImage(svg, r.w, r.h) }; }));
    // the text of HTML legends (swatch labels, facet titles), each line where the browser put it
    const lines = [];
    const fit = document.createElement("canvas").getContext("2d");
    const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode());) {
      if (!node.data.trim() || node.parentElement.closest("svg")) continue;
      const style = getComputedStyle(node.parentElement);
      if (style.visibility === "hidden") continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0);
      const font = `${style.fontWeight} ${style.fontSize} ${FONT}`;
      const words = node.data.trim().split(/\s+/);
      fit.font = font;
      rects.forEach((r, i) => { // a text that wraps has one rect per line: give each line the words that fit it
        let line = words.shift() ?? "";
        while (words.length && (i === rects.length - 1 || fit.measureText(`${line} ${words[0]}`).width <= r.width + 2)) line += ` ${words.shift()}`;
        lines.push({ ...at(r), text: line, font, color: style.color });
      });
    }

    const logo = new Image();
    if (LOGO) logo.src = LOGO;
    const hasLogo = !!LOGO && await logo.decode().then(() => true, () => false); // no logo rather than no PNG
    const width = EXPORT_WIDTH, height = frame.height, pad = 28, scale = 2;
    const logoH = 40, logoW = hasLogo ? (logoH * logo.naturalWidth) / logo.naturalHeight : 0;
    const measure = document.createElement("canvas").getContext("2d");
    measure.font = `600 22px ${FONT}`;
    const titleLines = wrapLines(measure, plain(spec.title), width - (hasLogo ? logoW + 20 : 0));
    measure.font = `15px ${FONT}`;
    const subLines = wrapLines(measure, plain(spec.subtitle), width - (hasLogo ? logoW + 20 : 0));
    measure.font = `13px ${FONT}`;
    const names = sourceGroups(spec).map(([name]) => name).join(", ");
    // the page the chart is on, e.g. ceskovcislech.org/hdp_rust (configure({ address }) or <html data-address>)
    const address = (ADDRESS ?? document.documentElement.dataset.address ?? "").replace(/\/$/, "");
    const sourceLines = wrapLines(measure, `${T.source}: ${names}${address ? ` · ${address}` : ""}`, width);
    const top = pad + titleLines.length * 28 + subLines.length * 21 + 14;
    const bottom = 16 + sourceLines.length * 18 + pad - 6;

    const canvas = h("canvas", { width: (width + 2 * pad) * scale, height: Math.ceil(top + height + bottom) * scale });
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textBaseline = "alphabetic";
    let y = pad + 20;
    ctx.fillStyle = INK;
    ctx.font = `600 22px ${FONT}`;
    for (const line of titleLines) { ctx.fillText(line, pad, y); y += 28; }
    ctx.fillStyle = INK_2;
    ctx.font = `15px ${FONT}`;
    y -= 4;
    for (const line of subLines) { ctx.fillText(line, pad, y); y += 21; }
    // the top of the logo on the top of the title's letters
    ctx.font = `600 22px ${FONT}`;
    const titleTop = pad + 20 - (ctx.measureText(titleLines[0] ?? "").actualBoundingBoxAscent || 15);
    if (hasLogo) ctx.drawImage(logo, pad + width - logoW, titleTop, logoW, logoH);
    for (const p of svgs) ctx.drawImage(p.img, pad + p.x, top + p.y, p.w, p.h);
    ctx.textBaseline = "middle";
    for (const t of lines) {
      ctx.font = t.font;
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, pad + t.x, top + t.y + t.h / 2);
    }
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = INK_3;
    ctx.font = `13px ${FONT}`;
    y = top + height + 24;
    for (const line of sourceLines) { ctx.fillText(line, pad, y); y += 18; }
    h("a", { href: canvas.toDataURL("image/png"), download: `${spec.id}.png` }).click();
  } finally {
    stage.remove();
  }
}

export async function renderChart(el, id = el.dataset.chart) {
  try {
    const dir = new URL(DATA_DIR, ROOT);
    const spec = await d3.json(new URL(`${id}.json`, dir));
    const csvUrl = new URL(spec.data ?? `${id}.csv`, dir);
    let data = await d3.csv(csvUrl, d3.autoType);
    const o = spec.options ?? {};
    for (const a of spec.aes) {
      a.label = plain(a.label); // labels go into the SVG: plain text only
      if (a.type === "highlight") a.show = false; // never in a legend or the tooltip
    }
    // Tabs: a switch in the chart; each tab draws the aesthetics with its `tab` plus those without one
    const tabList = spec.tabs ?? [];
    let tab = tabList[0]?.id;
    let aes, A; // aesthetics of the current tab, and the same by type
    const setTab = (id) => {
      tab = id;
      aes = spec.aes.filter((a) => a.tab == null || !tabList.length || a.tab === tab);
      A = Object.fromEntries(aes.map((a) => [a.type, a]));
    };
    setTab(tab);
    if (o.filter_latest) { // keep only the newest period of the given column
      const latest = d3.max(data, (d) => d[o.filter_latest]);
      data = Object.assign(data.filter((d) => +d[o.filter_latest] === +latest), { columns: data.columns });
    }
    for (const t of [spec.type, ...tabList.map((t) => t.type).filter(Boolean)]) {
      if (!TYPES[t]) throw new Error(`neznámý typ grafu „${t}“`);
    }

    const body = h("div", { class: "chart-body" });
    const subset = (keep) => Object.assign(data.filter(keep), { columns: data.columns });

    // Frame slider (pyramid): one value of the frame column at a time. Starts at options.frame, else at the
    // last frame of the first linetype value (the last actual year before a projection), else at the last one.
    const ff = A.frame?.field;
    const frames = ff ? d3.sort(new Set(data.map((d) => d[ff]))) : [];
    const kind = A.linetype && label(A.linetype);
    const start = o.frame ?? (kind ? d3.max(data.filter((d) => d[kind] === data[0][kind]), (d) => d[ff]) : frames.at(-1));
    // Year slider: any line or bar chart whose x is a year (options.timeline = false turns it off). Starts at options.from
    const xf = A.x?.field; // tabs share the x column
    const years = (spec.type === "line" || spec.type === "bar") && A.x?.format === "year" && o.timeline !== false
      ? d3.sort(new Set(data.map((d) => d[xf]).filter(Number.isFinite))) : [];
    // `shown` = the rows left by the slider (`within`) and by the selection menu
    let within = ff ? (d) => d[ff] === start : years.includes(o.from) ? (d) => d[xf] >= o.from : () => true;
    let shown, stale = false;

    // Selection menu: `picks` keeps the chosen values of each column (tabs can have their own), `pick` is the menu
    // of the current tab, {a, field, values}, or null when it has none
    const tabType = () => tabList.find((t) => t.id === tab)?.type ?? spec.type;
    const tabRows = (rows) => (tabList.length && A.y ? rows.filter((d) => d[A.y.field] != null) : rows);
    const picks = new Map();
    let pick = null;
    const defaults = (field) => {
      const values = distinct(data, field), first = new Set([o.select_default ?? []].flat().map(String));
      const chosen = values.filter((v) => first.has(String(v)));
      return new Set(chosen.length ? chosen : values);
    };
    const setPick = () => {
      const a = selectAes(tabType(), A, o, tabRows(data));
      const field = a && label(a), values = a ? distinct(tabRows(data), field) : [];
      // a long list (select_default: more values than are shown at first) is alphabetical, so that a country can be found;
      // the chart keeps the order of the data
      if (o.select_default != null) values.sort((x, y) => String(x).localeCompare(String(y), LANG));
      pick = values.length >= (o.select != null || o.select_default != null ? 2 : 3) ? { a, field, values } : null;
      if (pick && !picks.has(field)) picks.set(field, defaults(field));
    };
    const select = () => {
      const chosen = pick && picks.get(pick.field);
      // rows without a value in the column belong to other tabs: they stay in the table
      shown = subset((d) => within(d) && (!pick || d[pick.field] == null || chosen.has(d[pick.field])));
    };
    setPick();
    select();
    const table = h("div", { class: "chart-table-wrap", hidden: true }, dataTable(spec, shown));
    const refresh = () => {
      select();
      stale = true;
      table.replaceChildren(dataTable(spec, shown));
      draw();
    };

    const update = (keep) => {
      within = keep;
      refresh();
    };
    const slider = ff
      ? frames.length > 1 && frameSlider(frames, start, (v) => update((d) => d[ff] === v))
      : years.length > 2 && yearSlider(years, spec.type === "line" ? 1 : 0, o.from, (a, b) => update((d) => d[xf] >= a && d[xf] <= b));
    // Facet toggle (options.facet): one small chart per series, and back
    let faceted = false;
    const facetButton = o.facet && facetAes(spec, A) && h("button", {
      class: "chart-tab chart-facet-toggle", type: "button", "aria-pressed": "false", title: T.facetTitle,
      onclick: () => {
        faceted = !faceted;
        facetButton.setAttribute("aria-pressed", String(faceted));
        stale = true;
        draw();
      },
    });
    if (facetButton) facetButton.innerHTML = '<svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><rect x="1" y="1" width="5" height="5" rx="1"/><rect x="8" y="1" width="5" height="5" rx="1"/><rect x="1" y="8" width="5" height="5" rx="1"/><rect x="8" y="8" width="5" height="5" rx="1"/></svg><span></span>';
    if (facetButton) facetButton.lastElementChild.textContent = T.facet;
    const facetWrap = facetButton && h("div", { class: "chart-tabs" }, facetButton);
    const picker = selectMenu(`chart-select-${id}`, (values) => {
      const other = [...picks.get(pick.field)].filter((v) => !pick.values.includes(v)); // values of other tabs only
      picks.set(pick.field, new Set([...other, ...values]));
      showPick();
      refresh();
    });
    const png = h("button", { class: "chart-action", type: "button", onclick: () => downloadPng(pngSpec(), nodesAt, el) }, T.png);
    // groups of the site (configure({ selectGroups })) and of the chart (options.select_groups, which win on the same
    // name), each with the values this tab has; those with none are left out
    const groups = () => Object.entries({ ...SELECT_GROUPS, ...(o.select_groups ?? {}) }).map(([name, list]) => {
      const names = new Set([list].flat().map(String));
      return { name, values: pick.values.filter((v) => names.has(String(v))) };
    }).filter((g) => g.values.length);
    const showPick = () => {
      const chosen = pick && pick.values.filter((v) => picks.get(pick.field).has(v));
      png.disabled = chosen?.length === 0;
      picker.show(pick && { ...pick, chosen, defaults: o.select_default != null ? defaults(pick.field) : null, groups: groups() });
    };
    showPick();
    const tabs = [T.chart, T.table].map((name, i) =>
      h("button", {
        class: "chart-tab", type: "button", "aria-pressed": String(i === 0),
        onclick: () => {
          tabs.forEach((t, j) => t.setAttribute("aria-pressed", String(i === j)));
          body.hidden = i !== 0;
          if (switcher) switcher.hidden = i !== 0;
          if (facetWrap) facetWrap.hidden = i !== 0;
          table.hidden = i !== 1;
        },
      }, name));
    const switcher = tabList.length > 1 && h("div", { class: tabList.length > 3 ? "chart-switch chart-switch-many" : "chart-switch", role: "group", "aria-label": T.measure },
      tabList.map((t) => h("button", {
        class: "chart-tab", type: "button", "aria-pressed": String(t.id === tab),
        onclick: (e) => {
          for (const b of switcher.children) b.setAttribute("aria-pressed", String(b === e.currentTarget));
          setTab(t.id);
          setPick();
          showPick();
          refresh();
        },
      }, plain(t.label))));
    // the PNG shows the tab on screen, named after the subtitle
    // a full stop at the end of the subtitle would sit before the tab name ("… práce. – Mzda")
    const pngSpec = () => ({ ...spec, subtitle: [plain(spec.subtitle).replace(/\.\s*$/, ""), tabList.find((t) => t.id === tab)?.label].filter(Boolean).join(" – ") });

    el.classList.add("chart-card");
    el.replaceChildren(...[
      h("div", { class: "chart-head" },
        h("div", {},
          h("h3", { class: "chart-title" }, rich(spec.title)),
          spec.subtitle ? h("p", { class: "chart-subtitle" }, rich(spec.subtitle)) : null),
        h("div", { class: "chart-controls" }, facetWrap || null, picker.node, h("div", { class: "chart-tabs" }, tabs))),
      switcher,
      body,
      table,
      slider,
      h("div", { class: "chart-footer" },
        sourceLine(spec),
        h("div", { class: "chart-actions" },
          h("a", { class: "chart-action", href: csvUrl, download: `${id}.csv` }, T.csv),
          png)),
    ].filter(Boolean));

    let drawn = 0;
    async function draw() { // on first show, on resize and when the year range changes
      const width = Math.round(body.clientWidth);
      if (!width || (width === drawn && !stale)) return; // zero width = the table tab is open
      drawn = width;
      stale = false;
      body.replaceChildren(...(await nodesAt(width)));
    }
    async function nodesAt(width) { // the chart (with its legends) as drawn at `width`
      // tabs of a line or bar chart: only the rows that have this tab's y (a tab may use its own rows)
      const rows = tabRows(shown), all = tabRows(data);
      if (pick && !pick.values.some((v) => picks.get(pick.field).has(v))) return [h("p", { class: "chart-empty" }, T.pickEmpty)];
      if (pick && !rows.length) return [h("p", { class: "chart-empty" }, T.pickNoData)];
      // a tab may draw as another chart type (tabs = list(list(id, label, type = "bar")))
      const type = tabType();
      const tspec = { ...spec, type, aes };
      const chart = faceted && facetAes(tspec, A) ? facetChart : type === "bar" && o.panels ? panelBars : TYPES[type];
      const ot = { ...o, picked: pick && { field: pick.field, values: picks.get(pick.field) } };
      if (A.y?.y_domain) ot.y_domain = A.y.y_domain; // on the y aesthetic it wins over options: each tab can have its own axis range
      // annotations with a `tab` are drawn in that tab only
      if (o.annotations) ot.annotations = o.annotations.filter((a) => a.tab == null || a.tab === tab);
      const plot = await chart(tspec, rows, A, ot, width, all);
      // gridlines: Plot draws them at 10 % opacity, barely visible on the tinted background; set on the elements
      // (not in CSS) so the PNG export has them too
      for (const g of plot.querySelectorAll?.('[aria-label$="-grid"]') ?? []) g.setAttribute("stroke-opacity", 0.22);
      return [type === "line" && dashLegend(data, A), plot].filter(Boolean);
    }
    await draw();
    new ResizeObserver(() => requestAnimationFrame(draw)).observe(body);
  } catch (err) {
    console.error(`Chart ${id}:`, err);
    el.replaceChildren(h("p", { class: "chart-error" }, T.failed(id, err.message)));
  }
}

// [word::tooltip] also works in the text of a page
export function richText(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.parentElement.closest("[data-chart], pre, code, script, style") || !/\||::/.test(node.data)
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const parts = rich(node.data).filter((part) => part != null);
    if (parts.length > 1) node.replaceWith(...parts);
  }
}
// Rich text in <main> (or `textRoot`), then every [data-chart] under `root`
export function renderAll(root = document, textRoot = document.querySelector("main")) {
  if (textRoot) richText(textRoot);
  return Promise.all([...root.querySelectorAll("[data-chart]")].map((el) => renderChart(el)));
}
