import {
  BoxGeometry, CanvasTexture, Texture, Group, MathUtils, Mesh, MeshStandardMaterial, PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeBookmark } from './bookmark.js';
import { makeCaseBinding } from './binding.js';
import { edgeTexture, pageTexture } from './textures.js';

export const WIDTH = 2.62;
const HEIGHT = 3.62;
export const PAGE_WIDTH = WIDTH - 0.066;
export const PAGE_HEIGHT = HEIGHT - 0.157;
const COVER_DEPTH = 0.105;
const COVER_Z = 0.255;
const BINDING_Z = 0.167;
const SHOULDER = 0.045;
const PAGE_COLUMNS = 64;

// Paper leaves the glued edge with a shallow rise before it lies flat.
function pageRise(distance) {
  return 0.022 * (1 - Math.exp(-distance / 0.12));
}

function pageCurl(fromSpine, across) {
  return 0.34 * Math.sin(Math.PI * fromSpine) + (0.14 + 0.27 * across) * fromSpine ** 2;
}

export function createBook(coverArt, authorPage, storyPage, deskZ) {
  const body = new Group();
  const cover = new Group();
  cover.position.z = BINDING_Z;
  body.add(cover);

  // The unprinted jacket meets the paper stock in the cover artwork at the shoulder.
  const wrap = new MeshStandardMaterial({ color: '#e9e4da', roughness: 0.9 });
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
  const printedFace = new MeshStandardMaterial({ map: coverMap, roughness: wrap.roughness });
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
  const bookmark = makeBookmark(PAGE_HEIGHT, PAGE_WIDTH, PAGE_WIDTH / PAGE_COLUMNS, pageRise, deskZ - BINDING_Z, (HEIGHT - PAGE_HEIGHT) / 2, pageCurl);
  const ribbon = bookmark.mesh;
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

  return { body, cover, leaf, leafFront, leafBack, right, bookmark, setBindingAngle: binding.setAngle };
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
    const curl = flex * pageCurl(fromSpine, across);
    const distance = Math.max(0, fromSpine * PAGE_WIDTH);
    const rest = pageRise(distance) * orientation;
    const lift = clearance * MathUtils.smoothstep(distance, 0, 0.035);
    positions.setZ(i, (rest + curl + lift) * direction);
  }
  positions.needsUpdate = true;
  page.geometry.computeVertexNormals();
}
