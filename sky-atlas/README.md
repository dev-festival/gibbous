# Gibbous — Birth sky atlas

Generate a three-page US Letter astronomical report in a browser. The calendar, artist reference and source table use one calculated report. Historical time conversion, ephemeris calculations and vector PDF export run on the device. Place search uses MapTiler when configured and includes an offline city directory. The application has no accounts, analytics, database or birth-detail logging.

## Run locally

Install Node.js 22.12 or later. From the `sky-atlas` directory run:

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite (normally **http://127.0.0.1:5173**). Set `VITE_MAPTILER_KEY` in `.env.local` to enable the MapTiler Outdoor basemap. Allow your preview and deployment hosts in the key’s MapTiler settings. The bundled coastline map is available as a fallback. Click or tap the map to drop a pin at that coordinate. The browser estimates the time zone from the coordinates, automatically before generating the report. To serve a production build, run `npm run build` and serve the contents of `dist/` from the root of any static HTTP server. Dependency installation requires internet access; MapTiler loads map tiles over the network when configured.

The initial display is the Lawrenceville Sky Atlas. Open Customize to use the right-side controls tray, which contains the event details, personalization, filament and typography controls, 3D lighting, and card exports. Preview tabs and Download PDF remain above the display. Close it to inspect the atlas or 3D card. The Generate report button stays available at the bottom of the tray. Set the date and local time using the main-screen dials. Use the Location finder to search for a city or drop a pin, fine-tune latitude and longitude with the coordinate scales, and use the crosshair to recenter the map on the selected pin. Location updates apply automatically. Use the three preview tabs to inspect the pages. The Title, Subtitle, Event detail and map settings are applied when you select Generate report. Title defaults to the month and year, Subtitle is optional (120 characters maximum), and Event detail defaults to the event type or custom event name. Download PDF exports the three report sheets and, when enabled, an additional location-map sheet. Print at actual size on US Letter. The downloaded example is in `output/pdf/Gibbous-1987-07-14.pdf`.

City search includes a compact local copy of the [GeoNames cities500 directory and administrative regions](https://download.geonames.org/export/dump/), distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Names, coordinates and time zones are grouped by initial for on-demand loading.

## Calculations

- Supported local dates are 1900–2100 inclusive. Full historical IANA rules from moment-timezone (2026f in the lockfile) resolve the wall clock. Repeated times require choosing an occurrence. Skipped birth times are rejected. Historical records may be approximate, particularly before 1970; future offsets reflect currently projected rules.
- The city-timezones catalog is bundled locally, with the supplied Lawrenceville coordinates added. Latitude and longitude are signed decimal degrees, north and east positive. Manual coordinates and IANA zone selection support places outside the catalog.
- MIT-licensed Astronomy Engine 2.1.19 supplies the ephemeris. This allows static, browser-local distribution and introduces small numerical differences from the reference's Swiss Ephemeris/Moshier path. The dependency lock fixes the model version.
- Rise/set uses the upper limb with 34 arcminutes of standard refraction and a sea-level unobstructed horizon. Civil twilight uses the geometric solar center at -6°. Each event is found in UTC and assigned to its local civil date before minute rounding. Tables retain multiple events of the same type. A trailing + denotes rounding into the next day. A dash marks an absent event or noon sample.
- The birth snapshot uses geometric topocentric coordinates of date with north-clockwise azimuth. Illumination is the visible fraction derived from the phase angle between the apparent Moon-to-Sun and Moon-to-Earth vectors. Primary phases use the geocentric ecliptic longitude difference. Phase names use the waxing/waning quadrant, with the primary name within 0.25° of its defining longitude.
- Daily illumination is sampled at local noon (the first occurrence for a repeated noon). On the charts the birth row uses the birth instant; a conjunction row shows the new moon. When both occur on the same day, the new-moon symbol is on the left and the birth disk on the right. Their chart time markers remain independent.
- The analemma samples every calendar date at noon at the **January 1 standard UTC offset**, fixed throughout the year. The static standard-offset table comes from Python tzdata 2026c and can be rebuilt with `scripts/standard-offsets.py`. This explicitly handles southern-hemisphere DST and negative DST conventions. The horizontal coordinate is apparent minus mean solar time in minutes, calculated using apparent sidereal time and geocentric solar right ascension of date. The vertical coordinate is solar declination of date. The analemma cross marks the selected calendar day's fixed-noon sample.

[Ephemeris methods](https://github.com/cosinekitty/astronomy/blob/master/source/js/README.md) · [IANA time zones](https://www.iana.org/time-zones) · [City catalog](https://github.com/kevinroberts/city-timezones)

## Chart reuse

`astronomy.mjs` returns data without page coordinates. `geometry.mjs` exports `chartGeometry(report, {sparse})` with a local coordinate system, dimensions, named vector groups, individually named traces, phase symbols, marker types, labels and an optional legend. The month/year and coordinates belong to its heading layer. `pages.mjs` places those groups on each sheet and adds page-specific notes, margins and footers. PDF export renders the same SVG page descriptions used by the preview. The Calendar and Artist reference tabs each export the displayed report as a face-up STL in millimeters. The calendar is 194 × 238 mm and the artist card is 150 × 238 mm. Both have a 2.0 mm base and 0.6 mm raised artwork. Use a 0.20 mm first layer and fixed 0.20 mm layers. Slice the STL in Bambu Studio, add one filament change at layer 11 (2.20 mm), and slice again. Downloads are generated locally and are publicly accessible.

## Two-sided map cards

Frame the Event Location map and generate the report. With **Include location map in PDF and 3MF** checked (the default), select **Map (back)** to inspect the simplified map artwork. It uses the size of the last selected chart tab. Use **Download map card 3MF** to export the two-sided card. Uncheck the option for a three-page PDF and a flat-backed card, coupon and stand. The STL is always front-only. Select **3D print** to rotate, pan and zoom the actual card mesh, switch the layout, or inspect the front and back directly. Enable **Show toe stand** above the preview to see the Calendar or Artist reference seated in the stand. The Print filaments controls update the 3D materials immediately. Select from the local Bambu Studio single-color catalog, save frequently used Bambu filaments to My filaments, or add a named custom spool using its brand, material, color name, RGB swatch and surface finish. Basic/satin, matte, silk, glossy and metallic use distinct approximate studio materials in the 3D preview, inferred from Bambu's filament family or selected for a custom spool. Saved spools and assignments are kept in the browser. The Calendar and Artist reference 3MF exports include the full card on plate 1, the print coupon on plate 2 and the 135 mm toe stand on plate 3. The coupon uses the same filament assignments as the card. The stand uses a dedicated clear PLA slot with the Generic PLA profile. The preview shows a fixed frosted finish. The coupon layout exports a single plate. Font weight, title size and subtitle size rebuild the print lettering when a slider is released, using the last generated report. Title alignment and title/subtitle sizes also apply to the PDF. Choose a typeface from Inter, Gibbous Sans, Sky Atlas Script, Libre Baskerville and Space Mono. The selected local TrueType fonts are embedded in the vector PDF and in the SVG rasterized into the 3D card. Sky Atlas Script uses handwritten lettering for the title, subtitle and event detail with Inter for the technical chart labels. Light angle and elevation adjust the direction and length of the relief shadows in the 3D preview. Existing layouts reuse the generated geometry until the next report is generated. The download uses the current map framing and the generated report's pin. The map includes a simplified selection of visible geography, a coordinate grid, the pin and attribution. When using the offline map, only coastlines, the grid and the pin are available.

For a color and finish test, select **3D print**, open **Print** in the controls tray and choose **Print coupon** under **Card layout**. The 76 × 44 mm sample uses the card's lettering sizes, line weights and relief. It includes a title sample, the first subtitle line (or “Moonrise / sunset”), all six event traces, a grid crossing, phase symbols and an event marker. Long text is shortened to fit. With the location map enabled, the 3MF includes a map detail centered on the pin. The STL has a flat back.

Open the 3MF as a project in Bambu Studio. The export uses the Bambu Lab X1 Carbon 0.4 mm nozzle and 0.20 mm Standard profile. Expand each assembly in Prepare to see the filament assignments for **Card body**, **Event location** and **Sky Atlas**. Parts using the same spool share a slot. The exporter matches Bambu profiles by material and uses generic presets for custom spools. Unrecognized materials fall back to Generic PLA. Verify the profiles for your spools and map the slots to your printer when sending the job. Place the flat map side against the bed and use fixed 0.20 mm layers including the first layer. The map inlay and its matching recess are 0.40 mm deep. The body ends at 2.00 mm and the raised chart ends at 2.60 mm. Select plate 2 to slice just the coupon or plate 3 to slice the stand. The stand sits flat on its embossed underside and has a 12 mm lip, a 2.45 mm slot and a 10° backward lean.

## Checks

```sh
npm test
npm run test:e2e
npm run build
```

The browser tests require installed Google Chrome and Poppler's `pdftoppm` on PATH. Set `BROWSER_CHANNEL=msedge` to use Edge. The browser suite opens the app in a Tokyo-zone browser, selects the Georgia location, generates the report, inspects all three tabs, downloads the PDF and opens it with Poppler to render the report and map pages. It also exercises the New York DST gap and fold. The calculation suite covers the reference snapshot, a Sydney leap day, a DST-changing month, polar night in Longyearbyen, the skipped Apia calendar day, and simultaneous birth/new-moon rows.


The [reference verification record](VERIFICATION.md) includes the independent PyEphem comparison, the midnight boundary, all displayed differences from the supplied table and reproducibility instructions.

