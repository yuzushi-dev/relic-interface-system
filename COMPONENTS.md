# RIS v2 — Components Reference

Component usage guide. Each component details: classes, anatomy, required ARIA attributes, implementation notes.
Live specimen: `docs/index.html` (serve the repository root via HTTP).

## Layout Chrome

| Class | Role | Notes |
|---|---|---|
| `.ris-topbar` | Fixed 52px status bar | `<header>`; contains brand, context, global actions |
| `.ris-rail` | Desktop 64px rail | `<nav aria-label>`; hidden on viewports <768px |
| `.ris-bottomnav` | Mobile 60px nav | visible only on <768px; items = `.ris-nav-link`, ≥44px |
| `.ris-nav-link` | Nav item | active: `data-active="true"` or `aria-current="page"` |
| `.ris-shell-content` | Content stage | padding offsets topbar/rail/bottomnav |

## Containers

- **`.ris-panel`** (+`--2`, `--flat`, `--accent`) — anatomy: `.ris-panel-head` /
  `.ris-panel-body` / `.ris-panel-foot`. Head with `.ris-h3` or `.ris-label`.
- **Chamfer size**: `.ris-panel--cut-sm`, `.ris-panel--cut-lg`, or `--ris-cut: <length>` on the element.
- **`.ris-bracket`** — accent corner L-brackets on `position:relative` elements. Used to highlight max 1 item per view.
- **`.ris-grid--2/3/4`** — responsive grids; **`.ris-row`/`.ris-stack`/`.ris-wrap`** flex utilities.

## Buttons `.ris-btn`

Variants: `--primary` (accent fill, 1 per view), `--secondary` (accent-2 outline),
default (graphite), `--ghost`, `--danger`. Sizes: `--sm` 28px, default 36px,
`--lg` 46px, `--icon` (square; requires `aria-label`), `--block`.
Disabled: `disabled` attribute (never class alone). Loading: pair with `.ris-spinner`
bearing `role="status"`.

## Chips and State

- `.ris-chip` + `--accent|yellow|cyan|red|green|violet|magenta|orange`; optional dot `<i class="dot">`.
- `.ris-stream[data-stream="evidence|inference|pending|approved|blocked|gumi|runtime|correction|neutral"]` — provenance tag.
- `.ris-risk[data-risk="none|low|medium|high"]`.
- `.ris-badge-count` (+`--danger`) — counters; for notifications include sr-only text.
- Strict rule: chip copy declares the state; color merely reinforces it.

## Forms

Wrapper **`.ris-field`**: `<label for>` always present and visible;
help text `.ris-field-help`; error text `.ris-field-error` + `data-invalid` on field +
`aria-invalid` and `aria-describedby` on input.

| Control | Class | ARIA / Notes |
|---|---|---|
| Text | `.ris-input` | — |
| Search | `.ris-search` > svg + `.ris-input` | `aria-label` when unlabelled |
| Select | `.ris-select` | native, custom chevron |
| Textarea | `.ris-textarea` | vertical resize |
| Checkbox | `label.ris-checkbox > input[type=checkbox]` | label = hit target (≥24px) |
| Radio | `label.ris-radio > input[type=radio]` | diamond (rotated square); same hit target pattern |
| Switch | `label.ris-switch > input[type=checkbox][role=switch]` | on = accent |
| Slider | `input[type=range].ris-slider` | display live numeric value adjacent to label; for two ends use `<ris-range>` ([Instruments](#instruments-jsris-elementsjs)) |

## Tables `.ris-table`

Wrapper `.ris-table-wrap` (horizontal scroll, optional max-height for sticky head).
Sortable `th`: `aria-sort="ascending|descending"`. Numeric cells: `num` class
(monospace, tabular nums, right aligned). Selected row: `data-selected="true"`.

## Overlays

- **Modal**: `.ris-modal-backdrop` > `.ris-modal[role=dialog][aria-modal=true][aria-labelledby]`
  with head/body/foot. Dismiss: Esc key, backdrop click, button with `aria-label`.
  Focus trap handled by application (or native `<dialog>`).
- **Toast**: stack `.ris-toast-stack[role=status][aria-live=polite]`;
  item `.ris-toast` + `--success|warning|danger`, title `.title`. Auto-dismiss ≥4s.
- **Inline Alert**: `.ris-alert` + variants; icon + `.title` + message copy.
- **Tooltip**: `.ris-tip[data-tip]` — renders on hover AND focus-visible; supplementary text only, never critical copy.
- **Menu**: `.ris-menu` > `.ris-menu-item` (+`--danger`), separator `.ris-menu-sep[role=separator]`.
  For interactive dropdowns: `role="menu"/"menuitem"` + arrow keys. In React use `Menu`, which handles both.

## Secondary Navigation

- **Tabs**: `.ris-tabs[role=tablist]` > `.ris-tab[role=tab][aria-selected]`.
- **Subtabs** (segmented): `.ris-subtabs` same pattern; `.ris-subtabs--scrollable` for horizontal scrolling on narrow viewports (<768px).
- **Breadcrumb**: `nav.ris-breadcrumb[aria-label]`; current page `aria-current="page"`.
- **Pagination**: `nav.ris-pagination`; current page `aria-current="page"`; prev/next with `aria-label`.

## Data and Telemetry

- **KPI** `.ris-kpi`: `.kpi-label` + `.kpi-value` (+`small` unit) + `.kpi-delta.up/.down`.
  Per-metric accent: `--ris-kpi-accent`.
- **Progress bar** `.ris-progress`: continuous linear cyber bar; determinate (`> .bar` with % width) or indeterminate (`.ris-progress--indeterminate > .bar` with continuous ribbon sweep). Replaces Material circular spinners.
- **Meter** `.ris-meter` / **SegMeter** `.ris-segmeter`: `role="meter"` +
  `aria-valuenow/min/max` + `aria-label`.
- **Confidence** `.ris-conf--high|medium|low`.
- **Facet** `.ris-facet`: head (name+stat), row (anchor/track/needle), conf.
- **List row** `.ris-listrow`: horizontal card with `.thumb`, `.body`, `.title`, `.meta`, `.time` (selection: `data-selected="true"`).
- **HUD Stat** `.ris-stat`: compact numeric value `.v` with label `.n` and `.ris-segmeter` for topbar/header.
- **Log** `.ris-log` (span `.t/.ok/.warn/.err`), **Code** `.ris-code`, **Kbd** `.ris-kbd`.

## Advanced Components

- **Accordion** `.ris-accordion` > native `<details>/<summary>` + `.body` — built-in keyboard accessibility and semantics; open = left accent indicator.
- **Stepper** `.ris-stepper` > `.ris-step[data-state="done|active|"]` with
  `.bar` + `.name[data-n]`. For multi-step wizard flows.
- **Drawer** `.ris-drawer[data-open]` + `.ris-drawer-backdrop` —
  `role="dialog" aria-modal` + dismiss via Esc/backdrop identical to modal dialogs.
- **Command palette** `.ris-cmdk` (input + `.ris-cmdk-list` > `.ris-cmdk-item`) —
  items `role="option"` inside `role="listbox"`, selection `aria-selected`. In React use `CommandPalette`.
- **Dropzone** `.ris-dropzone[data-drag]` around a real `<input type="file">`,
  format/size constraints indicated in `.hint`.
- **Popups** (`css/ris-advanced.css`): `.ris-tooltip`, `.ris-popover`, `.ris-combobox-popup`, `.ris-calendar`.
  Positioning, focus and dismissal come from the React components.
- **Tree** `.ris-tree[role=tree]` > `.ris-tree-item[role=treeitem]` > `.ris-tree-row` (`.ris-tree-toggle`, `.ris-tree-label`) + `.ris-tree-group[role=group]`.

## Loading and Empty Feedback

- **Skeleton** `.ris-skeleton` (shimmer; static under reduced-motion).
- **Empty** `.ris-empty`: icon + `.title` + message copy + action CTA.
- **Spinner** `.ris-spinner` with `role="status"` + `aria-label`.

## Charts (`js/ris-charts.js`)

SVG, zero dependencies, RIS aesthetic (hard grid, neon stroke + glow, square markers,
monospace labels). All animations respect `prefers-reduced-motion`.
`opts.label` names the chart. Screen readers also get a summary of the data (count, minimum, maximum,
last value, missing readings) or your own `opts.summary`. When the reader needs every value, add a table.

**Missing readings.** Pass `null` for a reading that is not there: the trace breaks, and the stretch is hatched where it is
at least one pixel wide. The summary counts all of them.
Never pass 0 or the last value instead. In `intraday`, `maxGap` (ms) also turns a silence between two readings
into a gap; `start` and `end` (ms) set the visible window, or it goes from the first to the last reading. With no readings at all the chart writes `NO DATA` (`noDataLabel`).

**Live data.** Call `RisCharts.update(el, data, opts)`, do not empty the element and draw again: focus and the
inspected point would be lost. Options you leave out keep their value. An inspected point is announced again when its
reading changes; a new summary waits up to five seconds while the chart has the focus.

Line, bars and intraday have a scrubber: hover, touch drag, arrows, Page Up/Down, Home, End. Escape ends it.
They call `onScrub(point | null)`; the other charts have no points to inspect. `wave` is decoration and has no summary.

Common options: `width`, `height`, `autosize` (follow the container), `color`, `unit` or `format(value)`,
`label`, `summary`, `noDataLabel`, `animate`.

| Function | Purpose | Key Options |
|---|---|---|
| `RisCharts.line(el, points, opts)` | Time series (HR, weight…) with tactical scrubber | `min`, `max`, `categories`, `area`, `gridX/Y`, `interactive`, `ambientSweep` |
| `RisCharts.bars(el, values, opts)` | Category counts with column focus overdrive & HUD callout | `categories`, `highlight`, `gap`, `interactive`, `ambientSweep` |
| `RisCharts.spark(el, points)` | Inline 96×28 sparkline (compact, non-interactive) | same as line |
| `RisCharts.gauge(el, value01, opts)` | Segmented HUD gauge with active breathing pulse | `segments`, `caption`, `unit`, `interactive` |
| `RisCharts.wave(el, opts)` | Decorative waveform, not data; stops off screen | `freq`, `amp`, `animate:false` for static |
| `RisCharts.bands(el, bands, opts)` | EEG bands / animated horizontal bars | `[{name,value,color}]`, `animate` |
| `RisCharts.eegWaveform(el, channels, opts)` | Multi-channel real-data EEG waveform (live EEG) | `[[v,…],…]`, `colors`, `width`, `height` |
| `RisCharts.intraday(el, points, opts)` | Daily trend with baseline band, peak markers & HUD scrubber | `[{t,v}]`, `baseline:{median,lo,hi}`, `peakThreshold`, `maxGap`, `start`, `end`, `min`, `max`, `hourStep` |
| `RisCharts.update(elOrSvg, data, opts)` | New data or options, in place | same options as the chart |
| `RisCharts.replay(elOrSvg)` | Replays entrance animations on command | accepts SVG or container element |
| `RisCharts.destroy(elOrSvg)` | Removes the chart, its timers and observers | |

## Instruments (`js/ris-elements.js`)

Custom elements for pages without React. They write ordinary RIS markup in the page, so the same CSS, themes
and densities apply. Load `ris-advanced.css` too. In React use `LineChart`…, `RangeSlider`, `EventLanes`.

```html
<script src="js/ris-elements.js"></script>

<ris-chart type="line" label="Heart rate" unit=" bpm" data="60, 62, , 64"></ris-chart>

<ris-range label="Hours" min="0" max="24" value="8, 18" unit=" h" name-start="from" name-end="to"></ris-range>

<ris-lanes label="Session" elapsed
  lanes='[{"id":"cues","label":"Cues","events":[{"t":4000,"label":"Beep"},{"t":9000,"end":15000,"label":"Rest"}]}]'></ris-lanes>
```

| Element | Attributes | Properties | Events |
|---|---|---|---|
| `<ris-chart>` | `type` (`line`, `bars`, `spark`, `gauge`, `bands`, `eeg`, `wave`, `intraday`), `data`, `label`, `unit`, `color`, `min`, `max`, `start`, `end`, `baseline="lo, median, hi"`… | `data`, `options` | `ris-scrub` |
| `<ris-range>` | `label`, `min`, `max`, `step`, `min-span`, `value`, `unit`, `ticks`, `history`, `name-start`, `name-end`, `disabled` | `value`, `options` (`format`, `endLabels`…) | `ris-change`, `ris-commit` |
| `<ris-lanes>` | `label`, `lanes`, `start`, `end`, `now`, `elapsed`, `now-label`, `empty-label` | `lanes`, `options`, `selected` | `ris-select` |

- **Change and commit.** `ris-change` follows the drag: use it to redraw. `ris-commit` comes once, on release: use
  it to send a command, save or fetch. Escape during the drag goes back and does not commit.
- **One window.** Give the range's value to the chart and to the lanes, both as `start` and `end`.
- **Reset.** `value` in the markup is what a form reset goes back to, as in a native input.
  `--ris-lanes-label` sets the width of the lane names, to line the two up (see `docs/index.html#instruments`).
- **Events in words.** Tones (`neutral`, `accent`, `cyan`, `green`, `yellow`, `red`, `violet`) and shapes (`diamond`,
  `square`, `triangle`, `tick`) help the eye; the `label` says what happened. It is read aloud and shown when selected.

## Noise, Density, Signal

One attribute each, on `<html>` or any container; the nearest one wins.

- **`data-noise="calm|tactical|overdrive"`** (`css/ris-fx.css`) drives decoration only.
  Stage: `.ris-stage`. Layers, always `<i aria-hidden="true">`: `.ris-deco--scan`, `--barcode`
  (from `tactical`); `--hazard`, `--slab`, `--ghost`, `--tear` (`overdrive` only).
  `.ris-offset[data-text]` prints a misregistered copy behind a heading; the real text is untouched.
  `.ris-stagger` shifts every other child by 10px without changing the reading order.
  It also sets how much decoration moves. `calm` stops `.ris-holo`, `.ris-pulse-glow`, `.ris-flicker`,
  the idle sweep of the charts and the gauge breathing, and shows `.ris-boot` content at once.
  `overdrive` doubles the travel, and the loud layers snap into place once when they appear.
  States keep moving at every level: `.ris-rec`, `.ris-acquiring`, `.ris-playing`, `.ris-scan`,
  `.ris-radar`, `.ris-peak-pulse`, caret, spinner, progress, skeleton.
- **`data-density="compact|standard|touch|auto"`** sets `--ris-control-h`, `--ris-control-h-sm`,
  `--ris-row-y`, `--ris-pad`. Popups are rendered in `<body>`: set density on `<html>` if they must follow it.
- **`data-signal="live|stale|lost"`** on `.ris-panel` or `.ris-kpi`. Required content: a
  `.ris-signal-tag` with the state in words, and the age of the reading. The interference is
  an echo of that text and disappears in forced colors. Changing the attribute to `stale` or `lost`
  tears the panel once (180ms, behind the text; none with `data-noise="calm"` or reduced motion).
  Nothing plays on load. Browsers without `@property`, `color-mix()` or CSS `sin()` skip the tear;
  so do shadow roots and panels with a `transition` of their own. The resting pattern stays.
  Do not switch the state more than once a second: each change is a flash, and WCAG 2.3.1 allows three per second at most.
- **Popups** (`.ris-tooltip`, `.ris-popover`, `.ris-menu` in `<body>`, `.ris-combobox-popup`, `.ris-calendar`)
  enter by themselves; set `--_pop-from` (default `0 -4px`) for the side they come from. The React
  components close at once and fade the inert node, with any popup or dialog opened from it.
  In plain HTML add `inert` and `data-closing`, then remove the element when its animation ends.

```html
<div class="ris-panel" data-signal="stale">
  <div class="ris-panel-head"><span class="ris-label">Heart rate</span><span class="ris-signal-tag">Stale</span></div>
  <div class="ris-panel-body"><div class="ris-numeric">62</div><div class="ris-small">Last reading 14 minutes ago</div></div>
</div>
```

## FX (`css/ris-fx.css`)

Optional and decorative. Every effect has a static fallback under reduced motion.

| Class | Effect |
|---|---|
| `.ris-boot` | Staggered reveal of the children (one-shot) |
| `.ris-caret` | Terminal caret |
| `.ris-data-updated` | One flash on a refreshed row |
| `.ris-glow-text`, `.ris-glow-border`, `.ris-pulse-glow`, `.ris-holo` | Opt-in glow |

**Active / live states** — motion **always** accompanies a label or icon (never color alone,
WCAG 1.4.1); static fallback recognizable under reduced-motion.

| Class | State | Markup |
|---|---|---|
| `.ris-rec` | recording | `<span class="ris-rec">Rec · 00:42</span>` (pulsing red dot via `::before`) |
| `.ris-acquiring` | live acquisition | on `.ris-panel` → breathing border (glow in/out) |
| `.ris-playing` | streaming playback | `<span class="ris-playing"><i></i><i></i><i></i><i></i></span>` (equalizer) |
| `.ris-scan` | scanning/connection | on container → vertical sweep beam (requires `overflow:hidden`) |

## Icons (Tabler Icons · MIT License)

The system iconographic set is built on the open-source **Tabler Icons** library (pure MIT License, 24×24px grid, `stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round;`).
Ensures geometric precision, professional vector rendering, and optical consistency across HUDs, telemetry, and mobile interfaces.

`<svg class="ris-icon" aria-hidden="true"><use href="icons/ris-icons.svg#ris-NAME"/></svg>`
Sizes: `--sm` 14px, default 18px, `--lg` 24px, `--xl` 32px.
Complete set of 132 icons: generic (nav, actions, state, system, connectivity, charts) +
biofeedback (`heart`, `heart-pulse`, `ecg`, `hrv`, `pulse`, `bp`, `blood-drop`,
`spo2`, `brain`, `eeg`, `meditation`, `stress`, `focus`, `sleep`, `bed`, `lungs`,
`respiration`, `wind`, `steps`, `run`, `walk`, `flame`, `vo2`, `pai`, `dumbbell`,
`scale`, `body`, `bia`, `muscle`, `bone`, `water`, `temperature`, `dna`, `pill`,
`stethoscope`) + devices/implants (`nfc`, `implant`, `chip-card`, `hand-chip`,
`watch`, `sensor`, `scan`, `fingerprint`).

**Brand / Social**: `mail` (stroke glyph) + solid marks `linkedin`,
`github`, `medium` — solid logos override sprite defaults with
`fill="currentColor" stroke="none"`. Use **only** for links navigating to those
platforms (never as generic decoration).

## Skin `cyber` (`css/ris-skin-cyber.css`, opt-in)

Active with `data-skin="cyber"` on `<html>` + `<link>` loaded **last**.
Supports both Dark HUD and Light drafting themes. See GUIDELINES §8 (intentional opt-in over de-slop, AA preserved).

**Skin-scoped components:**
- `.ris-listrow` — list row with `.thumb` (img/box 84×48) + `.body` (`.title`
  display/cyan + `.meta` mono/red) + `.time`. Selection: `data-selected="true"`
  → **solid fill** + inverted text. Reference: Load Game / Contacts / Inventory.
  For navigable lists use `role="listbox"`/`option` + `aria-selected` in markup.
- `.ris-stat` — topbar stat: `.v` (value display/cyan) + `.n` (label/green) +
  `.ris-segmeter` (segmented meter). Always assign `aria-label` to the meter.

**Decorative utilities** (pure decor → `aria-hidden="true"`):
- `.ris-serial` — device serial codes (`<b>` for illuminated portion). E.g. `PROTOCOL 6520-A44`.
- `.ris-hex` — hex dump block (use `<pre>`).
- `.ris-binary` — vertical binary stream for viewport corners.
- `.ris-ruler` + `--left`/`--right` — fixed edge notch rulers on desktop viewport margins.
- `.ris-ticker` — fixed monospace telemetry block (bottom-left default).

**Automatic overrides** (no additional classes required): topbar with red
glow line, `.ris-btn--primary` with accent glow, solid table row selection, `.ris-tip` with
yellow border, red `.ris-panel`/`.ris-bracket`, cyan glow on input focus.

**Mobile** (`@media ≤767px`): base system switches to topbar + `.ris-bottomnav`;
the skin hides `.ris-ruler`, elevates ticker above navigation bar, applies red glow
line to bottomnav, compacts `.ris-listrow` and `.ris-stat`, and switches to
`background-attachment:scroll` (prevents iOS repaint jank). Demo: `docs/mobile.html`.

## Motion System & Animated Components (v2)

Integration of Tactical Cyber HUD aesthetic + zero-reflow micro-motion engineering (zero reflow, 60fps, WCAG 2.2 AA).

### 1. Accordion Disclosure (`.ris-acc`)
Transition via **CSS Grid (`grid-template-rows: 0fr → 1fr`)** in 200ms (`--ris-dur-base`) with `--ris-ease-out`:
```html
<div class="ris-acc">
  <div class="ris-acc-item" data-open="false">
    <button class="ris-acc-trigger" aria-expanded="false" onclick="this.setAttribute('aria-expanded', this.getAttribute('aria-expanded')==='true'?'false':'true'); this.parentElement.setAttribute('data-open', this.getAttribute('aria-expanded'))">
      <span>[ PART 01 ] // ENCRYPTED CHANNEL</span>
      <span class="ris-acc-chevron">▼</span>
    </button>
    <div class="ris-acc-drawer">
      <div class="ris-acc-body">
        <div class="ris-acc-body-inner">Zero reflow fluid disclosure.</div>
      </div>
    </div>
  </div>
</div>
```

### 2. Mobile Bottom Sheet (`.ris-sheet`)
Replaces centered modals on viewports `<768px`. Slides from bottom (`translateY(100%) → translateY(0)`) in 240ms (`--ris-dur-enter` with `--ris-ease-out`):
```html
<div class="ris-sheet-backdrop">
  <div class="ris-sheet">
    <div class="ris-sheet-handle"></div>
    <div class="ris-sheet-head">
      <div class="title">[ HUD // QUICK ACTIONS ]</div>
      <button class="ris-btn ris-btn--sm">&times;</button>
    </div>
    <div class="ris-sheet-body">...</div>
    <div class="ris-sheet-foot">...</div>
  </div>
</div>
```

### 3. Tactical Mechanical Switch (`.ris-switch`)
Physical 140ms sliding snap (`--ris-dur-fast` with `--ris-ease-snap`):
```html
<label class="ris-switch">
  <input type="checkbox" checked>
  <span>TACTICAL SCANNER OVERLAY</span>
</label>
```

### 4. Radar Sweep HUD (`.ris-radar`)
Continuous 2.2s scanning beam with optical reticle and static fallback under `prefers-reduced-motion`:
```html
<div class="ris-panel ris-radar" style="min-height:120px;">
  <!-- telemetry copy with z-index:2 -->
</div>
```

### 5. System Toast Stack (`.ris-toast-stack`)
Cascading stacked layout with progressive scale (`scale(0.96)`) Sonner-style:
```html
<div class="ris-toast-stack">
  <div class="ris-toast">
    <div>
      <span class="title">[ TELEMETRY UPDATED ]</span>
      <div>Packet #084-K received and validated.</div>
    </div>
  </div>
</div>
```
