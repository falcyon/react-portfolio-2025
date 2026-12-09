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
    // Reset carousel state so a fresh 2→3 FLIP starts clean.
    stage3Index = 0;
    const splitCol = document.getElementById('split-column');
    if (splitCol) splitCol.classList.remove('carousel-mode');
    const stack = document.getElementById('split-stack');
    if (stack) stack.style.transform = '';
    document.querySelectorAll('.split-cell').forEach(c => c.classList.remove('active'));
    document.querySelectorAll('#outline-svg [data-el-idx]').forEach(s => s.classList.remove('active'));
    resetGridTransforms();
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

// ---- 2 -> 3: pulse silhouette outlines, then FLIP the photo-box AND each cutout in parallel ----
function transitionToGrid() {
  document.body.classList.add('pulsing');
  setTimeout(() => {
    document.body.classList.remove('pulsing');

    // Source rect for the cutout FLIP = the photo's on-screen rect on stage-2, captured
    // BEFORE the layout reflows for stage-3.
    const photo = document.getElementById('user-photo-cutout');
    const photoRect = photo.getBoundingClientRect();

    // Clear any inline opacity left over from a previous stage-3 pass so the
    // CSS default (opacity:0) hides cutouts until FLIP reveals them.
    ELEMENTS.forEach((_, i) => {
      const img = document.getElementById('cutout-' + i);
      if (img) img.style.opacity = '';
    });

    // Start the carousel fresh. Keep split-column out of carousel-mode for
    // now so all cutouts stay visible while they fly out of the photo; we
    // switch into carousel-mode once the FLIP finishes.
    stage3Index = 0;
    const splitCol = document.getElementById('split-column');
    splitCol.classList.remove('carousel-mode');
    document.querySelectorAll('.split-cell').forEach(c => c.classList.remove('active'));

    animatePhotoBoxTo(3, () => {
      flipCutoutsFromPhoto(photoRect);
      stage3Render();
      setTimeout(() => {
        splitCol.classList.add('carousel-mode');
        updateSplitStackScroll(stage3Coords(stage3Index).orderIdx);
      }, 1050);
    });
  }, 700);
}

function flipCutoutsFromPhoto(photoRect) {
  ELEMENTS.forEach((el, i) => {
    const img = document.getElementById('cutout-' + i);
    if (!img) return;
    img.style.transition = 'none';
    img.style.transform = '';
    const dstRect = img.getBoundingClientRect();

    const bb = el.bbox_pct;
    const srcL = photoRect.left + bb[0]/100 * photoRect.width;
    const srcT = photoRect.top  + bb[1]/100 * photoRect.height;
    const srcW = (bb[2]-bb[0])/100 * photoRect.width;
    const srcH = (bb[3]-bb[1])/100 * photoRect.height;

    const dx = srcL - dstRect.left;
    const dy = srcT - dstRect.top;
    const sx = srcW / dstRect.width;
    const sy = srcH / dstRect.height;

    img.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';
    // Reveal the cutout at the source (photo) position. CSS default is opacity:0 so
    // the cutouts are invisible until this moment — no one-frame flash at destination.
    img.style.opacity = '1';
    void img.offsetWidth;
    requestAnimationFrame(() => {
      // Match the photo-shrink CSS transition (1s cubic-bezier) so col 1 + col 2 end in sync.
      img.style.transition = 'transform 1s cubic-bezier(.55,.05,.2,1)';
      img.style.transform = '';
    });
  });
}

function annotateAllArtCanvases() {
  document.querySelectorAll('.art-card .art-canvas img, .carousel-canvas img').forEach(img => {
    if (img.complete && img.naturalWidth) annotateArtCanvas(img);
  });
}
function resetGridTransforms() {
  ELEMENTS.forEach((el, i) => {
    const img = document.getElementById('cutout-' + i);
    if (!img) return;
    img.style.transition = 'none';
    img.style.transform = '';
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
    const cx = leftX + (rightX - leftX) * 0.75;
    const cy = (el.y_pct / 100) * dispH;

    const labelY = (slot + 0.5) * (dispH / n);
    const anchorX = dispW + 40;
    const anchorY = labelY;

    // Ring at element center (fixed — this is the image-side endpoint)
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
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1); line.setAttribute('y1', y1);
    line.setAttribute('x2', anchorX); line.setAttribute('y2', anchorY);
    line.setAttribute('class', 'anno-line');
    svg.appendChild(line);

    const anchor = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    anchor.setAttribute('cx', anchorX); anchor.setAttribute('cy', anchorY);
    anchor.setAttribute('r', 2.5); anchor.setAttribute('class', 'anno-dot');
    svg.appendChild(anchor);

    const box = document.createElement('div');
    box.className = 'label-pill';
    box.style.top = (labelY - 12) + 'px';
    box.style.left = (dispW + 46) + 'px';
    box.innerHTML = '<strong>' + el.name + '</strong>' + el.keywords.slice(0, 5).join(' · ');
    layer.appendChild(box);

    floatTrackers.push({
      pill: box, line, anchor,
      baseX: anchorX, baseY: anchorY,
      phase: slot * 0.9,
    });
  });

  startFloatLoop();
}

// ---- Silhouette outlines on photo (pulse on 2→3, persistent on stage 4) ----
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

// ---- Stage 3: carousel through artworks, one at a time ----
// lineage-column shows one artwork at a time; split-column shows only the
// body part that artwork belongs to. Advance with the prev/next buttons or
// ←/→ keys. When you cross into a new element, the split-column cutout
// crossfades too.
let stage3Index = 0;

// Display order for split-column cells and the carousel iteration. Sorted
// top-to-bottom by each element's vertical centroid, so e.g. arms naturally
// fall between upper-clothes and pants.
let stage3Order = [];

function initStage3Order() {
  stage3Order = ELEMENTS
    .map((_, i) => i)
    .sort((a, b) => ((ELEMENTS[a].y_pct || 0) - (ELEMENTS[b].y_pct || 0)));
}

function totalStage3Artworks() {
  return ELEMENTS.reduce((sum, el) => sum + ((el.matches && el.matches.length) || 0), 0);
}
// Given a flat index, walk stage3Order to find { ei: ELEMENTS index,
// mi: match index, orderIdx: position in stage3Order (= split-cell row) }.
function stage3Coords(idx) {
  let count = 0;
  for (let k = 0; k < stage3Order.length; k++) {
    const ei = stage3Order[k];
    const m = (ELEMENTS[ei].matches && ELEMENTS[ei].matches.length) || 0;
    if (idx < count + m) return { ei, mi: idx - count, orderIdx: k };
    count += m;
  }
  return { ei: stage3Order[0] || 0, mi: 0, orderIdx: 0 };
}

function buildGrid() {
  const splitCol = document.getElementById('split-column');
  const lineageCol = document.getElementById('lineage-column');
  splitCol.innerHTML = '';
  lineageCol.innerHTML = '';

  // Split column: one cell per element, wrapped in a .split-stack that
  // translates vertically so the active element is centered in the column's
  // visible window (updateSplitStackScroll). Cells are appended in
  // top-to-bottom body-part order (stage3Order), so arms naturally fall
  // between upper-clothes and pants. cutout-<i> IDs still use the original
  // ELEMENTS index so the 2→3 FLIP keeps working.
  initStage3Order();
  const stack = document.createElement('div');
  stack.className = 'split-stack';
  stack.id = 'split-stack';
  stage3Order.forEach(i => {
    const el = ELEMENTS[i];
    const splitCell = document.createElement('div');
    splitCell.className = 'split-cell';
    splitCell.dataset.elIdx = i;
    const cutoutHtml = el.cutout_path
      ? '<div class="split-img-wrap"><img id="cutout-' + i + '" src="' + el.cutout_path + '" alt="' + el.name + '"></div>'
      : '';
    splitCell.innerHTML = cutoutHtml + '<div class="el-name">' + el.name + '</div>';
    stack.appendChild(splitCell);
  });
  splitCol.appendChild(stack);

  // Lineage column: a single carousel card with prev/next at the bottom.
  const card = document.createElement('div');
  card.className = 'carousel-card';
  card.innerHTML =
    '<div class="carousel-canvas">' +
      '<img class="carousel-img" id="carousel-img" alt="">' +
      '<svg class="art-anno-svg carousel-anno-svg"></svg>' +
      '<div class="art-labels carousel-labels"></div>' +
    '</div>' +
    '<div class="carousel-info">' +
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
    const { ei, mi } = stage3Coords(stage3Index);
    const m = ELEMENTS[ei] && ELEMENTS[ei].matches && ELEMENTS[ei].matches[mi];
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

// Translate the .split-stack so the active element's cell sits in the visible
// window. Only meaningful once carousel-mode is on — before that, cells share
// the column with `flex: 1 1 0` and a translate would scroll most of them
// right out of view. Takes the cell's position in the visual stack (orderIdx,
// from stage3Order), not the ELEMENTS index, since cells are appended in
// stage3Order.
function updateSplitStackScroll(orderIdx) {
  const col = document.getElementById('split-column');
  const stack = document.getElementById('split-stack');
  if (!col || !stack) return;
  if (!col.classList.contains('carousel-mode')) {
    stack.style.transform = '';
    return;
  }
  const h = col.getBoundingClientRect().height;
  stack.style.transform = 'translateY(' + (-orderIdx * h) + 'px)';
}

function stage3Render() {
  const total = totalStage3Artworks();
  if (total === 0) return;
  const { ei, mi, orderIdx } = stage3Coords(stage3Index);
  const el = ELEMENTS[ei];
  const match = el && el.matches && el.matches[mi];
  if (!match) return;

  document.querySelectorAll('.split-cell').forEach(cell => {
    cell.classList.toggle('active', parseInt(cell.dataset.elIdx, 10) === ei);
  });
  updateSplitStackScroll(orderIdx);

  // Light up the active element's outline on the photo in green for extra
  // oomph; drawOutlines tagged each shape with dataset.elIdx.
  document.querySelectorAll('#outline-svg [data-el-idx]').forEach(shape => {
    shape.classList.toggle('active', parseInt(shape.dataset.elIdx, 10) === ei);
  });

  const img = document.getElementById('carousel-img');
  if (img.src !== match.img) img.src = match.img;
  img._tags = Array.isArray(match.tags) ? match.tags : [];

  document.getElementById('carousel-title').textContent = match.title || 'Untitled';
  document.getElementById('carousel-rationale').textContent = match.rationale || '';
  document.getElementById('carousel-counter').textContent =
    (stage3Index + 1) + ' / ' + total + ' · ' + (el.name || '');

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

  const natural = { w: imgEl.naturalWidth || 1, h: imgEl.naturalHeight || 1 };
  const scale = Math.min(cw / natural.w, ch / natural.h);
  const renderedW = natural.w * scale, renderedH = natural.h * scale;
  const offsetX = (cw - renderedW) / 2, offsetY = (ch - renderedH) / 2;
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

  const n = order.length;
  const RIGHT_INSET = 4;

  order.forEach(({ t, px, py }, slot) => {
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
    pill.style.top = Math.round((slot + 0.5) * (ch / n) - 7) + 'px';
    labels.appendChild(pill);

    const r = pill.getBoundingClientRect();
    const pw = r.width, ph = r.height;

    let ly = (slot + 0.5) * (ch / n) - ph / 2;
    ly = Math.max(4, Math.min(ch - ph - 4, ly));
    pill.style.top = Math.round(ly) + 'px';

    // Leader from the pill's left edge to the dot.
    const pillLeft = cw - RIGHT_INSET - pw;
    const lineStartX = pillLeft - 2;
    const lineStartY = ly + ph / 2;
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', lineStartX); line.setAttribute('y1', lineStartY);
    line.setAttribute('x2', px); line.setAttribute('y2', py);
    svg.insertBefore(line, dot); // line below dot
  });
}

// ---- Stage 4 route zigzag: row 0 L→R, row 1 R→L, row 2 L→R, ... ----
function buildRouteGrid() {
  const routeGrid = document.getElementById('route-grid');
  routeGrid.innerHTML = '';
  const perRow = 3;
  ROUTE.forEach((stop, idx) => {
    // logical index 'idx' is route order; compute visual column with boustrophedon flip
    const ri = Math.floor(idx / perRow);
    const colInRow = idx % perRow;
    const visualCol = (ri % 2 === 0) ? colInRow : (perRow - 1 - colInRow);

    const cell = document.createElement('div');
    cell.className = 'route-cell';
    cell.id = 'route-' + stop.object_id;
    cell.style.gridColumn = (visualCol + 1);
    cell.style.gridRow = (ri + 1);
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
  const margin = 10;
  const pts = cells.map(c => {
    const r = c.getBoundingClientRect();
    const img = c.querySelector('img');
    const ir = img ? img.getBoundingClientRect() : r;
    return {
      cx: r.left - gridRect.left + r.width / 2,
      cy: r.top  - gridRect.top  + r.height / 2,
      imgLeft:   ir.left   - gridRect.left - margin,
      imgRight:  ir.right  - gridRect.left + margin,
      imgTop:    ir.top    - gridRect.top  - margin,
      imgBottom: ir.bottom - gridRect.top  + margin,
    };
  });
  if (pts.length < 2) return [];

  const paths = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i+1];
    const dx = b.cx - a.cx, dy = b.cy - a.cy;
    let d;
    if (Math.abs(dy) < 10) {
      const sx = dx > 0 ? a.imgRight : a.imgLeft;
      const ex = dx > 0 ? b.imgLeft  : b.imgRight;
      d = 'M ' + sx + ' ' + a.cy + ' L ' + ex + ' ' + b.cy;
    } else {
      const sy = dy > 0 ? a.imgBottom : a.imgTop;
      const ey = dy > 0 ? b.imgTop    : b.imgBottom;
      const midY = (sy + ey) / 2;
      d = 'M ' + a.cx + ' ' + sy + ' C ' + a.cx + ' ' + midY + ', ' + b.cx + ' ' + midY + ', ' + b.cx + ' ' + ey;
    }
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
  if (foundSet.size === ROUTE.length) {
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
