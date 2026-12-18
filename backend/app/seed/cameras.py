"""Official live-camera pages per port, keyed by CBP port number.

Only pages run by the bridge owner (city/county/state) that were checked by hand.
Last checked 2026-12-18:
- City of El Paso: Stanton, Paso Del Norte and Zaragoza bridge cams (page said feeds were under maintenance).
- City of McAllen: Hidalgo (north/southbound) and Anzalduas (northbound); the viewer needs the shared
  login printed on the page itself.
- City of Pharr: Pharr–Reynosa bridge cameras.
Add a port here only after opening the page and confirming it shows that bridge.
"""

EL_PASO = {
    "url": "https://www2.elpasotexas.gov/misc/externally_linked/bridges/cameras.html",
    "name_en": "City of El Paso bridge cameras",
    "name_es": "Cámaras de puentes de la Ciudad de El Paso",
}
MCALLEN = {
    "url": "https://mcallen.net/bridge-cameras",
    "name_en": "City of McAllen bridge cameras",
    "name_es": "Cámaras de puentes de la Ciudad de McAllen",
}
PHARR = {
    "url": "https://bridge.pharr-tx.gov/live-bridge-camera/",
    "name_en": "Pharr International Bridge cameras",
    "name_es": "Cámaras del Puente Internacional Pharr",
}

CAMERAS: dict[str, list[dict]] = {
    "202401": [EL_PASO],  # El Paso - Paso Del Norte (Stanton + PDN bridges)
    "240203": [EL_PASO],  # El Paso - Ysleta-Zaragoza
    "230501": [MCALLEN],  # Hidalgo
    "230502": [MCALLEN],  # Anzalduas
    "230503": [PHARR],    # Pharr
}
