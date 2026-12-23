# Changelog — RIS

## 2.11.0 — 2026-12-23

**Migration**
- A chart no longer draws a missing reading as zero. `null`, `undefined`, `NaN` and empty strings break the trace, are hatched where the stretch is wide enough to see, and are counted in the summary for screen readers. If you replaced missing readings with 0 yourself, pass `null` instead.
- React charts now look like the ones of `js/ris-charts.js`: there were two engines and `BarChart` and `GaugeChart` had drifted apart. `format` replaces `unit` instead of being added to it, and values are no longer written with Italian separators.
- `IntradayChart` and `RisCharts.intraday` mark peaks only with `peakThreshold` or `baseline`. Before, the highest reading of any day was a "PEAK ALERT".
- React `BarChart` names a bar without a category `BAR #01`, not `BAR: #01`. It is the `category` of `onScrub`.
- The `.ris-slider` element is now at least 24px high, to be easier to hit, and its track is drawn inside it. If you styled its `height` or `background`, set `--_track` and `--_thumb`, or style the track pseudo-elements.
- An empty chart writes "NO DATA". Set another text with `noDataLabel`.

**Instruments**
- `RangeSlider` / `<ris-range>`: two ends on one track, over a value or over time. Drag an end or the whole selection, or click. `minSpan` sets the shortest selection, `history` draws the readings behind the track. The ends are native inputs, so keyboard, screen readers and forms work.
- `EventLanes` / `<ris-lanes>`: what happened and when, on parallel tracks with one time axis. Instants, durations, playhead, clock or elapsed time. Each event is also written in words.
- `Slider`: `onCommit` is called once, on release. Escape during a drag goes back to the starting value, without closing the dialog around it. Disabling it during a drag cancels the drag. Optional `ticks`, `baseline` and `history`.
- `js/ris-elements.js`: `<ris-chart>`, `<ris-range>` and `<ris-lanes>` for pages without React. In React projects, `@relic-ui/react/elements` exports `defineRisElements()`.

**Charts**
- `RisCharts.update(el, data, options)` redraws in place: the element, keyboard focus and inspected point stay. React charts do the same when their props change.
- New in React: `IntradayChart`, `BandsChart`. New options: `min`, `max`, `summary`, `noDataLabel`, `maxGap`, `start` and `end` (intraday), `format` on `GaugeChart`.
- Long recordings are thinned to the width of the drawing and keep every peak and every break. 200,000 points used to throw.
- Inspected charts are announced as a slider, with the reading as its value. Before, the value was set on a role that does not support it.
- `RisCharts.wave` stops while it is off screen. Vertical swipes on a chart scroll the page.
- React: `animate` works, and an inline `format` or `onScrub` no longer redraws the chart on every render.
- Charts are legible with forced colors.

## 2.10.0 — 2026-12-22

**Motion**
- `Tooltip`, `Popover`, `Menu`, `Combobox` and `DatePicker` enter in 140ms from the side of their trigger and fade out in 80ms. They still close at once: focus, Escape and `aria-expanded` do not wait, and the fading node is inert, together with anything it had opened. The `CommandPalette` panel enters like `Modal`.
- A panel or KPI tears once, for 180ms, when `data-signal` changes to `stale` or `lost`. Never on load, always behind the text, and brackets, scanlines and scan lines stay in place.
- `data-noise` also drives decorative motion: `calm` stops it, `overdrive` doubles its travel and snaps the loud layers into place once. Motion that tells a state runs at every level.
- `docs/motion-lab.html` shows all three.

**Fixes**
- With reduced motion, popups no longer show for one frame in the top left corner, and `.ris-boot` content appears without a delay.
- The heading of a narrow `data-signal` panel wraps instead of overflowing.

## 2.9.0 — 2026-12-22

**Migration**
- Replace `clip-path: none` on `.ris-panel` with `.ris-panel--flat`. `.ris-select` now uses `min-height: var(--ris-control-h)` instead of a fixed height. The navigation rail is 72px wide.

**Accessibility and foundations**
- Focus ring, glow and diagonal border are no longer cut off by the chamfer (`corner-shape: bevel`, with the previous `clip-path` look as fallback). `--ris-cut` and `.ris-panel--cut-sm|lg` set the size.
- New `--ris-control-line` for the edges of controls (≥3:1). Light theme `--ris-yellow`, `--ris-fg3` and dark `--ris-red`, `--ris-magenta` adjusted: they fell below 4.5:1 on some surfaces.
- Text below 11px raised to 11px. `prefers-contrast` and `forced-colors` supported.
- A closed `.ris-drawer` or accordion panel no longer keeps its controls in the tab order.
- `scripts/check-contrast.mjs` measures every skin, theme and brand. The Motion Lab shows live measurements instead of typed figures.
- Fonts are self-hosted (`css/fonts/`, `css/ris-fonts.css`), no Google Fonts request. Rajdhani removed.

**New layers**
- `data-noise="calm|tactical|overdrive"`, `data-density="compact|standard|touch|auto"`, `data-signal="live|stale|lost"`.

**React**
- New: `Breadcrumb`, `Combobox`, `CommandPalette`, `DatePicker`, `Dropzone`, `EmptyState`, `Menu`, `Meter`, `Pagination`, `Popover`, `Progress`, `RadioGroup`, `SegMeter`, `SignalPanel`, `Skeleton`, `SkeletonGroup`, `Slider`, `Stepper`, `Tooltip`, `Tree`.
- `Panel` draws its chamfer with classes instead of an inline `clip-path`.
- `Modal`, `Sheet`, `CommandPalette` and the popups share one stack: Escape and Tab belong to the top layer, page scroll is released only when the last one closes, and focus returns to the opener. They also work inside a shadow root.
- `Modal` and `Sheet` accept `closeLabel`, `CommandPalette` accepts `escLabel`.
- Test runner added (`npm test`: types, behaviour, axe).

**Forensic Dashboard**
- Uses the kit's stylesheet instead of its own copy. Works from 320px, in every theme and brand, with keyboard and touch; the brand switcher moves to the side rail when the top bar is narrow.
- No longer fails when the browser blocks site data or uses a locale other than the server's.

**Figma Studio Kit**
- Light yellow and grey, dark red and magenta aligned with the CSS.

**Documentation**
- Removed classes that no longer exist (`.ris-glitch`, `.ris-crt`, `.ris-noise`, `.ris-signal-lost`, `.ris-poweron`).
- `css/` is the only source: `node scripts/build-css.mjs` refreshes `docs/css/` and `react/`.

## 2.8.1 — 2026-12-22

- Packaging cleanup: `LICENSE_PRO.md` added to the Forensic Dashboard package, Dockerfile builds from `packages/`.
- Micrographics and All-Access now include the smart-glasses HUD components.
- `@relic/analog` 1.0.1: package entries point at the shipped sources, licence field corrected, specimen stylesheets fixed.

## 2.8.0 — 2026-09-08

- **Tactical Scrubber & Real Telemetry (`ris-charts.js`)**:
  - HUD telemetry powered by 100% real data: real-time readout of values with units (`bpm`, `steps`, `pts`), formatted `HH:MM` timestamps, baseline delta (`Δ +22`), and conditional alerts (`[PEAK ALERT]`, `[MAX PEAK]`).
  - Zero-reflow architecture (60fps): coordinates projected via inverse screen CTM (`svg.getScreenCTM().inverse()`), zero DOM nodes allocated or destroyed during pointermove/touchmove events.
  - Keyboard accessibility & WCAG 2.2 AA: interactive arrow key navigation (Left/Right, `Home`, `End`, `Escape`), live `aria-valuenow` and `aria-valuetext` updates, verified contrast across dark and light themes.
  - Continuous 4.5s phosphor micro-sweep via native SVG `<animateTransform>`, automatically suspended during active scrubbing or hovering.
  - Viewport scroll entrance trigger via `IntersectionObserver` and public `RisCharts.replay()` API.
  - Interactive specimen controls: Animation replay and continuous heartbeat live telemetry streaming simulator.
- **Open-Source Icon Integration (Tabler Icons MIT)**:
  - Migrated to 132 Tabler icons (generic + biofeedback/medical) with consistent 1.75 stroke and 24×24 grid.
  - Inlined unified SVG sprite directly into documentation templates to eliminate network latency and CORS anomalies.
  - Fixed CSS closing brace defects in `ris.css` and `ris-skin-cyber.css` that inhibited responsive rules.
- **RIS Motion System (Tactical HUD Forensic)**:
  - Standardized physical timing tokens (`--ris-dur-instant: 80ms`, `--ris-dur-fast: 140ms`, `--ris-dur-base: 200ms`, `--ris-dur-enter: 240ms`) and hybrid easing curves.
  - Physical `:active` micro-punch on buttons (scale 0.97) and Invert Highlight with 14:1 AAA contrast.
  - Zero-reflow CSS Grid accordion disclosure (`grid-template-rows: 0fr → 1fr`).
  - Cascading Sonner-style HUD toast stack.
  - Tactical mobile bottom sheet with native touch drag handle (35% release threshold) and horizontal Master-Detail push transitions.
  - Calibrated Light Mode cyber skin with technical drafting cyan ink for prolonged optical comfort.

## 2.7.0 — 2026-09-03

- **JSON Token Alignment (`ris.tokens.json`)**: introduced `skin.cyber` branch in official design tokens to explicitly model the tactical cyberpunk palette (dark crimson surfaces, structural red lines, saturated accents, Chakra Petch font).
- **Complete Jetpack Compose Port (`compose/`)**:
  - `Color.kt`: added `RisCyberSkin` aligned with skin tokens.
  - `Shape.kt`: native 45° chamfer cuts (`risClip`, `risClipMirror`, `RisClipSm/RisClip/RisClipLg`).
  - `Type.kt`: typography styles with system font fallbacks.
  - `Theme.kt`: `RisTheme` and `cyberBackdrop` modifier.
  - `Components.kt`: canonical primitives `RisButton` (4 variants with cyber glow), squared `RisTextField`, `RisSubTabs` (including scrollable option), `RisProgressBar` (continuous neon canvas ribbon), `RisPanel`, `RisMeter`, `RisChip`.
  - `Charts.kt`: native Canvas charts `RisLineChart` and `RisTimeSeriesChart` with dynamic day-stride calculation to prevent label overlap.
- **Web Components**:
  - Linear progress bar `.ris-progress` (determinate + indeterminate sliding ribbon) in `css/ris.css` and `css/ris-skin-cyber.css`.
  - Scrollable subtabs variant `.ris-subtabs--scrollable` for mobile viewports (<768px).
  - Extracted `.ris-listrow` and `.ris-stat` classes into core `ris.css` with thematic styling in `ris-skin-cyber.css`.
- **Mobile OLED Safety Guidelines**:
  - Formalized in `GUIDELINES.md §9` the prohibition of full-height edge rulers (`.ris-ruler`) on mobile OLED screens to avoid burn-in and optical artifacts.

## 2.6.0 — 2026-06-30

- **Active / live state animations** in `css/ris-fx.css`: `.ris-rec` (recording, pulsing red dot), `.ris-acquiring` (live acquisition, breathing border), `.ris-playing` (4-bar equalizer), `.ris-scan` (scanning/connection sweep). Motion is always an enhancement (accompanied by label/icon, never color alone — WCAG 1.4.1); each features static fallback under `prefers-reduced-motion`. Demo in FX specimen section. Documented in COMPONENTS.md §FX.

## 2.5.1 — 2026-06-30

- **Responsive / mobile `cyber` skin**: `@media (max-width:767px)` block in `ris-skin-cyber.css` — hidden rulers, ticker repositioned above bottomnav, `background-attachment:scroll` (eliminates iOS jank), glowing bottomnav with red accent, compact list-row (56px thumb), `.ris-stat` with value and short meter. Mobile app-shell demo `docs/mobile.html`.
- **Comprehensive Mobile Specimen**: added responsive `.ris-bottomnav` (visible <768px) to `docs/index.html`. Topbar overflow safeguards below 700px.

## 2.5.0 — 2026-06-30

- **Skin `data-skin="cyber"`** (`css/ris-skin-cyber.css`): Tactical cyberpunk HUD look & feel as an **opt-in layer**, loaded last over the forensic baseline. Dark mode only. Features:
  - Re-saturated neon palette tempered for **WCAG AA** on near-black (red `#ff003c` fill / `#ff4d62` text, cyan `#00e5ff`/`#3df0ff`, green `#00e57e`, yellow `#ffe23a`); **structural red** lines (`--ris-line*`); red-tinted near-black surfaces; crimson-to-black gradient + scanlines + grain.
  - **Default glow** on key chrome: topbar line, solid selection fill, primary button, brackets. Display font → **Chakra Petch**.
  - Opt-in decorative chrome: `.ris-serial`, `.ris-hex`, `.ris-binary`, `.ris-ruler`, `.ris-ticker`.
  - New skin-scoped components: `.ris-listrow` (thumb + title + meta + timestamp), `.ris-stat` (LEVEL/TRUST RANK topbar stat).
- **Specimen**: "Skin: Cyber" topbar toggle + dedicated specimen section. Documented in GUIDELINES §7.

## 2.4.1 — 2026-06-17

- **Light theme contrast fix for `.ris-btn--primary`**: introduced `--ris-on-accent` (#07090a, dark across both themes) to guarantee WCAG compliance on bright accent fills.

## 2.4.0 — 2026-06-17

- **Brand/Social Icons**: added `ris-mail`, `ris-linkedin`, `ris-github`, `ris-medium` glyphs to sprite. Documented in COMPONENTS.md §Icons.

## 2.3.0 — 2026-06-11

- **`RisCharts.eegWaveform(el, channels, opts)`**: multi-channel real-data EEG waveform (per-channel trace, DC offset removed, neon stroke + glow). Distinct from synthetic `wave`. Android port in `ui/theme/Charts.kt`.

## 2.2.0 — 2026-06-11

- **`RisCharts.intraday(el, points, opts)`**: intraday trend chart (hourly axis, baseline median±range band, square red peak markers above threshold). Respects `prefers-reduced-motion`.

## 2.1.0 — 2026-06-11

- **Case-context themes** `data-brand="sealed|field|archive"`: full case-context skins (accent + tinted surfaces in dark, AA ink in light).
- **Advanced components**: accordion (native details), stepper/wizard, slide drawer, command palette, upload dropzone.

## 2.0.0 — 2026-06-11

Evolution from handoff kit to full design system. See `AUDIT.md` for full rationale.

### Breaking
- Palette aligned with high-contrast tactical cyber colors: yellow `#fcee0a`, cyan `#00f0ff`, red `#ff003c` (fill) / `#ff4066` (dark contextual), green `#00e57e`, violet `#9a5cff`, magenta `#ff42c8`, orange `#ff9230`.
- Renamed CSS files: `colors_and_type.css→css/ris-tokens.css`, `relic.css→css/ris.css`.
- Deprecated `--ris-amber*` in favor of `--ris-yellow*`.

### New
- **Light theme** `[data-theme="light"]` — AA-safe ink accents, persistent bright fills.
- **Brand layer** `[data-brand="relic|biohub|omnikon|neutral"]`.
- **W3C Design Tokens** (`tokens/ris.tokens.json`).
- **Complete component catalog**: form controls, table, modal, toast, alert, tabs, tooltip, breadcrumb, pagination, KPI, skeleton, empty, kbd/code, avatar, badge-count, responsive shell.
- **Native SVG icon sprite** (Tabler Icons MIT base).
- **A11y baseline**: verified ≥4.5:1 contrast, `:focus-visible`, `prefers-reduced-motion`, skip-nav.
- **FX layer** (`css/ris-fx.css`).
- **Zero-dependency SVG charts** (`js/ris-charts.js`).

## 1.0.0 — 2026-05 (design_handoff)
Original handoff kit: dark tokens, web primitives, initial Compose port, prototypes.
