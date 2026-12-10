import {
  BoxGeometry, CanvasTexture, Texture, CatmullRomCurve3, DoubleSide, Group, MathUtils, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry,
  SRGBColorSpace, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeCaseBinding } from './binding.js';
import { edgeTexture, pageTexture, ribbonTexture } from './textures.js';

export const WIDTH = 2.62;
const HEIGHT = 3.62;
export const PAGE_WIDTH = WIDTH - 0.066;
export const PAGE_HEIGHT = HEIGHT - 0.157;
const COVER_DEPTH = 0.105;
const COVER_Z = 0.255;
const BINDING_Z = 0.167;
const SHOULDER = 0.075;
const PAGE_COLUMNS = 64;

// Paper leaves the glued edge with a shallow rise before it lies flat.
function pageRise(distance) {
  return 0.022 * (1 - Math.exp(-distance / 0.12));
}

export function createBook(coverArt, authorPage, storyPage) {
  const body = new Group();
  const cover = new Group();
  cover.position.z = BINDING_Z;
  body.add(cover);

  const wrap = new MeshStandardMaterial({ color: '#ded8cc', roughness: 1 });
  const board = new RoundedBoxGeometry(WIDTH, HEIGHT, COVER_DEPTH, 3, 0.018);
  // Cut the spine-side bevel flush where the flexible jacket meets each board.
  const boardVertices = board.getAttribute('position');
  for (let i = 0; i < boardVertices.count; i++) {
    boardVertices.setX(i, Math.max(boardVertices.getX(i), SHOULDER - WIDTH / 2));
  }
  const binding = makeCaseBinding(wrap, HEIGHT, COVER_DEPTH, COVER_Z, BINDING_Z, SHOULDER);
  body.add(binding.mesh);
  const back = new Mesh(board, wrap);
  back.castShadow = true;
  back.position.set(WIDTH / 2, 0, -COVER_Z);
  body.add(back);

  const coverMap = new Texture(coverArt);
  coverMap.colorSpace = SRGBColorSpace;
  coverMap.anisotropy = 4;
  coverMap.needsUpdate = true;
  const printedFace = new MeshStandardMaterial({ map: coverMap, roughness: 0.9 });
  const front = new Mesh(board, [wrap, wrap, wrap, wrap, printedFace, wrap]);
  front.castShadow = true;
  front.position.set(WIDTH / 2, 0, COVER_Z - BINDING_Z);
  cover.add(front);

  const pastedown = makePage('endpaper');
  pastedown.position.x = PAGE_WIDTH / 2;
  pastedown.rotation.y = Math.PI;
  // The endpaper bridges the hinge before it lies against the inside cover.
  const lining = pastedown.geometry.getAttribute('position');
  const liningOffset = front.position.z - COVER_DEPTH / 2 - 0.002;
  for (let i = 0; i < lining.count; i++) {
    const distance = PAGE_WIDTH / 2 - lining.getX(i);
    lining.setZ(i, -liningOffset * MathUtils.smoothstep(distance, 0, 0.12));
  }
  pastedown.geometry.computeVertexNormals();
  cover.add(pastedown);

  const edge = new MeshStandardMaterial({ map: edgeTexture(), roughness: 1 });
  const paper = new MeshStandardMaterial({ color: '#d2d2d2', roughness: 1 });
  const stackBottom = -COVER_Z + COVER_DEPTH / 2;
  const stackTop = BINDING_Z - 0.001;
  const stack = new BoxGeometry(PAGE_WIDTH, PAGE_HEIGHT, stackTop - stackBottom, PAGE_COLUMNS, 1, 1);
  const stackVertices = stack.getAttribute('position');
  for (let i = 0; i < stackVertices.count; i++) {
    const z = stackVertices.getZ(i);
    if (z > 0) stackVertices.setZ(i, z + pageRise(stackVertices.getX(i) + PAGE_WIDTH / 2));
  }
  stack.computeVertexNormals();
  const block = new Mesh(stack, [edge, paper, edge, edge, paper, paper]);
  block.castShadow = true;
  block.position.set(PAGE_WIDTH / 2, 0, (stackBottom + stackTop) / 2);
  body.add(block);

  const right = makePage('right', storyPage);
  right.position.set(PAGE_WIDTH / 2, 0, BINDING_Z);
  bendPage(right, 1, 0, 1);
  const ribbon = makeBookmark();
  ribbon.position.set(0, PAGE_HEIGHT / 2, right.position.z);
  body.add(right, ribbon);

  const leaf = new Group();
  leaf.position.z = BINDING_Z;
  const leafFront = makePage('blank');
  leafFront.castShadow = true;
  leafFront.position.x = PAGE_WIDTH / 2;
  const leafBack = makePage('left', authorPage);
  leafBack.position.x = PAGE_WIDTH / 2;
  leafBack.rotation.y = Math.PI;
  leaf.add(leafFront, leafBack);
  body.add(leaf);

  return { body, cover, leaf, leafFront, leafBack, right, setBindingAngle: binding.setAngle };
}

function makePage(side, print) {
  const geometry = new PlaneGeometry(PAGE_WIDTH, PAGE_HEIGHT, PAGE_COLUMNS, 8);
  const map = print ? new CanvasTexture(print) : pageTexture(side);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return new Mesh(geometry, new MeshStandardMaterial({ map, roughness: 1 }));
}

export function bendPage(page, direction, flex, orientation, clearance = 0) {
  const positions = page.geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const fromSpine = positions.getX(i) * direction / PAGE_WIDTH + 0.5;
    const across = positions.getY(i) / PAGE_HEIGHT;
    const arc = Math.sin(Math.PI * fromSpine);
    const curl = flex * (0.34 * arc + (0.14 + 0.27 * across) * fromSpine ** 2);
    const distance = Math.max(0, fromSpine * PAGE_WIDTH);
    const rest = pageRise(distance) * orientation;
    const lift = clearance * MathUtils.smoothstep(distance, 0, 0.035);
    positions.setZ(i, (rest + curl + lift) * direction);
  }
  positions.needsUpdate = true;
  page.geometry.computeVertexNormals();
}

function makeBookmark() {
  const width = 0.102;
  const tailLength = 0.31;
  const length = PAGE_HEIGHT + tailLength;
  // Fractions of the page height keep the curve clear of the contact row.
  const path = new CatmullRomCurve3([
    [width / 2 + 0.009, 0], [0.13, 0.12], [0.186, 0.30], [0.186, 0.42],
    [0.065, 0.53], [0.055, 0.61], [0.12, 0.72], [0.153, 0.80],
    [0.24, 0.89], [0.43, 0.99], [0.53, length / PAGE_HEIGHT],
  ].map(([x, fraction]) => new Vector3(x, -PAGE_HEIGHT * fraction, 0)));
  const rows = 112;
  const columns = 32;
  const columnWidth = PAGE_WIDTH / PAGE_COLUMNS;
  const cloth = new PlaneGeometry(width, length, columns, rows);
  const vertices = cloth.getAttribute('position');
  const center = new Vector3();
  const tangent = new Vector3();

  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    path.getPointAt(t, center);
    path.getTangentAt(t, tangent);
    const drop = MathUtils.clamp((-center.y - PAGE_HEIGHT) / tailLength, 0, 1);
    for (let col = 0; col <= columns; col++) {
      const index = row * (columns + 1) + col;
      const across = col / columns - 0.5;
      const spread = across * width;
      const notch = 0.063 * (1 - 2 * Math.abs(across)) * MathUtils.smoothstep(drop, 0.62, 1);
      // At the anchor, intersect each fabric strand with the page's top edge.
      const x = row === 0 ? center.x - spread / tangent.y : center.x - tangent.y * spread;
      const y = row === 0 ? 0 : center.y + tangent.x * spread + notch;
      const crown = 0.0015 * (1 - 4 * across ** 2);
      // Both paper surfaces interpolate between mesh columns. Lay the fabric
      // on that same surface and compress its thickness at the glue line.
      const columnX = Math.floor(x / columnWidth) * columnWidth;
      const surface = MathUtils.lerp(pageRise(columnX), pageRise(columnX + columnWidth), (x - columnX) / columnWidth);
      const fabricHeight = (0.0008 + crown) * MathUtils.clamp(x / columnWidth, 0, 1);
      vertices.setXYZ(index, x, y, surface + fabricHeight - 0.085 * drop ** 2);
    }
  }
  cloth.computeVertexNormals();
  const ribbon = new Mesh(cloth, new MeshPhysicalMaterial({
    map: ribbonTexture(path.getLength() / width),
    side: DoubleSide,
    roughness: 0.68,
    sheen: 0.45,
    sheenColor: '#aaaaaa',
    sheenRoughness: 0.58,
  }));
  return ribbon;
}
