# Gibbous type family · 0.2

Gibbous Sans (300, 400, 500, 600) and Gibbous Mono (400, 500) are experimental webfont derivatives of IBM Plex Sans and IBM Plex Mono, released under the accompanying SIL Open Font License 1.1.

Version 0.2 redraws O/o with asymmetric waxing counters, C/c and G with crescent-shaped terminals, and Q with a lunar disk and orbital tail. The Sans styles include an expressive waxing-gibbous lowercase o through the OpenType ss07 stylistic set, used in the website wordmark. Mono uses a less pronounced contrast for small measurements. Both families retain eight monochrome lunar phase characters U+1F311–U+1F318 and the original typefaces' language, technical-symbol and OpenType feature coverage. The phase characters follow the standard northern-hemisphere schematic sequence; the site's plotted phases are computed independently from astronomical data.

The WOFF2 fonts load locally via gibbous.css. Rebuild with Python, FontTools and Brotli using ../../scripts/build-gibbous-fonts.py and the six corresponding static TTFs from https://github.com/IBM/plex/tree/master/packages. Rename the inputs according to the script's usage notes.
