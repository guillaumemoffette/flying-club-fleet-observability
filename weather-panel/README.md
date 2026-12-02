# Weather Briefing panel

A Grafana panel plugin that turns raw aviation weather into a pilot briefing, one card per station:

- **Decoded METAR**: flight category badge (VFR / MVFR / IFR / LIFR), wind arrow with gusts, visibility, ceiling, temperature/dew point, altimeter, present weather in words, and a fog-risk hint when the spread is 3 °C or less.
- **TAF timeline**: the forecast validity drawn as a flight-category band, with TEMPO/PROB groups stacked as hatched lanes, a "now" marker and hover tooltips.
- **Plain-language TAF**: every forecast group written as a sentence, e.g. *"Temporarily Wed 18:00Z – Wed 22:00Z — Visibility 2 SM, light snow, broken clouds at 800 ft (ceiling)"*.

The METAR/TAF parser (`src/parser`) is dependency-free TypeScript with unit tests.

## Data

Any query returning string fields named `METAR` and/or `TAF`, one station per row. Optional fields: `Station`, `Name`, `Bases`. The aviationweather.gov JSON field names (`icaoId`, `rawOb`, `rawTaf`) are also recognised.

## Options

| Option | Default | |
|---|---|---|
| Plain-language TAF | on | Decoded list of forecast groups |
| Raw reports | off | Original METAR/TAF text |
| Times | UTC | UTC (Z) or the dashboard time zone |
| Minimum card width | 420 px | Cards wrap into a responsive grid |

## Development

```bash
npm install
npm test          # parser unit tests (Vitest)
npm run typecheck
npm run build     # dist/ = module.js (AMD) + plugin.json + img/
```

The plugin is unsigned: Grafana must list it in `allow_loading_unsigned_plugins`. The root `docker-compose.yml` builds and installs it automatically.
