// ---------- Vector / matrix helpers (3x3 row-major arrays) ----------
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a); return a.map(c => c / l); };
const mulMV = (m, v) => m.map(row => dot(row, v));
const mulMM = (a, b) => a.map(row => [0, 1, 2].map(j => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));

function axisAngle(axis, angle) {
  const [x, y, z] = norm(axis), c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return [
    [t * x * x + c,     t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c,     t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}

// Gram-Schmidt to keep the rotation matrix from drifting.
function orthonormalize(m) {
  const r0 = norm(m[0]);
  const r1 = norm(m[1].map((c, i) => c - dot(m[1], r0) * r0[i]));
  return [r0, r1, cross(r0, r1)];
}

// ---------- Model: a single dodecahedron data model ----------
const PHI = (1 + Math.sqrt(5)) / 2;
const IP = 1 / PHI;

const vertices = [];
for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1])
  vertices.push([x, y, z]);
for (const a of [-1, 1]) for (const b of [-1, 1]) {
  vertices.push([0, a * IP, b * PHI]);
  vertices.push([a * IP, b * PHI, 0]);
  vertices.push([a * PHI, 0, b * IP]);
}

// Edges connect vertices at distance 2/PHI.
const EDGE_LEN = 2 / PHI;
const edges = [];
for (let i = 0; i < vertices.length; i++)
  for (let j = i + 1; j < vertices.length; j++) {
    const d = Math.hypot(...vertices[i].map((c, k) => c - vertices[j][k]));
    if (Math.abs(d - EDGE_LEN) < 1e-6) edges.push([i, j]);
  }

// Faces: the outward normals point at the 12 icosahedron vertices, the cyclic
// permutations of (0, ±PHI, ±1). Each face is the 5 vertices farthest along its
// normal, ordered counterclockwise as seen from outside.
const faces = [];
for (const a of [-1, 1]) for (const b of [-1, 1])
  for (const normal of [[0, a * PHI, b], [a * PHI, b, 0], [b, 0, a * PHI]]) {
    const ds = vertices.map(v => dot(v, normal));
    const max = Math.max(...ds);
    const vs = vertices.map((_, i) => i).filter(i => ds[i] > max - 1e-6);
    const center = [0, 1, 2].map(k => vs.reduce((s, i) => s + vertices[i][k], 0) / vs.length);
    const u = norm(vertices[vs[0]].map((c, k) => c - center[k]));
    const w = cross(norm(normal), u);
    const angle = i => { const r = vertices[i].map((c, k) => c - center[k]); return Math.atan2(dot(r, w), dot(r, u)); };
    vs.sort((i, j) => angle(i) - angle(j));
    faces.push({ vertices: vs, normal: norm(normal), center });
  }

// Adjacency: the faces touching each edge and each vertex.
const edgeFaces = edges.map(([i, j]) =>
  faces.map((f, k) => k).filter(k => faces[k].vertices.includes(i) && faces[k].vertices.includes(j)));
const vertexFaces = vertices.map((_, i) =>
  faces.map((f, k) => k).filter(k => faces[k].vertices.includes(i)));

// ---------- Camera ----------
// View rotation: maps world coords into camera coords (x right, y up, z toward viewer).
let view = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
view = mulMM(axisAngle([1, 0, 0], 0.35), mulMM(axisAngle([0, 1, 0], -0.5), view));

const SIZE = 250;
const EYE_SEP = 0.35;           // interocular distance in model units
const RADIUS = Math.sqrt(3);    // circumradius of this dodecahedron
const FILL = 0.8;               // fraction of the half-square spanned by the circumsphere

let dist, focal;                // camera distance from the model center; focal length in px

// Set the camera distance, adjusting the focal length (i.e. FOV) so the
// circumsphere's silhouette, of angular radius asin(R/D), keeps a fixed size.
function setDistance(d) {
  dist = d;
  focal = FILL * (SIZE / 2) * Math.sqrt(d * d - RADIUS * RADIUS) / RADIUS;
}

// Perspective projection for one eye, offset horizontally by eyeX.
// Parallel cameras with an off-axis shift so the model center has zero parallax.
function project(p, eyeX) {
  const [x, y, z] = mulMV(view, p);
  const cx = x - eyeX, cz = z - dist;   // camera looks down -z
  const w = focal / -cz;
  return {
    x: SIZE / 2 + w * cx + focal * eyeX / dist,
    y: SIZE / 2 - w * y,
    depth: cz,
    scale: w,
  };
}

// ---------- SVG scene ----------
const SVGNS = 'http://www.w3.org/2000/svg';

function buildScene(svg) {
  const lines = edges.map(() => svg.appendChild(document.createElementNS(SVGNS, 'line')));
  const dots = vertices.map(() => svg.appendChild(document.createElementNS(SVGNS, 'circle')));
  return { svg, lines, dots };
}

// Back-face culling for one eye: a face is front-facing when its outward normal
// has a positive component toward the eye, at (eyeX, 0, dist) in camera coords.
function frontFaces(eyeX) {
  const eye = [eyeX, 0, dist];
  return faces.map(f => {
    const c = mulMV(view, f.center);
    return dot(mulMV(view, f.normal), eye.map((e, k) => e - c[k])) > 0;
  });
}

function renderScene(scene, eyeX) {
  const pts = vertices.map(v => project(v, eyeX));
  const front = frontFaces(eyeX);
  const items = [];
  edges.forEach(([i, j], k) => {
    const a = pts[i], b = pts[j], el = scene.lines[k];
    const shown = edgeFaces[k].some(f => front[f]);
    el.style.display = shown ? '' : 'none';
    if (!shown) return;
    el.setAttribute('x1', a.x); el.setAttribute('y1', a.y);
    el.setAttribute('x2', b.x); el.setAttribute('y2', b.y);
    el.setAttribute('stroke-width', (a.scale + b.scale) * 0.02);
    // Camera-space depth is linear along the edge, so this is the depth of its center.
    items.push({ el, depth: (a.depth + b.depth) / 2 });
  });
  pts.forEach((p, i) => {
    const el = scene.dots[i];
    const shown = vertexFaces[i].some(f => front[f]);
    el.style.display = shown ? '' : 'none';
    if (!shown) return;
    el.setAttribute('cx', p.x);
    el.setAttribute('cy', p.y);
    el.setAttribute('r', p.scale * 0.07);
    items.push({ el, depth: p.depth });
  });
  // Painter's order for edges and vertices together: farthest first.
  items.sort((a, b) => a.depth - b.depth);
  items.forEach(({ el }) => scene.svg.appendChild(el));
}

const leftScene = buildScene(document.getElementById('left'));
const rightScene = buildScene(document.getElementById('right'));
const crossEyed = document.getElementById('crossEyed');

function render() {
  const s = crossEyed.checked ? -1 : 1;
  renderScene(leftScene, -s * EYE_SEP / 2);
  renderScene(rightScene, s * EYE_SEP / 2);
}

crossEyed.addEventListener('change', render);

const distance = document.getElementById('distance');
const distanceValue = document.getElementById('distanceValue');

// Logarithmic slider: position t in [0, 1] maps to MIN_DIST * (MAX_DIST / MIN_DIST)^t.
const MIN_DIST = 5, MAX_DIST = 100, INITIAL_DIST = 14;
const sliderToDist = t => MIN_DIST * Math.pow(MAX_DIST / MIN_DIST, t);
const distToSlider = d => Math.log(d / MIN_DIST) / Math.log(MAX_DIST / MIN_DIST);

function onDistance() {
  const d = sliderToDist(Number(distance.value));
  setDistance(d);
  distanceValue.textContent = d.toFixed(1);
  render();
}

distance.addEventListener('input', onDistance);
distance.value = distToSlider(INITIAL_DIST);
onDistance();

// ---------- Trackball ----------
// Map a pointer position to a point on a virtual sphere (Bell's hyperbolic sheet outside).
function toSphere(svg, evt) {
  const r = svg.getBoundingClientRect();
  const x = (2 * (evt.clientX - r.left) - r.width) / r.width;
  const y = (r.height - 2 * (evt.clientY - r.top)) / r.height;
  const d2 = x * x + y * y;
  const z = d2 <= 0.5 ? Math.sqrt(1 - d2) : 0.5 / Math.sqrt(d2);
  return norm([x, y, z]);
}

const rollingBall = document.getElementById('rollingBall');
let drag = null;

// Rotation expressed in camera space: orbit the camera around the model.
function rotateView(axis, angle) {
  if (angle > 1e-6 && Math.hypot(...axis) > 1e-9) {
    view = orthonormalize(mulMM(axisAngle(axis, angle), view));
    render();
  }
}

for (const svg of [leftScene.svg, rightScene.svg]) {
  svg.addEventListener('pointerdown', e => {
    svg.setPointerCapture(e.pointerId);
    svg.classList.add('dragging');
    drag = { svg, last: toSphere(svg, e), lastX: e.clientX, lastY: e.clientY };
  });
  svg.addEventListener('pointermove', e => {
    if (!drag || drag.svg !== svg) return;
    if (rollingBall.checked) {
      // Rolling ball: axis lies in the screen plane, perpendicular to the drag;
      // angle is proportional to drag distance (a full square width is a half turn).
      const dx = e.clientX - drag.lastX, dy = drag.lastY - e.clientY;
      rotateView([-dy, dx, 0], Math.PI * Math.hypot(dx, dy) / svg.getBoundingClientRect().width);
    } else {
      const cur = toSphere(svg, e);
      rotateView(cross(drag.last, cur), Math.acos(Math.min(1, dot(drag.last, cur))));
    }
    drag.last = toSphere(svg, e);
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
  });
  const end = () => { svg.classList.remove('dragging'); drag = null; };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
}

render();
