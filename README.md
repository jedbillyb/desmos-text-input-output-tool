<p align="right"><a href="https://jedbillyb.com"><img src="https://img.shields.io/badge/jedbillyb.com-000?style=for-the-badge&logo=archlinux&logoColor=blue" /></a></p>
<div align="center">

<img src="icons/android-chrome-512x512.png" width="128" alt="Desmos Text I/O" />

# Desmos Text Input/Output Tool

**Import and export Desmos graphs as JSON - in one click.**

[![Firefox](https://img.shields.io/badge/Firefox-Add--on-FF7139?style=flat-square&logo=firefox)](https://addons.mozilla.org/en-US/firefox/addon/desmos-text-input-output)
[![Chrome](https://img.shields.io/badge/Chrome-Web_Store-4285F4?style=flat-square&logo=googlechrome)](https://chromewebstore.google.com/detail/desmos-text-inputoutput-t/jlophcoemmgjnoihkdhalpljpkcldmnl)
[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](./LICENSE)
[![Manifest](https://img.shields.io/badge/Manifest-V3-brightgreen?style=flat-square)](./manifest.json)

</div>

---

A browser extension for Chrome and Firefox that lets you export any Desmos graph or notebook as raw JSON and import it back - useful for working across multiple browser tabs, sharing, or keeping local backups without logging in or saving online.

*Note: Local JSON files may occasionally become outdated if Desmos updates its internal state/template format; items saved online in Desmos are updated automatically.*

## Features

- **Smart export** - In a Notebook, export a selected graph cell, the graph open in fullscreen, highlighted notes or cells, or the whole notebook. On a calculator, export the whole graph.
- **Smart import** - Import standalone graph JSON into the selected Notebook graph cell (or the fullscreen graph), paste Notebook selections at the cursor, or replace a whole notebook as a fallback
- **Direct copy-paste** - Copy writes JSON plus Desmos Notebook's native clipboard format, so `Ctrl+V` works in a Notebook even without the extension. Exported graph JSON pastes as a new graph cell.
- **Ace editor** - Syntax-highlighted, validated JSON editor built into the popup
- **Dark mode** - Full dark theme support
- **Keyboard shortcuts** - Faster workflow without reaching for the mouse
- **Cross-browser** - Works on both Chrome and Firefox via Manifest V3

---

## Installation

### Firefox

Install from the [Firefox Add-ons store](https://addons.mozilla.org/en-US/firefox/addon/desmos-text-input-output), or load temporarily for development:

1. Download the latest release from the [releases page](https://github.com/jedbillyb/desmos-text-input-output-tool/releases)
2. Open Firefox and go to `about:debugging`
3. Click **This Firefox** → **Load Temporary Add-on**
4. Select `manifest.json` from the downloaded extension folder

### Chrome

Install from the [Chrome Web Store](https://chromewebstore.google.com/detail/desmos-text-inputoutput-t/jlophcoemmgjnoihkdhalpljpkcldmnl), or load unpacked for development:

1. Go to `chrome://extensions/`
2. Enable **Developer mode**
3. Click **Load unpacked** and select the extension directory

---

## Usage

> Refresh any already-open Desmos tab once after installing or reloading the extension.
> Supports **2D**, **3D**, **Geometry**, and **Notebook** · Shortcuts: **`Ctrl+E`** (Export) · **`Ctrl+I`** (Import) · **Copy** writes JSON + native Notebook `Ctrl+V` paste.

### 2D Calculator

Export any 2D graph and import it into a blank tab.

<table>
  <tr>
    <th align="center" width="50%">Export &amp; Copy</th>
    <th align="center" width="50%">Import (Blank Tab)</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/gifs/demo-calc-2d-export.gif" alt="Export 2D graph" /></td>
    <td align="center"><img src="docs/gifs/demo-calc-2d-import.gif" alt="Import 2D graph" /></td>
  </tr>
</table>

### 3D Calculator

Export any 3D graph and import it into a blank 3D tab.

<table>
  <tr>
    <th align="center" width="50%">Export &amp; Copy</th>
    <th align="center" width="50%">Import (Blank 3D Tab)</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/gifs/demo-calc-3d-export.gif" alt="Export 3D graph" /></td>
    <td align="center"><img src="docs/gifs/demo-calc-3d-import.gif" alt="Import 3D graph" /></td>
  </tr>
</table>

### Notebook Pipeline

Export 2D & 3D graphs into Notebook cells, then export and clone the whole Notebook.

<table>
  <tr>
    <th align="center" width="50%">1a. Export 2D Graph</th>
    <th align="center" width="50%">1b. Export 3D Graph</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/gifs/demo-nb-src-2d.gif" alt="Export 2D graph" /></td>
    <td align="center"><img src="docs/gifs/demo-nb-src-3d.gif" alt="Export 3D graph" /></td>
  </tr>
  <tr>
    <th align="center" width="50%">2. Main Notebook (Import Cells → Export)</th>
    <th align="center" width="50%">3. Blank Notebook (Import Whole)</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/gifs/demo-nb-main.gif" alt="Import into Notebook cells and export whole notebook" /></td>
    <td align="center"><img src="docs/gifs/demo-nb-dest.gif" alt="Import whole notebook into blank tab" /></td>
  </tr>
</table>

### Selective Notebook: Single-Click Select

Click any graph cell to export standalone JSON — import with nothing selected to insert a new cell, or select a cell to replace it in place.

<table>
  <tr>
    <th align="center" width="50%">Single-Click &amp; Export</th>
    <th align="center" width="50%">Insert Unselected / Replace Selected</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/gifs/demo-nb-click-export.gif" alt="Single-click graph cell export" /></td>
    <td align="center"><img src="docs/gifs/demo-nb-click-import.gif" alt="Insert unselected graph cell and replace selected cell" /></td>
  </tr>
</table>

### Selective Notebook: Drag-Highlight (One-by-One)

Drag-highlight individual columns one by one; each import stacks cleanly underneath.

<table>
  <tr>
    <th align="center" width="50%">Drag-Highlight Left, then Right Column</th>
    <th align="center" width="50%">Import Stacked Underneath</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/gifs/demo-nb-sel-1by1-export.gif" alt="Export left then right column" /></td>
    <td align="center"><img src="docs/gifs/demo-nb-sel-1by1-import.gif" alt="Import columns stacked underneath" /></td>
  </tr>
</table>

### Selective Notebook: Drag-Highlight (Both Columns)

Drag-highlight both columns together to preserve the side-by-side layout on import.

<table>
  <tr>
    <th align="center" width="50%">Drag-Highlight Both &amp; Export</th>
    <th align="center" width="50%">Import Side-by-Side</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/gifs/demo-nb-sel-both-export.gif" alt="Export both columns" /></td>
    <td align="center"><img src="docs/gifs/demo-nb-sel-both-import.gif" alt="Import both columns side-by-side" /></td>
  </tr>
</table>

---

## Development

### Stack

- Manifest V3
- Ace editor (bundled) for JSON editing with syntax highlighting and validation
- Content scripts for Desmos page integration
- `webextension-polyfill` for cross-browser compatibility

### File Structure

```
desmos-text-input-output-tool/
├── icons/                  # Extension icons (16, 32, 48, 64, 128px)
├── manifest.json           # Extension manifest (V3)
├── popup.html              # Popup UI
├── popup.css               # Popup styles
├── popup.js                # Popup logic
├── content.bundle.js       # Content script for Desmos pages
├── injected.js             # Script injected into the Desmos context
├── ace.bundle.js           # Bundled Ace editor
└── webextension-polyfill.js
```

---

## Contributing

Pull requests are welcome. For larger changes, open an issue first to discuss what you'd like to change.

---

## License

MIT - see [LICENSE](LICENSE) for details.

---

<div align="center">
<sub>MIT © <a href="https://github.com/jedbillyb">jedbillyb</a> · Made with ❤️</sub>
</div>
