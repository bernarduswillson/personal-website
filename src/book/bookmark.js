import {
  CatmullRomCurve3, DoubleSide, MathUtils, Mesh, MeshPhysicalMaterial, PlaneGeometry, Vector3,
} from 'three';
import { makeBookmarkShadow } from './bookmark-shadow.js';
import { ribbonTexture } from './textures.js';

const WIDTH = 0.102;
const TAIL = 0.31;
const ROWS = 112;
const COLUMNS = 8;
const NODE_SPACING = 2;

export function makeBookmark(pageHeight, pageWidth, columnWidth, pageRise, deskHeight, boardOverhang, pageCurl) {
  const path = new CatmullRomCurve3([
    [WIDTH / 2 + 0.009, 0], [0.13, 0.12], [0.186, 0.30], [0.186, 0.42],
    [0.065, 0.53], [0.055, 0.61], [0.12, 0.72], [0.153, 0.80],
    [0.24, 0.89], [0.43, 0.99], [0.53, 1 + TAIL / pageHeight],
  ].map(([x, fraction]) => new Vector3(x, -pageHeight * fraction, 0)));
  const geometry = new PlaneGeometry(WIDTH, pageHeight + TAIL, COLUMNS, ROWS);
  const mesh = new Mesh(geometry, new MeshPhysicalMaterial({
    map: ribbonTexture(path.getLength() / WIDTH), side: DoubleSide,
    roughness: 0.68, sheen: 0.45, sheenColor: '#aaaaaa', sheenRoughness: 0.58,
  }));
  // The desk receives the shadow of the rendered cloth, including its fork and any page fold.
  mesh.castShadow = true;
  const rest = path.getSpacedPoints(ROWS);
  // Beyond the paper the cloth bends over the board and descends to the desk.
  function floor(x, y) {
    const distance = Math.abs(x);
    const edge = Math.floor(distance / columnWidth) * columnWidth;
    const paper = MathUtils.lerp(pageRise(edge), pageRise(edge + columnWidth), (distance - edge) / columnWidth);
    const overhang = Math.max(0, distance - pageWidth, y, -y - pageHeight);
    return MathUtils.lerp(paper, deskHeight, MathUtils.smoothstep(overhang, 0, 1.15));
  }
  const shadow = makeBookmarkShadow(ROWS, WIDTH, floor, pageWidth, pageHeight);
  mesh.add(shadow.mesh);
  for (const p of rest) p.z = floor(p.x, p.y);
  const centers = rest.map(p => p.clone());
  const rowLift = new Float64Array(centers.length);
  const nodes = rest.filter((_, row) => row % NODE_SPACING === 0).map(p => ({
    rest: p, point: p.clone(), velocity: new Vector3(),
    lift: 0, liftSpeed: 0, liftTarget: 0,
  }));
  const lengths = nodes.slice(1).map((n, i) => n.rest.distanceTo(nodes[i].rest));
  const bottomEdge = -pageHeight - boardOverhang;
  let exitIndex = 0;
  const reach = [0];
  for (const length of lengths) reach.push(reach.at(-1) + length);
  const buriedX = new Float64Array(nodes.length);
  const sewn = nodes[0].rest;
  // The buried length limits how far the exit can slide across the bottom of the closed case.
  let maxExitX = 0;
  let turn = 0;
  let tailOnLeft = false;
  let travelActive = false;
  let liftActive = false;
  let firstFree = 1;
  let closed = false;
  let held = -1;
  let atOriginalPose = true;
  let stillTime = 0;
  const target = new Vector3();
  const grip = new Vector3();
  const pointer = new Vector3();
  const tangent = new Vector3();
  const grabPoint = new Vector3();
  const grabPointer = new Vector3();

  function draw() {
    // A quadratic spline rounds the joins between particles. Reflected end samples
    // preserve the stitched edge and the fork at their actual positions.
    const last = nodes.length - 1;
    for (let row = 0; row <= ROWS; row++) {
      const t = row / NODE_SPACING;
      const i = Math.round(t);
      const u = t - i + 0.5;
      const a = (1 - u) ** 2 / 2, b = u ** 2 / 2;
      const middle = nodes[i];
      const prev = nodes[Math.max(0, i - 1)];
      const next = nodes[Math.min(last, i + 1)];
      const left = i === last ? a - b : a;
      const right = i === 0 ? b - a : b;
      const mid = 1 - left - right;
      const center = centers[row].copy(middle.point).multiplyScalar(mid)
        .addScaledVector(prev.point, left).addScaledVector(next.point, right);
      rowLift[row] = mid * middle.lift + left * prev.lift + right * next.lift;
      center.z += rowLift[row];
    }
    const vertices = geometry.attributes.position;
    const cos = Math.cos(Math.PI * turn), sin = Math.sin(Math.PI * turn);
    for (let row = 0; row <= ROWS; row++) {
      const p = centers[row];
      tangent.subVectors(centers[Math.min(ROWS, row + 1)], centers[Math.max(0, row - 1)]);
      tangent.z = 0;
      tangent.normalize();
      // The seam is cut flush with the paper. Rotate the weave progressively out of that cut.
      const blend = MathUtils.smoothstep(row, 0, 3 * NODE_SPACING);
      const angle = Math.atan2(tangent.x, -tangent.y) * blend;
      const acrossX = Math.cos(angle), acrossY = Math.sin(angle);
      for (let col = 0; col <= COLUMNS; col++) {
        const across = col / COLUMNS - 0.5;
        const spread = across * WIDTH;
        const x = p.x + acrossX * spread;
        const notch = 0.063 * (1 - 2 * Math.abs(across)) * MathUtils.smoothstep(row / ROWS, 0.972, 1);
        const y = p.y + acrossY * spread - tangent.y * notch;
        const crown = (0.0008 + 0.0015 * (1 - 4 * across ** 2)) * Math.min(1, Math.abs(x) / columnWidth);
        const restingZ = Math.max(p.z - rowLift[row], floor(x, y)) + crown;
        const px = x - tangent.x * notch;
        const index = row * (COLUMNS + 1) + col;
        // Fold the part resting on the left leaf in render space only. The solver
        // keeps the spread coordinates through a turn, including a reversed scroll.
        if (turn < 1 && (y < bottomEdge ? tailOnLeft : px < 0)) {
          const distance = -px;
          const fraction = MathUtils.clamp(distance / pageWidth, 0, 1);
          const curl = sin * pageCurl(fraction, y / pageHeight + 0.5);
          const surface = floor(px, y);
          const depth = cos * surface + curl - (restingZ - surface);
          // The reader lifts toward the camera even when the folded cloth faces down.
          vertices.setXYZ(index, cos * distance - sin * depth, y, sin * distance + cos * depth + rowLift[row]);
        } else {
          vertices.setXYZ(index, px, y, restingZ + rowLift[row]);
        }
      }
    }
    if (turn === 1 && (held >= 0 || liftActive || travelActive)) shadow.draw(centers);
    else shadow.mesh.visible = false;
    vertices.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }

  function turnWithPage(next) {
    if (turn === next) return;
    if (turn === 1) {
      const lastOnPage = nodes.findLast(n => n.point.y >= bottomEdge);
      tailOnLeft = lastOnPage.point.x < 0;
    }
    turn = next;
    if (!atOriginalPose) draw();
  }

  function pick(x, y, radius, open) {
    if (!open && y > bottomEdge) return -1;
    let closest = -1;
    let best = radius ** 2;
    const vertices = geometry.attributes.position;
    for (let row = NODE_SPACING; row <= ROWS; row++) {
      const index = row * (COLUMNS + 1) + COLUMNS / 2;
      const py = vertices.getY(index);
      // A sideways tail can expose its woven edge while its centre sits just under the board.
      if (!open && py - WIDTH / 2 > bottomEdge) continue;
      const dist = (vertices.getX(index) - x) ** 2 + (py - y) ** 2;
      if (dist < best) {
        best = dist;
        closest = Math.round(row / NODE_SPACING);
      }
    }
    return closest;
  }

  function grab(index, x, y, open, reducedMotion = false) {
    closed = !open;
    if (closed) {
      // Take the current route into the case, even if the reader arranged it while open.
      exitIndex = index - 1;
      while (exitIndex > 0 && nodes[exitIndex].point.y < bottomEdge) exitIndex--;
      for (let i = 0; i <= exitIndex; i++) buriedX[i] = nodes[i].point.x;
      const dy = nodes[exitIndex].point.y - sewn.y;
      maxExitX = Math.min(pageWidth - WIDTH / 2, Math.abs(sewn.x) +
        Math.sqrt(Math.max(0, reach[exitIndex] ** 2 - dy ** 2)));
    }
    firstFree = closed ? exitIndex + 1 : 1;
    const freeLength = reach[index] - reach[firstFree - 1];
    const radius = Math.min(0.48, freeLength);
    const height = Math.min(reducedMotion ? 0.045 : 0.19, freeLength * 0.42);
    held = index;
    atOriginalPose = false;
    grabPoint.copy(nodes[index].point);
    grip.copy(grabPoint);
    pointer.copy(grabPoint);
    grabPointer.set(x, y, 0);
    for (let i = 0; i < nodes.length; i++) {
      const weight = 1 - MathUtils.smoothstep(Math.abs(reach[i] - reach[index]), 0, radius);
      nodes[i].liftTarget = i < firstFree ? 0 : Math.min(height * weight, (reach[i] - reach[firstFree - 1]) * 0.5);
    }
    liftActive = true;
  }

  function move(x, y) {
    const side = closed && tailOnLeft ? -1 : 1;
    pointer.x = grabPoint.x + side * (x - grabPointer.x);
    pointer.y = grabPoint.y + y - grabPointer.y;
    if (closed) pointer.y = Math.min(pointer.y, bottomEdge);
    stillTime = 0;
    travelActive = true;
  }

  function release() {
    held = -1;
    for (const node of nodes) node.liftTarget = 0;
    liftActive = true;
  }

  // Exact critically damped response: re-grabbing a descending strip preserves
  // both its height and speed, even when the next pinch is at a different stitch.
  function stepLift(dt) {
    const rate = 15;
    const decay = Math.exp(-rate * dt);
    let changing = false;
    for (const node of nodes) {
      const error = node.lift - node.liftTarget;
      const slope = node.liftSpeed + rate * error;
      node.lift = node.liftTarget + (error + slope * dt) * decay;
      node.liftSpeed = (node.liftSpeed - rate * slope * dt) * decay;
      if (Math.abs(node.lift - node.liftTarget) < 0.00003 && Math.abs(node.liftSpeed) < 0.0005) {
        node.lift = node.liftTarget;
        node.liftSpeed = 0;
      } else {
        changing = true;
      }
    }
    return changing;
  }

  const previous = nodes.map(n => n.point.clone());
  const delta = new Vector3();
  const bend = nodes.map(() => new Vector3());
  function stepTravel(dt) {
    const sliding = held >= 0;
    if (sliding) {
      const anchor = nodes[firstFree - 1].point;
      const freeLength = reach[held] - reach[firstFree - 1];
      if (closed) {
        const side = tailOnLeft ? -1 : 1;
        const exitX = buriedX[exitIndex] + pointer.x - grabPoint.x;
        const slide = side * MathUtils.clamp(side * exitX, WIDTH / 2, maxExitX);
        anchor.x = MathUtils.lerp(anchor.x, slide, 1 - Math.exp(-18 * dt));
        // Confine the feed between the covers. Only the cloth past the exit is loose.
        for (let i = 1; i < exitIndex; i++) {
          const original = buriedX[i];
          const sideOfSeam = Math.sign(original);
          const shifted = original + (anchor.x - buriedX[exitIndex]) * (i / exitIndex) ** 2;
          nodes[i].point.x = sideOfSeam * Math.max(Math.min(WIDTH / 2, Math.abs(original)), sideOfSeam * shifted);
        }
      }
      target.copy(pointer);
      target.z = floor(target.x, target.y);
      target.sub(anchor).clampLength(0, freeLength).add(anchor);
      grip.lerp(target, 1 - Math.exp(-45 * dt));
      grip.z = Math.max(grip.z, floor(grip.x, grip.y));
    }
    // A little bending stiffness spreads a sharp tug over several stitches.
    for (let i = firstFree; i < nodes.length - 1; i++) {
      bend[i].addVectors(nodes[i - 1].point, nodes[i + 1].point).addScaledVector(nodes[i].point, -2);
    }
    for (let i = firstFree; i < nodes.length; i++) {
      const { point, velocity } = nodes[i];
      previous[i].copy(point);
      const onSurface = point.z <= floor(point.x, point.y) + 0.002;
      velocity.multiplyScalar(Math.exp(-(onSurface ? 15 : 4) * dt));
      // Once the fabric rests on the page, static friction holds its planar shape.
      if (sliding || !onSurface) velocity.addScaledVector(bend[i], 135 * dt);
      velocity.z -= 9.8 * dt;
      point.addScaledVector(velocity, dt);
    }
    if (sliding) nodes[held].point.copy(grip);
    // Solve from both ends so tension reaches the seam even during a fast pointer reversal.
    for (let pass = 0; pass < 12; pass++) {
      for (let j = firstFree; j < nodes.length; j++) {
        const i = pass % 2 ? nodes.length - 1 - j + firstFree : j;
        const a = nodes[i - 1].point, b = nodes[i].point;
        const freeA = i > firstFree && i - 1 !== held;
        const freeB = i !== held;
        delta.subVectors(b, a);
        const length = delta.length();
        if (length > 1e-7 && (freeA || freeB)) {
          delta.multiplyScalar((length - lengths[i - 1]) / (length * (Number(freeA) + Number(freeB))));
          if (freeA) a.add(delta);
          if (freeB) b.sub(delta);
        }
        if (!closed && i === 1) {
          // The stitch can pivot across the page, but the first few millimetres
          // must emerge from the binding before the cloth can fold back over it.
          const span = Math.hypot(b.x - a.x, b.y - a.y);
          b.y = Math.min(b.y, a.y - 0.32 * span);
        }
        if (freeB) {
          if (closed) {
            const clearance = Math.min(WIDTH / 2, (reach[i] - reach[exitIndex]) * 0.3);
            b.y = Math.min(b.y, bottomEdge - clearance);
          }
          b.z = Math.max(b.z, floor(b.x, b.y));
        }
      }
    }
    let maxSpeedSq = 0;
    for (let i = firstFree; i < nodes.length; i++) {
      const { point, velocity } = nodes[i];
      velocity.subVectors(point, previous[i]).divideScalar(dt);
      maxSpeedSq = Math.max(maxSpeedSq, velocity.lengthSq());
    }
    const atTarget = !sliding || grip.distanceToSquared(target) < 1e-7;
    stillTime = atTarget && maxSpeedSq < 0.0004 ? stillTime + dt : 0;
    return stillTime < 0.12;
  }

  function step(dt) {
    if (liftActive) liftActive = stepLift(dt);
    if (travelActive) travelActive = stepTravel(dt);
    return liftActive || travelActive;
  }

  function settle() {
    travelActive = false;
    liftActive = false;
    for (const node of nodes) {
      node.lift = 0;
      node.liftSpeed = 0;
      node.liftTarget = 0;
    }
    for (let i = firstFree; i < nodes.length; i++) {
      const { point, velocity } = nodes[i];
      point.z = floor(point.x, point.y);
      velocity.set(0, 0, 0);
    }
    draw();
  }

  function footprint() {
    if (atOriginalPose) return '';
    // Use a union of consistently wound patches so a fold over itself still covers the ink.
    const vertices = geometry.attributes.position;
    const patches = [];
    const stride = COLUMNS + 1;
    function point(i) {
      return (0.5 + 0.5 * vertices.getX(i) / pageWidth).toFixed(5) + ' ' +
        (-vertices.getY(i) / pageHeight).toFixed(5);
    }
    for (let row = 0; row < ROWS; row++) {
      const base = row * stride;
      // The fork in the tail changes its outline at the middle column.
      const halfWidth = row >= ROWS - 5 ? COLUMNS / 2 : COLUMNS;
      for (let col = 0; col < COLUMNS; col += halfWidth) {
        const a = base + col, b = a + halfWidth, c = b + stride, d = a + stride;
        const turn = (vertices.getX(b) - vertices.getX(a)) * (vertices.getY(d) - vertices.getY(a)) -
          (vertices.getY(b) - vertices.getY(a)) * (vertices.getX(d) - vertices.getX(a));
        const corners = turn < 0 ? [a, b, c, d] : [d, c, b, a];
        patches.push('M' + corners.map(point).join('L') + 'Z');
      }
    }
    return patches.join('');
  }
  draw();
  return { mesh, pick, grab, move, step, draw, settle, turnWithPage, footprint, release };
}
