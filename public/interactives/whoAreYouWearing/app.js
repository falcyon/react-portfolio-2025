// Data is loaded from data.js as window.ELEMENTS, window.ROUTE, window.USER_PHOTO, window.USER_CUTOUT

const TOTAL_STAGES = 4;
let currentStage = 1;
let currentModalOid = null;
const foundSet = new Set();

const STAGE_TEXT = {
  1: { title: 'Who Are You Wearing?', subtitle: 'Your outfit. Five thousand years of Asian art.', next: 'Begin →' },
  2: { title: 'What you are wearing', subtitle: 'We found these elements on you.', next: 'Trace the lineage →' },
  3: { title: 'Your Threads', subtitle: 'Each element of your outfit, and its ancestors in the collection.', next: 'Walk the route →' },
  4: { title: 'Your Route', subtitle: 'A walking path through the galleries. Click each piece when you find it.', next: '' },
};

// ---- Boot ----
document.getElementById('user-photo-raw').src = window.USER_PHOTO;
document.getElementById('user-photo-cutout').src = window.USER_CUTOUT;

function onPhotoReady() {
  buildParts();
  buildGrid();
  buildRouteGrid();
  drawAnnotations();
  drawOutlines();
}

// ---- Stage transitions ----
function setStage(n) {
  const body = document.body;
  body.classList.remove('stage-1','stage-2','stage-3','stage-4');
  body.classList.add('stage-' + n);
  currentStage = n;
  const st = STAGE_TEXT[n];
  // Header/title/subtitle/stage-indicator elements were removed from the HTML;
  // guard these writes so old code paths don't crash if the elements are absent.
  const titleEl = document.getElementById('title');
  if (titleEl) titleEl.textContent = st.title;
  const subtitleEl = document.getElementById('subtitle');
  if (subtitleEl) subtitleEl.textContent = st.subtitle;
  const indicatorEl = document.getElementById('stage-indicator');
  if (indicatorEl) indicatorEl.textContent = String(n).padStart(2,'0') + ' · 04';
  document.getElementById('prev-btn').style.display = n > 1 ? 'block' : 'none';
  const next = document.getElementById('next-btn');
  next.style.display = n < TOTAL_STAGES ? 'block' : 'none';
  next.textContent = st.next;
  // Re-kick the pill float loop whenever stage 2 becomes active (it self-exits
  // when the body leaves stage-2, so prev-from-3 needs to restart it).
  if (n === 2 && typeof startFloatLoop === 'function') startFloatLoop();
}

function nextStage() {
  if (currentStage === 2) transitionToGrid();
  else if (currentStage === 3) transitionToRoute();
  else if (currentStage < TOTAL_STAGES) setStage(currentStage + 1);
}
function prevStage() {
  if (currentStage <= 1) return;
  if (currentStage === 3) {
    stage3Index = 0;
    document.body.classList.remove('exploded');
    explodeParts(false);
    document.querySelectorAll('.part').forEach(p => p.classList.remove('active'));
    animatePhotoBoxTo(2);
  } else if (currentStage === 4) {
    resetRouteArrows();
    animatePhotoBoxTo(3, annotateAllArtCanvases);
  } else {
    setStage(currentStage - 1);
  }
}

// Arrow keys drive the stage-3 carousel.
window.addEventListener('keydown', e => {
  if (currentStage !== 3) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); stage3Next(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); stage3Prev(); }
});

// FLIP the photo-box across a stage change: capture rect, apply state change
// (which may re-layout the box), invert the transform IN THE SAME TASK so the
// browser never paints the post-layout position, then release it so it animates
// from its old position/size to the new one.
function animatePhotoBoxTo(newStage, afterFn) {
  const photoBox = document.getElementById('photo-box');
  const before = photoBox.getBoundingClientRect();
  setStage(newStage);
  // Force synchronous layout for the stage-3/4 state, read the new rect,
  // then invert — all in this same task, so the first paint under the new
  // class already shows the photo-box at its OLD position/size.
  const after = photoBox.getBoundingClientRect();
  const dx = before.left - after.left;
  const dy = before.top - after.top;
  const sx = (after.width  ? before.width  / after.width  : 1);
  const sy = (after.height ? before.height / after.height : 1);
  photoBox.style.transition = 'none';
  photoBox.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';
  void photoBox.offsetWidth;
  requestAnimationFrame(() => {
    photoBox.style.transition = 'transform 1s cubic-bezier(.55,.05,.2,1)';
    photoBox.style.transform = '';
    if (afterFn) afterFn();
  });
}

// ---- The photo in parts ----
// One picture for each element of the outfit, laid exactly over the photo. They are invisible until stage 3.
function buildParts() {
  const box = document.getElementById('photo-box');
  let layer = document.getElementById('parts-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'parts-layer'; layer.className = 'parts-layer';
    box.insertBefore(layer, document.getElementById('annotation-svg'));
  }
  layer.innerHTML = '';
  ELEMENTS.forEach((el, i) => {
    if (!el.cutout_path) return;
    const bb = el.bbox_pct;
    // The arms are one cutout holding both arms. It is laid down twice, each copy showing one side of it,
    // so that in the exploded view the two arms can part to the left and to the right.
    const sides = PART_SPLIT[el.key] ? ['left', 'right'] : [''];
    sides.forEach((side) => {
      const img = document.createElement('img');
      img.className = 'part'; img.id = 'part-' + i + (side ? '-' + side : ''); img.src = el.cutout_path; img.alt = '';
      img.style.left = bb[0] + '%'; img.style.top = bb[1] + '%';
      img.style.width = (bb[2] - bb[0]) + '%'; img.style.height = (bb[3] - bb[1]) + '%';
      if (side) img.style.clipPath = side === 'left' ? 'inset(0 50% 0 0)' : 'inset(0 0 0 50%)';
      layer.appendChild(img);
    });
  });
}

// How far each part travels in the exploded view, as a share of the photo's width and height.
// An element the table does not name moves straight out from the middle of the photo.
const PART_PUSH = { 'head': [5, -7], 'upper-clothes': [-16, -2], 'arms': [24, 0], 'pants': [-6, 4], 'shoes': [8, 6] };
// An element whose cutout holds a left and a right half that part from each other: how far each half travels.
const PART_SPLIT = { 'arms': { left: [-26, 0], right: [9, 0] } };
function explodeParts(on) {
  const box = document.getElementById('photo-box');
  const move = (img, p) => {
    if (!img) return;
    img.style.transform = on
      ? 'translate(' + (p[0] / 100 * box.offsetWidth).toFixed(1) + 'px,' + (p[1] / 100 * box.offsetHeight).toFixed(1) + 'px)'
      : '';
  };
  ELEMENTS.forEach((el, i) => {
    const split = PART_SPLIT[el.key];
    if (split) {
      move(document.getElementById('part-' + i + '-left'), split.left);
      move(document.getElementById('part-' + i + '-right'), split.right);
      return;
    }
    move(document.getElementById('part-' + i), PART_PUSH[el.key] || [((el.x_pct || 50) - 50) * 0.4, ((el.y_pct || 50) - 50) * 0.4]);
  });
}

// ---- 2 -> 3: the photo comes apart into its elements, holds for half a second, and closes up again as it slides
// left. Once it has closed, every element but the one in question goes slightly translucent. ----
function transitionToGrid() {
  const body = document.body;
  body.classList.add('exploded');
  requestAnimationFrame(() => explodeParts(true));
  setTimeout(() => {
    stage3Index = 0;
    explodeParts(false);
    animatePhotoBoxTo(3, () => {
      stage3Render();
      setTimeout(() => {
        body.classList.remove('exploded');
        // the photo was still sliding when the work first laid out, so place its labels again now
        annotateAllArtCanvases();
      }, 1000);
    });
  }, 950);
}

function annotateAllArtCanvases() {
  document.querySelectorAll('.art-card .art-canvas img, .carousel-canvas img').forEach(img => {
    if (img.complete && img.naturalWidth) annotateArtCanvas(img);
  });
}
// ---- 3 -> 4: photo grows back to full size on the left, route grid fades in on the right ----
// Bumped on every entry/exit of stage 4 so in-flight sequence awaits can bail.
let routeSeqId = 0;

function transitionToRoute() {
  const mySeq = ++routeSeqId;
  animatePhotoBoxTo(4, () => runRouteReveal(mySeq));
}

function resetRouteArrows() {
  ++routeSeqId; // cancel any in-flight sequence
  document.getElementById('route-svg').innerHTML = '';
  document.querySelectorAll('.route-cell').forEach(c => {
    c.style.opacity = '';
    c.style.transform = '';
  });
}

const _raf = () => new Promise(r => requestAnimationFrame(r));
const _wait = ms => new Promise(r => setTimeout(r, ms));

async function runRouteReveal(mySeq) {
  const cells = Array.from(document.querySelectorAll('.route-cell'));
  cells.forEach(c => { c.style.opacity = '0'; c.style.transform = 'translateY(6px)'; });
  document.getElementById('route-svg').innerHTML = '';

  // Wait two frames so the display:none → display:flex layout for .route-column has settled.
  await _raf(); await _raf();
  if (mySeq !== routeSeqId) return;

  // Wait for all route images so their intrinsic aspect ratios don't reflow the grid mid-sequence.
  const imgs = cells.map(c => c.querySelector('img')).filter(Boolean);
  await Promise.all(imgs.map(img =>
    (img.complete && img.naturalWidth) ? null : new Promise(res => {
      const done = () => res();
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    })
  ));
  if (mySeq !== routeSeqId) return;
  await _raf();
  if (mySeq !== routeSeqId) return;

  // Build arrow paths hidden (dashoffset=1000); we reveal them one-by-one below.
  const paths = buildRouteArrowPaths();

  const IMG_DUR = 220, ARR_DUR = 320;
  for (let i = 0; i < cells.length; i++) {
    if (mySeq !== routeSeqId) return;
    cells[i].style.opacity = '1';
    cells[i].style.transform = 'translateY(0)';
    cells[i].animate(
      [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: IMG_DUR, easing: 'ease-out' }
    );
    await _wait(IMG_DUR);
    if (mySeq !== routeSeqId) return;
    if (i < paths.length) {
      paths[i].style.strokeDashoffset = '0';
      paths[i].animate(
        [{ strokeDashoffset: 1000 }, { strokeDashoffset: 0 }],
        { duration: ARR_DUR, easing: 'ease-out' }
      );
      await _wait(ARR_DUR);
      if (mySeq !== routeSeqId) return;
      // Reveal the arrowhead now that the stroke has reached the endpoint.
      paths[i].style.markerEnd = 'url(#arrowhead)';
    }
  }
}

// ---- Stage 2 annotations: straight lead lines + dark monospace pills ----
// Pills float subtly; leader lines have their label-side endpoint track the
// pill each frame so the line stays attached. Image-side endpoint is fixed.
let floatTrackers = [];
let floatRAF = null;
const FLOAT_T0 = performance.now();

function stopFloatLoop() {
  if (floatRAF !== null) { cancelAnimationFrame(floatRAF); floatRAF = null; }
}
function startFloatLoop() {
  if (floatRAF !== null) return;
  const tick = () => {
    if (!document.body.classList.contains('stage-2') || floatTrackers.length === 0) {
      floatRAF = null;
      return;
    }
    const t = (performance.now() - FLOAT_T0) / 1000;
    for (const tr of floatTrackers) {
      const dx = Math.sin(t * 0.55 + tr.phase) * 2.5;
      const dy = Math.cos(t * 0.45 + tr.phase * 1.3) * 4.0;
      tr.pill.style.transform = 'translate(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px)';
      const ax = tr.baseX + dx, ay = tr.baseY + dy;
      tr.line.setAttribute('x2', ax);
      tr.line.setAttribute('y2', ay);
      tr.lineHalo.setAttribute('x2', ax);
      tr.lineHalo.setAttribute('y2', ay);
      tr.anchor.setAttribute('cx', ax);
      tr.anchor.setAttribute('cy', ay);
    }
    floatRAF = requestAnimationFrame(tick);
  };
  floatRAF = requestAnimationFrame(tick);
}

function drawAnnotations() {
  const photo = document.getElementById('user-photo-cutout');
  const svg = document.getElementById('annotation-svg');
  const layer = document.getElementById('label-layer');
  const dispW = photo.offsetWidth, dispH = photo.offsetHeight;
  svg.innerHTML = '';
  svg.setAttribute('viewBox', '0 0 ' + dispW + ' ' + dispH);
  layer.innerHTML = '';
  stopFloatLoop();
  floatTrackers = [];

  // All pills stack on the right, ordered top-to-bottom by element centroid Y
  // so each leader line tracks downward naturally instead of crossing.
  const order = ELEMENTS
    .map((el, i) => ({ el, i, cy: (el.y_pct / 100) * dispH }))
    .sort((a, b) => a.cy - b.cy);
  const n = order.length || 1;
  order.forEach(({ el }, slot) => {
    // Anchor the body-side endpoint 75% of the way across the element's bbox
    // (biased toward the right edge) rather than dead-center — looks less
    // awkward now that all leader lines exit to the right.
    const leftX = (el.bbox_pct[0] / 100) * dispW;
    const rightX = (el.bbox_pct[2] / 100) * dispW;
    // The data can say exactly where on the photo the element is (anchor_pct). Without it the point is a guess
    // from the element's box, which can land beside the thing it names.
    const cx = el.anchor_pct ? (el.anchor_pct[0] / 100) * dispW : leftX + (rightX - leftX) * 0.75;
    const cy = el.anchor_pct ? (el.anchor_pct[1] / 100) * dispH : (el.y_pct / 100) * dispH;

    const labelY = (slot + 0.5) * (dispH / n);
    const anchorX = dispW + 40;
    const anchorY = labelY;

    // Ring at element center (fixed — this is the image-side endpoint)
    // A pale ring under the dark one, so the mark shows on dark clothes as well as light.
    const halo = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    halo.setAttribute('cx', cx); halo.setAttribute('cy', cy);
    halo.setAttribute('r', 9); halo.setAttribute('class', 'anno-halo');
    svg.appendChild(halo);
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    ring.setAttribute('cx', cx); ring.setAttribute('cy', cy);
    ring.setAttribute('r', 9); ring.setAttribute('class', 'anno-ring');
    svg.appendChild(ring);
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('cx', cx); dot.setAttribute('cy', cy);
    dot.setAttribute('r', 1.8); dot.setAttribute('class', 'anno-dot');
    svg.appendChild(dot);

    // x1/y1 (on-image endpoint): sit on the ring edge pointing at the pill.
    // These stay fixed — only x2/y2 move as the pill floats.
    const angle = Math.atan2(anchorY - cy, anchorX - cx);
    const x1 = cx + Math.cos(angle) * 9;
    const y1 = cy + Math.sin(angle) * 9;
    const mk = cls => {
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      l.setAttribute('x1', x1); l.setAttribute('y1', y1);
      l.setAttribute('x2', anchorX); l.setAttribute('y2', anchorY);
      l.setAttribute('class', cls);
      svg.appendChild(l);
      return l;
    };
    const lineHalo = mk('anno-line-halo');
    const line = mk('anno-line');

    const anchor = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    anchor.setAttribute('cx', anchorX); anchor.setAttribute('cy', anchorY);
    anchor.setAttribute('r', 2.5); anchor.setAttribute('class', 'anno-dot');
    svg.appendChild(anchor);

    const box = document.createElement('div');
    box.className = 'label-pill';
    box.style.top = (labelY - 17) + 'px';
    box.style.left = (dispW + 46) + 'px';
    box.innerHTML = '<strong>' + el.name + '</strong>' + el.keywords.slice(0, 5).join(' · ');
    layer.appendChild(box);

    floatTrackers.push({
      pill: box, line, lineHalo, anchor,
      baseX: anchorX, baseY: anchorY,
      phase: slot * 0.9,
    });
  });

  startFloatLoop();
}

// ---- Silhouette outlines on photo (stage 4) ----
function drawOutlines() {
  const photo = document.getElementById('user-photo-cutout');
  const svg = document.getElementById('outline-svg');
  const dispW = photo.offsetWidth, dispH = photo.offsetHeight;
  svg.innerHTML = '';
  svg.setAttribute('viewBox', '0 0 ' + dispW + ' ' + dispH);
  ELEMENTS.forEach((el, i) => {
    let shape;
    if (el.outline_pct && el.outline_pct.length > 2) {
      shape = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      const pts = el.outline_pct
        .map(p => (p[0]/100 * dispW).toFixed(2) + ',' + (p[1]/100 * dispH).toFixed(2))
        .join(' ');
      shape.setAttribute('points', pts);
    } else {
      const bb = el.bbox_pct;
      shape = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      shape.setAttribute('x', bb[0]/100 * dispW);
      shape.setAttribute('y', bb[1]/100 * dispH);
      shape.setAttribute('width', (bb[2]-bb[0])/100 * dispW);
      shape.setAttribute('height', (bb[3]-bb[1])/100 * dispH);
      shape.setAttribute('rx', '3');
    }
    // Tag with element index so stage3Render can toggle .active on the
    // currently-selected body part to light it up in green.
    shape.dataset.elIdx = i;
    svg.appendChild(shape);
  });
}

// ---- Stage 3: one work for each element of the outfit ----
// The photo stays where it is, at full size, with the element in question solid and the rest translucent. The lineage column
// shows that element's work. Prev/next or the arrow keys step from one element to the next, top to bottom.
// An element can carry several matches in the data. Only the first is shown.
let stage3Index = 0;
let stage3Order = [];

function shownMatch(el) { return (el && el.matches && el.matches[0]) || null; }

function initStage3Order() {
  stage3Order = ELEMENTS
    .map((_, i) => i)
    .filter(i => shownMatch(ELEMENTS[i]))
    .sort((a, b) => ((ELEMENTS[a].y_pct || 0) - (ELEMENTS[b].y_pct || 0)));
}

function totalStage3Artworks() { return stage3Order.length; }
function stage3Coords(idx) {
  return { ei: stage3Order[Math.max(0, Math.min(idx, stage3Order.length - 1))] || 0, mi: 0 };
}

function buildGrid() {
  const lineageCol = document.getElementById('lineage-column');
  lineageCol.innerHTML = '';
  initStage3Order();

  const card = document.createElement('div');
  card.className = 'carousel-card';
  card.innerHTML =
    '<div class="carousel-canvas">' +
      '<img class="carousel-img" id="carousel-img" alt="">' +
      '<svg class="art-anno-svg carousel-anno-svg"></svg>' +
      '<div class="art-labels carousel-labels"></div>' +
    '</div>' +
    '<div class="carousel-info">' +
      '<div class="carousel-element" id="carousel-element"></div>' +
      '<div class="carousel-title" id="carousel-title"></div>' +
      '<div class="carousel-rationale" id="carousel-rationale"></div>' +
      '<div class="carousel-counter" id="carousel-counter"></div>' +
    '</div>' +
    '<div class="carousel-nav">' +
      '<button class="carousel-btn carousel-prev" onclick="stage3Prev()" aria-label="Previous">‹</button>' +
      '<button class="carousel-btn carousel-next" onclick="stage3Next()" aria-label="Next">›</button>' +
    '</div>';
  lineageCol.appendChild(card);

  const carouselImg = document.getElementById('carousel-img');
  carouselImg.addEventListener('click', () => {
    const m = shownMatch(ELEMENTS[stage3Coords(stage3Index).ei]);
    if (m) openModal(m);
  });
  carouselImg.addEventListener('load', () => {
    if (carouselImg.naturalWidth) annotateArtCanvas(carouselImg);
  });
}

function stage3Next() {
  const total = totalStage3Artworks();
  if (stage3Index < total - 1) { stage3Index++; stage3Render(); }
}
function stage3Prev() {
  if (stage3Index > 0) { stage3Index--; stage3Render(); }
}

function stage3Render() {
  const total = totalStage3Artworks();
  if (total === 0) return;
  const { ei } = stage3Coords(stage3Index);
  const el = ELEMENTS[ei];
  const match = shownMatch(el);
  if (!match) return;

  // The element in question stays solid on the photo. The rest of the photo is translucent (see .part in the stylesheet).
  document.querySelectorAll('.part').forEach(p => p.classList.toggle('active', p.id === 'part-' + ei || p.id.startsWith('part-' + ei + '-')));

  const img = document.getElementById('carousel-img');
  img._tags = Array.isArray(match.tags) ? match.tags : [];
  if (img.getAttribute('src') !== match.img) img.src = match.img;

  document.getElementById('carousel-element').textContent = el.name || '';
  document.getElementById('carousel-title').textContent = match.title || 'Untitled';
  document.getElementById('carousel-rationale').textContent = match.rationale || '';
  document.getElementById('carousel-counter').textContent =
    (stage3Index + 1) + ' / ' + total + ' · Gallery ' + (match.gallery_number || '');

  const prev = document.querySelector('.carousel-prev');
  const next = document.querySelector('.carousel-next');
  if (prev) prev.disabled = stage3Index === 0;
  if (next) next.disabled = stage3Index === total - 1;

  if (img.complete && img.naturalWidth) annotateArtCanvas(img);
}

// Called as each ancestor image finishes loading — draw the tag dots on the
// image, then stack labels vertically down the right edge of the art-canvas
// (ordered by dot-y) with short leader lines from each pill to its dot. Same
// right-side-stack treatment as stage 2's user-photo labels.
function annotateArtCanvas(imgEl) {
  // The image is either inside an .art-canvas (legacy) or a .carousel-canvas
  // (stage-3 carousel). Tags live on imgEl._tags for the carousel and on the
  // parent .art-card's _tags for the legacy grid.
  const canvas = imgEl.closest('.art-canvas, .carousel-canvas');
  if (!canvas) return;
  const card = canvas.closest('.art-card');
  const tags = (card && card._tags) || imgEl._tags || [];
  const svg = canvas.querySelector('.art-anno-svg');
  const labels = canvas.querySelector('.art-labels');
  svg.innerHTML = ''; labels.innerHTML = '';
  if (!tags.length) return;

  const canvasRect = canvas.getBoundingClientRect();
  const cw = canvasRect.width, ch = canvasRect.height;
  if (cw < 40 || ch < 40) return;

  // Where the picture really sits in the canvas. It is never drawn larger than its own pixels, so working this
  // out from the canvas size put the dots off the work whenever the picture was smaller than the canvas.
  const ir = imgEl.getBoundingClientRect();
  const renderedW = ir.width, renderedH = ir.height;
  const offsetX = ir.left - canvasRect.left, offsetY = ir.top - canvasRect.top;
  if (renderedW < 20 || renderedH < 20) return;
  svg.setAttribute('viewBox', '0 0 ' + cw + ' ' + ch);

  // Sort by dot-y so pills stack top→bottom in the same order as their dots,
  // preventing leader lines from crossing.
  const order = tags
    .filter(t => t && t.x_pct !== undefined)
    .map(t => ({
      t,
      px: offsetX + (t.x_pct / 100) * renderedW,
      py: offsetY + (t.y_pct / 100) * renderedH,
    }))
    .sort((a, b) => a.py - b.py);

  // A mark near the left edge of the work is named from the left, level with it, so its line does not run
  // right across the work to reach a label on the far side. The rest stack down the right as before.
  const LEFT_OF = 25, LEFT_GAP = 26;
  const leftOnes = order.filter(o => o.t.x_pct < LEFT_OF);
  const rightOnes = order.filter(o => o.t.x_pct >= LEFT_OF);
  leftOnes.forEach(({ t, px, py }) => {
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('cx', px); dot.setAttribute('cy', py);
    dot.setAttribute('r', 3);
    dot.setAttribute('class', 'art-dot');
    svg.appendChild(dot);
    const pill = document.createElement('div');
    pill.className = 'art-tag-label art-tag-left';
    pill.textContent = t.label;
    labels.appendChild(pill);
    const r = pill.getBoundingClientRect();
    const right = offsetX - LEFT_GAP;            // the pill ends a little short of the work's left edge
    pill.style.left = Math.round(right - r.width) + 'px';
    pill.style.top = Math.round(py - r.height / 2) + 'px';
    ['art-line-halo', 'art-line'].forEach(cls => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', right); line.setAttribute('y1', py);
      line.setAttribute('x2', px); line.setAttribute('y2', py);
      line.setAttribute('class', cls);
      svg.insertBefore(line, dot);
    });
  });

  const n = rightOnes.length || 1;
  const RIGHT_INSET = 4;

  rightOnes.forEach(({ t, px, py }, slot) => {
    // Dot on the image — fixed end of the leader line.
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('cx', px); dot.setAttribute('cy', py);
    dot.setAttribute('r', 3);
    dot.setAttribute('class', 'art-dot');
    svg.appendChild(dot);

    // Place pill anchored to canvas right edge, slotted by vertical position.
    const pill = document.createElement('div');
    pill.className = 'art-tag-label';
    pill.textContent = t.label;
    pill.style.right = RIGHT_INSET + 'px';
    pill.style.left = 'auto';
    pill.style.top = Math.round((slot + 0.5) * (ch / n) - 12) + 'px';
    labels.appendChild(pill);

    const r = pill.getBoundingClientRect();
    const pw = r.width, ph = r.height;

    let ly = (slot + 0.5) * (ch / n) - ph / 2;
    ly = Math.max(4, Math.min(ch - ph - 4, ly));
    pill.style.top = Math.round(ly) + 'px';

    // Leader from the pill's left edge to the dot.
    const pillLeft = cw - RIGHT_INSET - pw;
    const lineStartX = pillLeft;
    const lineStartY = ly + ph / 2;
    // A pale line under the dark one, so it still reads where it crosses a dark work.
    ['art-line-halo', 'art-line'].forEach(cls => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', lineStartX); line.setAttribute('y1', lineStartY);
      line.setAttribute('x2', px); line.setAttribute('y2', py);
      line.setAttribute('class', cls);
      svg.insertBefore(line, dot); // lines below the dot
    });
  });
}

// ---- Stage 4 route: a zigzag down the column. The first stop is top left, the next lower on the right, the next
// lower again on the left, and so on, each arrow pointing down and across to the stop after it. ----
// Only the works stage 3 shows are on the route, in the order the data gives (gallery order).
function routeStops() {
  const ids = new Set(ELEMENTS.map(shownMatch).filter(Boolean).map(m => m.object_id));
  return ROUTE.filter(s => ids.has(s.object_id));
}
function buildRouteGrid() {
  const routeGrid = document.getElementById('route-grid');
  routeGrid.innerHTML = '';
  const stops = routeStops();
  // one step down for each stop. A stop is two steps tall, so the two columns overlap like a zip.
  routeGrid.style.gridTemplateRows = 'repeat(' + (stops.length + 1) + ', 1fr)';
  stops.forEach((stop, idx) => {
    const cell = document.createElement('div');
    cell.className = 'route-cell';
    cell.id = 'route-' + stop.object_id;
    cell.style.gridColumn = (idx % 2) + 1;
    cell.style.gridRow = (idx + 1) + ' / span 2';
    cell.onclick = () => openModal(stop);
    cell.innerHTML =
      '<span class="route-num">' + String(idx + 1).padStart(2,'0') + '</span>' +
      '<img src="' + stop.img + '" alt="' + stop.title + '" loading="lazy">' +
      '<span class="route-gallery">Gallery ' + stop.gallery_number + '</span>';
    routeGrid.appendChild(cell);
  });
}

// Create arrow paths hidden (strokeDashoffset=1000). Returns the array of path
// elements in order so the caller can reveal them one-by-one.
function buildRouteArrowPaths() {
  const svg = document.getElementById('route-svg');
  const grid = document.getElementById('route-grid');
  const gridRect = grid.getBoundingClientRect();
  svg.innerHTML = '';
  svg.setAttribute('viewBox', '0 0 ' + gridRect.width + ' ' + gridRect.height);

  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
  defs.innerHTML = '<marker id="arrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#8a6d3b"/></marker>';
  svg.appendChild(defs);

  const cells = Array.from(grid.querySelectorAll('.route-cell'));
  const margin = 12;
  // The work as it is drawn (the picture is fitted inside its box, so the box is often wider than the work)
  const pts = cells.map(c => {
    const img = c.querySelector('img');
    const ir = (img || c).getBoundingClientRect();
    let w = ir.width, h = ir.height;
    if (img && img.naturalWidth && img.naturalHeight) {
      const k = Math.min(ir.width / img.naturalWidth, ir.height / img.naturalHeight);
      w = img.naturalWidth * k; h = img.naturalHeight * k;
    }
    return { cx: ir.left - gridRect.left + ir.width / 2, cy: ir.top - gridRect.top + ir.height / 2, hw: w / 2 + margin, hh: h / 2 + margin };
  });
  if (pts.length < 2) return [];
  // Where the straight line from one work's middle to the next leaves the first work's box
  const leave = (p, q) => {
    const dx = q.cx - p.cx, dy = q.cy - p.cy;
    const k = Math.min(dx ? p.hw / Math.abs(dx) : Infinity, dy ? p.hh / Math.abs(dy) : Infinity);
    return [p.cx + dx * k, p.cy + dy * k];
  };

  const paths = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i+1];
    const [sx, sy] = leave(a, b), [ex, ey] = leave(b, a);
    const d = 'M ' + sx + ' ' + sy + ' L ' + ex + ' ' + ey;
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    p.setAttribute('class', 'route-arrow');
    p.style.strokeDasharray = '1000';
    p.style.strokeDashoffset = '1000';
    // Hide the arrowhead marker until the stroke actually reaches the endpoint
    // — SVG markers render at the path's geometric endpoint regardless of
    // stroke-dashoffset, so without this the arrowhead would be visible
    // throughout the reveal.
    p.style.markerEnd = 'none';
    svg.appendChild(p);
    paths.push(p);
  }
  return paths;
}

// Redraw for the resize handler — rebuild geometry and show paths immediately,
// since the initial reveal sequence has already played.
function drawRouteArrows() {
  const paths = buildRouteArrowPaths();
  paths.forEach(p => {
    p.style.strokeDashoffset = '0';
    p.style.markerEnd = 'url(#arrowhead)';
  });
}

// ---- Modal ----
function openModal(artwork) {
  currentModalOid = artwork.object_id;
  document.getElementById('modal-img').src = artwork.img;
  document.getElementById('modal-title').textContent = artwork.title || 'Untitled';
  document.getElementById('modal-meta').textContent = [artwork.culture, artwork.object_date, artwork.medium].filter(Boolean).join(' · ');
  document.getElementById('modal-gallery').textContent = 'GALLERY ' + artwork.gallery_number;
  const ratEl = document.getElementById('modal-rationale');
  if (artwork.rationale) { ratEl.textContent = artwork.rationale; ratEl.style.display = 'block'; }
  else { ratEl.style.display = 'none'; }
  document.getElementById('modal-desc').textContent = artwork.visual_description || artwork.alt_text || '';
  const btn = document.getElementById('mark-found-btn');
  btn.textContent = foundSet.has(artwork.object_id) ? 'Found ✓' : 'Mark as found';
  btn.className = 'mark-found-btn' + (foundSet.has(artwork.object_id) ? ' done' : '');
  document.getElementById('modal').classList.add('open');
}
function closeModal() { document.getElementById('modal').classList.remove('open'); currentModalOid = null; }
document.getElementById('modal').addEventListener('click', e => {
  if (e.target === document.getElementById('modal')) closeModal();
});
function markCurrentFound() {
  if (!currentModalOid) return;
  foundSet.add(currentModalOid);
  const btn = document.getElementById('mark-found-btn');
  btn.textContent = 'Found ✓'; btn.className = 'mark-found-btn done';
  const cell = document.getElementById('route-' + currentModalOid);
  if (cell) cell.classList.add('found');
  if (foundSet.size === routeStops().length) {
    const sub = document.getElementById('subtitle');
    if (sub) sub.textContent = 'You found them all. Your history, complete.';
  }
}

window.addEventListener('resize', () => {
  drawAnnotations();
  drawOutlines();
  if (currentStage === 3) {
    annotateAllArtCanvases();
    // drawOutlines recreated the shapes — re-assert stage-3 active state.
    stage3Render();
  }
  if (currentStage === 4) drawRouteArrows();
});
