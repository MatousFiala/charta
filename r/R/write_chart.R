write_chart <- function(df, id, type = c("line", "bar", "dot", "scatter", "map", "pyramid"), title, subtitle, aes, source, data_note, options = NULL, tabs = NULL,
                        dir = "chart_data", geo_sources = getOption("charta.geo_sources", default_geo_sources())) {
    #' Writes charts data and metadata in a csv and json file in `dir` (default chart_data), respectivelly
    #' df = long df with chart data 
    #' id = slug of chart. used for file names
    #' type = line, bar, dot, scatter, map or pyramid (dot: one row per x category, a point per colour series at y;
    #'   scatter: one point per row at numeric x and y, a `label` aesthetic names the point in the tooltip; population pyramid: x = age, y = count, fill = the two sides,
    #'   the first value on the left, frame = the year shown; see README)
    #' title, subtitle = text; "[word::tooltip]" underlines the word and shows the tooltip on hover
    #' aes = list of aesthetic mappings, each a list of:
    #'   type (x, y, colour, fill, linetype, geometry, highlight, frame), field (df col), label,
    #'   labeller (df col shown to the reader instead of field), unit (shown on axis ticks, e.g. "mld. Kč"),
    #'   format (exclusive with labeller): "number" [2005 -> 2 005; default], "year" [2005 -> 2005],
    #'     "percent" [0.25 -> 25 %; for shares, unit defaults to "%"].
    #'   A line or bar chart whose x has format = "year" gets a year slider.
    #'   highlight: a TRUE/FALSE column; TRUE rows stand out (by colour, or by weight if colour is used). Needs no label, never shown
    #'   frame: a column whose values are shown one at a time, picked with a slider (pyramid)
    #'   show = FALSE: no legend (or axis title) for this aesthetic and no row in the data tooltip
    #'   tab = id of the tab this aesthetic belongs to (see tabs); without it the aesthetic is used in every tab
    #'   scheme, reverse, midpoint, fill_domain (map fill only): its own colour scale, overriding options (e.g. one per tab)
    #' tabs = optional list of tabs, each list(id, label): a switch in the chart that swaps the aesthetics
    #'   which have that `tab`, e.g. one y per tab. The first tab is shown first. NULL = no tabs.
    #'   All tabs share x (line, bar) or geometry (map), so that aesthetic cannot have a tab.
    #'   A tab may draw as another type: list(id, label, type = "bar") (line, bar and dot only)
    #' source = one source, or a list of several: list(name, dataset, url, retrieved).
    #'   Sources with the same name are shown together: "ČSÚ (1, 2), Maddison"
    #' data_note = text shown in a tooltip under the chart. For methodology comments and such
    #' dir = folder the files are written to; charts.js reads them from configure({ dataDir }), default chart_data/
    #' geo_sources = named list, geo file -> source credited on every map using it (options$geo, default kraje.geojson);
    #'   set your own with options(charta.geo_sources = list("file.geojson" = list(name, dataset, url))). See default_geo_sources()
    #' options = optional named list of display options, see README (e.g. list(y_zero = FALSE, sort = "desc"))
    #'   options$annotations: reference lines on line and bar charts, each list(x = ...) or list(y = ...),
    #'   with label = "" (text along the line), dash = FALSE for a solid line (dashed by default) and
    #'   align = "top" | "centre" | "bottom" (where the label sits; default top); tab = "" shows it in that tab only;
    #'   x = c(from, to) or y = c(from, to) is a shaded span instead (line, dot, scatter), e.g. a recession
    #'   options$facet = TRUE: a toggle that splits the chart into one small chart per series (line: colour,
    #'   bar: fill), each panel with its own y axis; options$facet_scale = "shared" puts them on one axis
    #'   options$select, options$select_default: the menu where the reader chooses which categories (countries, ...) are
    #'   drawn. It appears by itself from 3 values up; select = FALSE turns it off, TRUE shows it for 2 values too,
    #'   "column" lists the values of that column; select_default = c("\u010cesko", ...) are the values shown at first;
    #'   select_groups = list(Sousedé = c(...), ...) adds buttons at the top of the menu that select one group
    #'   (groups for a whole site go to configure({ selectGroups }) in JS)
    # write_chart(
    #     df = ,
    #     id = "",
    #     type = "",
    #     title = "",
    #     subtitle = "",
    #     aes = list(list(type = "", field = "", label = "", format = ""),
    #             list(type = "", field = "", label = "", format = "", unit = "")),
    #     source = list(list(name = "", dataset = "", url = "", retrieved = format(Sys.Date()))),
    #     data_note = "",
    #     tabs = list(list(id = "", label = ""))   # optional, then aes get tab = ""
    # )
    type <- match.arg(type)
    if (!dir.exists(dir)) {
        dir.create(dir, recursive = TRUE)
    }
    if (!is.null(source$name)) source <- list(source) # a single source
    # maps also credit their boundaries (their licences usually require it)
    geo_source <- if (type == "map") geo_sources[[options$geo %||% "kraje.geojson"]]
    if (!is.null(geo_source)) {
        source <- c(source, list(c(geo_source, list(retrieved = format(Sys.Date())))))
    }
    if (!is.null(tabs$id)) tabs <- list(tabs) # a single tab
    annotations <- options$annotations
    if (!is.null(annotations$x) || !is.null(annotations$y)) options$annotations <- annotations <- list(annotations) # a single one
    aeses <- map_chr(aes, ~.x$type)
    # Aesthetic types present in each tab (its own + the shared ones); one "tab" when there are none
    tab_ids <- map_chr(tabs, ~as.character(.x$id %||% NA))
    aes_tabs <- map_chr(aes, ~as.character(.x$tab %||% NA))
    views <- map(if (length(tabs)) tab_ids else NA, ~aeses[is.na(aes_tabs) | aes_tabs %in% .x])
    required <- list(line = c("x", "y"), bar = c("x", "y"), dot = c("x", "y"), scatter = c("x", "y"), map = c("geometry", "fill"), pyramid = c("x", "y", "fill", "frame"))[[type]]

    needed <- map_chr(aes, ~.x$field)
    formats <- unlist(map(aes, ~.x$format))
    # columns the selection menu can list, as the reader sees them
    cat_aes <- keep(aes, ~.x$type %in% c("x", "colour", "fill", "label"))
    cat_values <- unlist(map(cat_aes, ~as.character(unique(df[[.x$labeller %||% .x$field]]))))
    select <- options[["select"]] # [[ ]]: `$` would also match select_default
    stopifnot(
              "Config references missing columns" = all(needed %in% names(df)),
              "Format must be number, year or percent" = all(formats %in% c("number", "year", "percent")),
              "Source must be a list of lists, each with a name (check the brackets)" =
                  is.null(names(source)) && all(map_lgl(source, ~is.list(.x) && !is.null(.x$name))),
              "Tabs must be a list of lists, each with an id and a label (check the brackets)" =
                  is.null(names(tabs)) && all(map_lgl(tabs, ~is.list(.x) && !is.null(.x$id) && !is.null(.x$label))),
              "Tab ids must be unique" = !anyDuplicated(tab_ids),
              "A tab type must be line, bar or dot, in a line, bar or dot chart" =
                  all(map_lgl(tabs, ~is.null(.x$type) || (.x$type %in% c("line", "bar", "dot") && type %in% c("line", "bar", "dot")))),
              "An aesthetic has a tab that is not in tabs" = all(aes_tabs %in% c(tab_ids, NA)),
              "Line, bar, dot and scatter require x and y aesthetic, map geometry and fill, pyramid x, y, fill and frame (in every tab)" =
                  all(map_lgl(views, ~all(required %in% .x))),
              "Tabs share the geometry aesthetic (map) and a year x (the year slider): it cannot have a tab" =
                  all(map_lgl(aes[aeses == required[1]], ~is.null(.x$tab) || (required[1] == "x" && !identical(.x$format, "year")))),
              "An aesthetic type is used twice (in the same tab)" = !any(map_lgl(views, ~anyDuplicated(.x) > 0)),
              "Annotations must be a list of lists, each with either x or y (line, bar and dot charts only)" =
                  is.null(annotations) || (type %in% c("line", "bar", "dot", "scatter") && is.null(names(annotations)) &&
                      all(map_lgl(annotations, ~is.list(.x) && xor(!is.null(.x$x), !is.null(.x$y))))),
              "An annotation has one value of x or y (a line) or two, c(from, to) (a span)" =
                  all(map_lgl(annotations, ~length(.x$x %||% .x$y) %in% 1:2)),
              "Annotation align must be top, centre or bottom" =
                  all(map_lgl(annotations, ~is.null(.x$align) || .x$align %in% c("top", "centre", "center", "bottom"))),
              "An annotation has a tab that is not in tabs" =
                  all(map_lgl(annotations, ~is.null(.x$tab) || .x$tab %in% tab_ids)),
              "A pyramid's fill has exactly two values (left and right side)" =
                  type != "pyramid" || n_distinct(df[[keep(aes, ~.x$type == "fill")[[1]]$field]]) == 2,
              "Maps and pyramids have no selection menu (select, select_default)" =
                  !type %in% c("map", "pyramid") || (is.null(select) && is.null(options$select_default)),
              "select must be TRUE, FALSE or the column of an x, colour, fill or label aesthetic" =
                  is.null(select) || isTRUE(select) || isFALSE(select) ||
                      (is.character(select) && length(select) == 1 && select %in% unlist(map(cat_aes, ~c(.x$field, .x$labeller)))),
              "select_default needs the selection menu (select = FALSE turns it off)" =
                  is.null(options$select_default) || !isFALSE(select),
              "select_default has a value that is not in the data (check the spelling)" =
                  all(as.character(options$select_default) %in% cat_values),
              "select_groups must be a named list of value vectors, list(Sousedé = c(...))" =
                  is.null(options$select_groups) || (is.list(options$select_groups) && !is.null(names(options$select_groups)) &&
                      all(names(options$select_groups) != "") && all(map_lgl(options$select_groups, is.atomic))),
              "select_groups has a value that is not in the data (check the spelling)" =
                  all(as.character(unlist(options$select_groups)) %in% cat_values)
    )
    csv_name <- paste0(id, ".csv")
    write_csv(df, file.path(dir, csv_name), na = "")
    config <- list(
       id = id, 
       data = csv_name,
       type = type, 
       title = title, subtitle = subtitle, 
       tabs = tabs,
       aes = aes,
       source = source,
       data_note = data_note,
       options = options,
       last_updated = format(Sys.Date()),
       rows = nrow(df)
    )
    config <- Filter(Negate(is.null), config)
    write_json(config, 
       file.path(dir, paste0(id, ".json")),
       auto_unbox = T,
       pretty = T)
    invisible(config)
}

#' Boundaries credited on maps, by geo file: the files written by write_geo()
#' (ORP from ČÚZK, kraje from Eurostat GISCO; the licences of both require the credit)
default_geo_sources <- function() {
    list(
        "orp.geojson" = list(name = "\u010C\u00DAZK", dataset = "Hranice spr\u00E1vn\u00EDch obvod\u016F ORP (R\u00DAIAN, p\u0159es bal\u00ED\u010Dek RCzechia)",
                             url = "https://cuzk.gov.cz/ruian/"),
        "okresy.geojson" = list(name = "\u010C\u00DAZK", dataset = "Hranice okres\u016F (R\u00DAIAN, p\u0159es bal\u00ED\u010Dek RCzechia)",
                                url = "https://cuzk.gov.cz/ruian/"),
        "kraje.geojson" = list(name = "Eurostat GISCO", dataset = "Hranice kraj\u016F (NUTS 2021) \u00A9 EuroGeographics",
                               url = "https://ec.europa.eu/eurostat/web/gisco/geodata/statistical-units/territorial-units-statistics")
    )
}
