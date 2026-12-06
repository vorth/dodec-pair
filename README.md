# dodec-pair

A small demonstration of 3D graphics with plain SVG and JavaScript: a stereo pair
of a dodecahedron, drawn as vertices and edges from a single 3D model using a
hand-written perspective projection (no Three.js or other 3D library).

## Features

- Side-by-side stereo pair (parallel viewing by default, with a cross-eyed option)
- Edges and vertices depth-sorted together (painter's algorithm)
- Hidden-surface removal: per-eye back-face culling hides edges and vertices
  that touch no front-facing face
- Drag to rotate: a "true trackball" (rolling ball) mode, or a virtual
  trackball (arcball) mode
- Logarithmic camera-distance slider that adjusts the field of view to keep
  the dodecahedron's apparent size fixed

## Running

`main.js` is an ES module, so browsers won't load it from `file://`.
Serve the directory locally, for example:

```sh
python3 -m http.server
```

then open <http://localhost:8000>.

## Files

- `index.html` — page markup and controls
- `styles.css` — layout and styling
- `main.js` — model, projection, rendering, and trackball interaction
