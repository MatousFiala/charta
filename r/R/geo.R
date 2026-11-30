#' Downloads the map boundaries into `dir`, for map charts:
#'   kraje.geojson: kraje (Eurostat GISCO, NUTS 3); NUTS_ID (CZ010, CZ020, ...) matches the kraj codes used by ČSÚ
#'   orp.geojson: správní obvody ORP (package RCzechia, from ČÚZK); KOD_ORP matches the ORP codes used by ČSÚ,
#'     Praha is one unit with the code 1000. Simplified to about 400 m, below one pixel at the size the maps are drawn.
#'     Needs the packages sf and RCzechia.
#'   okresy.geojson: okresy (RCzechia, from ČÚZK); KOD_LAU1 (CZ0201, ...) matches the okres codes used by ČSÚ
#'     in DataStat, Praha is CZ0100. Simplified like the ORP.
write_geo <- function(dir = "geo") {
    dir.create(dir, showWarnings = FALSE, recursive = TRUE)

    nuts <- fromJSON("https://gisco-services.ec.europa.eu/distribution/v2/nuts/geojson/NUTS_RG_03M_2021_4326_LEVL_3.geojson",
                     simplifyVector = FALSE)
    nuts$features <- keep(nuts$features, \(f) f$properties$CNTR_CODE == "CZ")
    write_json(nuts, file.path(dir, "kraje.geojson"), auto_unbox = TRUE, digits = 5)

    if (!requireNamespace("sf", quietly = TRUE) || !requireNamespace("RCzechia", quietly = TRUE)) {
        warning("orp.geojson needs the packages sf and RCzechia; skipped")
        return(invisible(dir))
    }
    orp <- RCzechia::orp_polygony()
    orp <- dplyr::ungroup(orp)
    orp <- orp[, c("KOD_ORP", "NAZ_ORP")]
    orp <- sf::st_transform(orp, 5514)
    orp <- sf::st_simplify(orp, dTolerance = 400)
    orp <- sf::st_transform(orp, 4326)
    sf::st_write(orp, file.path(dir, "orp.geojson"), delete_dsn = TRUE, quiet = TRUE,
                 layer_options = "COORDINATE_PRECISION=4")

    okresy <- RCzechia::okresy()
    okresy <- okresy[, c("KOD_LAU1", "NAZ_LAU1")]
    okresy <- sf::st_transform(okresy, 5514)
    okresy <- sf::st_simplify(okresy, dTolerance = 400)
    okresy <- sf::st_transform(okresy, 4326)
    sf::st_write(okresy, file.path(dir, "okresy.geojson"), delete_dsn = TRUE, quiet = TRUE,
                 layer_options = "COORDINATE_PRECISION=4")
    invisible(dir)
}
