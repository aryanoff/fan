# AER — The Art of Air

A responsive, interactive 3D ceiling-fan concept built with plain HTML, CSS, JavaScript, and Three.js.

## Features

- Real-time 3D ceiling fan with sculpted three-blade geometry, metallic finishes, a downrod, motor housing, and integrated diffuser.
- Interactive orbit and zoom: drag to rotate the camera; scroll or pinch to zoom.
- Functional power, five speed levels, summer/winter direction, ambient light, light temperature, and four finish controls.
- Animated airflow particles and subtle airflow rings.
- Responsive product-experience layout for desktop, tablet, and mobile.
- Respects the operating system's reduced-motion preference.

## Run locally

This project uses JavaScript ES modules, so run it through a local web server rather than opening `index.html` directly.

### Option 1 — VS Code Live Server

1. Extract the project folder.
2. Open the folder in VS Code.
3. Install the **Live Server** extension if needed.
4. Right-click `index.html` and choose **Open with Live Server**.

### Option 2 — Python

Open a terminal in this folder and run:

```bash
python -m http.server 5500
```

Then visit `http://localhost:5500`.

## Files

- `index.html` — page structure, controls, and Three.js import map.
- `styles.css` — responsive layout, premium dark visual theme, motion, and control styling.
- `app.js` — Three.js scene, fan geometry, animation loop, and UI interactions.

## Notes

- Three.js is loaded from jsDelivr, and the display fonts are loaded from Google Fonts. An internet connection is needed on first load.
- This is a procedural 3D concept model, not a manufacturer-accurate CAD model or a photogrammetry scan. For true product-specific realism, replace the procedural geometry in `buildFan()` with a licensed `.glb` model while keeping the controls and scene logic.
- The visual style uses physically based materials and real-time lighting. Final quality depends on the user's GPU and browser.
