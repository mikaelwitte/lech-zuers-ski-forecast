# lech-zuers-ski-forecast
Ski forecast for the Lech-Zürs area, Austria. Personal and non-commercial. Not affiliated with the resort.

Site: https://mikaelwitte.github.io/lech-zuers-ski-forecast/

- `index.html`: the page. It shows a saved forecast if `data/latest.json` is missing.
- `scripts/update.mjs`: collects forecasts, stations, the snow and road report, weather warnings and the avalanche bulletin.
- `scripts/lib.mjs`: the snow method and the feed readers. Run `node --test` to test them.
- `.github/workflows/update.yml`: runs hourly and publishes to GitHub Pages.
- `log/daily.json`: one issued forecast per day with that day's reported snow depth.

To update by hand: Actions > Update forecast > **Run workflow**.

## Snow method
ICON hourly liquid is split into rain and snow by Stull wet-bulb temperature (all snow at 0.5 °C, all rain at 1.5 °C),
then multiplied by a Kuchera ratio that uses the temperature at each height instead of the column maximum.

## Sources
Open-Meteo (CC BY 4.0) from DWD ICON, NOAA GFS and GEFS, and ECMWF; GeoSphere Austria (CC BY 4.0) stations and warnings;
Lech Zürs Tourismus snow and road report; Landeswarnzentrale Vorarlberg avalanche bulletin.
