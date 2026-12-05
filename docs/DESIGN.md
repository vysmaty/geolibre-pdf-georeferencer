---
name: GeoLibre PDF Georeferencer
description: Scoped documentation of the existing GeoLibre extension's implemented interface.
colors:
  foreground: "hsl(var(--foreground, 222 25% 15%))"
  background: "hsl(var(--background, 0 0% 100%))"
  border: "hsl(var(--border, 215 16% 78%))"
  muted-foreground: "hsl(var(--muted-foreground, 215 15% 38%))"
  primary: "#116d5c"
  control-accent: "#147b68"
  focus: "#297faa"
  error: "#b62534"
  error-dark: "#ff9aa7"
  note: "#ba8623"
  marker: "#ad2734"
  on-accent: "#fff"
  page-surround: "#e9e9e5"
typography:
  body:
    fontFamily: "system-ui, sans-serif"
    fontSize: "13px"
    lineHeight: 1.5
  intro:
    fontSize: "14px"
    lineHeight: 1.6
  help:
    fontSize: "12px"
  label:
    fontWeight: 550
  legend:
    fontWeight: 650
  button:
    fontFamily: "system-ui"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
rounded:
  control: "4px"
spacing:
  label-gap: "5px"
  small: "8px"
  group: "12px"
  panel: "16px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
    typography: "{typography.button}"
---

# Design System: GeoLibre PDF Georeferencer

## Overview

This is an ordinary extension of GeoLibre's existing map workspace. GeoLibre remains the visual authority for navigation, map controls, panel chrome and theme. This document records only the PDF workbench; it does not define a new identity or a global GeoLibre design system.

The workbench is a compact, vertically ordered technical form beside the map. Czech and English use the same hierarchy and layout. Instructions, units and accuracy notes remain close to the controls they explain. There is no independent display typography or decorative illustration.

Evidence: [source styles](../style.css), [workbench behavior](../src/workbench.ts), and [labels](../src/i18n.ts). [Real GeoLibre host](screenshots/real-host.png) shows the integrated panel, map preview and saved state. [Dark failure](screenshots/dark-error.png) and [narrow layout](screenshots/mobile.png) are integration-harness captures, not replacements for the host's visual authority.

## Colors

Host-supplied HSL custom properties control foreground, background, borders and muted help; the frontmatter preserves their literal CSS expressions and light fallbacks. The host's `.dark` ancestor selects the lighter error color. Theme values must continue to come from GeoLibre.

The local green primary identifies “Show on map”; the related control accent identifies ranges and the OSNAP checkbox. Error colors belong to failure status text, the amber note stroke to the preview-accuracy caveat, and the red marker to selected PDF positions. White text and rings separate markers from drawing content. The fixed pale page surround frames the PDF canvas rather than acting as the panel's theme background.

**The Host Theme Rule.** Keep the workbench's neutral surfaces connected to GeoLibre's existing theme properties; local semantic accents do not replace the host palette.

## Typography

The system font stack keeps the form consistent with a desktop mapping utility. Body, introduction and help roles use the sizes above. Labels and status text share the medium label weight; legends are slightly stronger. Numeric text inputs use tabular figures so coordinates remain easy to scan. Buttons use the compact semibold role; the underlined remove-preview action uses normal weight. PDF markers use semibold 11px text with a 24px line height.

The panel title belongs to GeoLibre's container. Do not infer a display type scale from the integration harness heading.

## Layout

The workbench fills its host container with panel spacing and a single vertical flow. Label/control groups use the label gap and a group-sized bottom margin. Coordinate pairs, scale and angle use equal columns with `minmax(0, 1fr)` and the group gap. Fieldsets have 10px top padding and group-sized horizontal padding.

Inputs and selects are full width with a 36px minimum height; buttons are full width with a 40px minimum height. The PDF viewport scrolls independently, with a 100px minimum and 440px maximum height. Preview zoom expands the stage from 100% to 600%; it does not enlarge the surrounding form.

At viewport widths of 360px or less, panel padding becomes the group spacing and paired gaps become the small spacing. Pairs remain two columns. The narrow capture demonstrates the form's wrapping and vertical flow; surrounding host panel placement is outside this stylesheet's scope.

## Elevation & Depth

The workbench defines no shadows. Thin borders, fieldset legends and whitespace separate controls; the map and PDF carry the visual content. Marker outlines create visibility over drawings without adding floating card treatments. No animation or transition system is declared.

## Shapes

Controls and fieldsets share gently rounded corners. Status and PDF viewport borders remain rectangular. Markers are circular, 28px across, with a 2px white border and 2px semantic outline. The accuracy note uses a single left stroke rather than a filled alert card.

## Components

- **Form fields:** visible captions label their controls through `aria-labelledby`. Inputs retain native editing and decimal keyboard hints. Coordinate labels show notation, direction and units; switching survey/CAD notation converts valid existing entries instead of reinterpreting them.
- **Basemap transformation:** a standard select follows the export CRS. Czechia is the default (EPSG 5239, stated accuracy 1 m); the regional Czechia/Slovakia option uses EPSG 15965 (stated accuracy 6 m). The accuracy note follows the selection. Changing it removes the existing map preview and reports that “Show on map” must be pressed again; export retains the original S-JTSK coordinates.
- **Placement method:** point plus scale shows scale, rotation and P1. Two points hides scale/rotation and reveals P2 plus the independent-error caveat. Selecting P1/P2 determines the next canvas click; numeric PDF positions provide an alternative to pointer placement.
- **PDF stage:** the crosshair canvas accepts point selection. Labeled markers sit above it without intercepting clicks. Optional snapping reports its result in status; extraction limitations remain visible in help text.
- **Actions:** filled green previews the transform; the bordered secondary action exports GeoPDF; the underlined action removes the map preview. Preview opacity is adjustable independently. Help explicitly distinguishes the raster map preview from the vector-preserving original-PDF export.
- **Permanent image and raster export (0.2.0):** a bordered “Add permanent layer” action sits directly after preview, followed by help explaining that the project must be saved to disk. Removing the preview remains a separate underlined action. GeoPDF retains its own bordered action; a labeled native select then chooses GeoTIFF or PNG ZIP for “Export raster”. Raster resolution, opacity behavior and keeping the PNG sidecars together are stated nearby in both languages. All new actions inherit the existing busy, disabled, focus, theme and status treatment. Layer opacity, visibility, order and removal are subsequently owned by GeoLibre's Layers panel. Existing desktop and narrow screenshots show the extended form without horizontal overflow.
- **Interaction states:** enabled button hover applies brightness `.93`. Keyboard focus uses a 3px focus outline with 2px offset. Disabled controls use opacity `.55`. Processing locks inputs, selects and buttons and sets `aria-busy`; completion restores available actions. Preview/export require a loaded page.
- **Signature export choice:** populated signature data blocks ordinary export and reveals the existing amber note treatment plus a separate bordered “Export modified copy (signatures will be invalid)” button ([captured state](screenshots/signature-choice.png)). Empty signature fields and zero-filled placeholders retain ordinary export. The explicit action saves `-georef-modified-copy.pdf`, identifies the modified copy in its title/subject, and reports that original signatures do not validate this output. The input file stays unchanged. A new file or page resets the offered choice. This state reports detected signature data, not a signature-validity assessment, and inherits the existing button, note and status styling.
- **Status and failure:** a bordered, wrapping status region uses `role="status"` and polite announcements for ready, processing, selected, previewed, saved, cancelled and failed outcomes. Failure changes text to the theme-appropriate semantic error color. Replacing a file clears the old document, page, markers and map preview before fallible loading. Changing pages clears page-dependent state before rendering, so a failed replacement cannot leave the old drawing exportable as the new selection.

**The State Visibility Rule.** Keep operation results and failure text visible in the status region, with disabled actions reflecting the actual loaded page.

Version 0.4.0 replaces the output-CRS select with a plain help line identifying fixed EPSG:5514. The survey/CAD input selector remains. A note immediately before GeoPDF export appears only for the regional datum operation, in the chosen language, explaining GeoLibre 3.12.0's EPSG precedence and offering permanent layers or COG. It uses the existing 1px amber note treatment, wraps in the narrow panel, and does not disable export or alter exported metadata.

## Do's and Don'ts

Version 0.3.0 adds “COG for GeoLibre — EPSG:3857 (.tif)” as the default raster format, retaining the native S-JTSK GeoTIFF and PNG choices. Its label and adjacent help explicitly identify the fixed map projection, north-up resampling and applied datum conversion. Existing controls, disabled/busy states, native select, focus and theme are retained.

Version 0.2.1 clarifies the existing datum selector as “S-JTSK to WGS84 transformation (map and export)” in both languages. The accuracy note states that export retains native S-JTSK coordinates and includes the selected transform, whose use depends on the reader. This changes existing copy only; it adds no controls, layout or visual treatment.

- **Do** preserve GeoLibre's chrome and host theme inheritance when extending this workbench.
- **Do** retain both language variants, direction/unit labels, numeric point entry, keyboard focus and the visible preview/export accuracy distinctions.
- **Do** verify the workbench in the real host as well as narrow and dark integration views.
- **Don't** promote these local green actions, PDF markers or harness headings into a replacement GeoLibre identity.
- **Don't** reuse a prior page's visual selection or enabled export state after a failed file/page replacement.

This pass documents the resolved stale-state and dark-error treatments evidenced above. It introduces no global design rules, generated palette ramps or new component system; no unrelated host drift is repaired or canonized.
