import {
  BoxGeometry, CanvasTexture, Group, Mesh, MeshStandardMaterial, PlaneGeometry,
  Shape, ShapeGeometry, SRGBColorSpace,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { edgeTexture, pageTexture } from './textures.js';

export const WIDTH = 2.62;
const HEIGHT = 3.62;
export const PAGE_WIDTH = WIDTH - 0.123;
export const PAGE_HEIGHT = HEIGHT - 0.157;
const COVER_DEPTH = 0.105;
const COVER_Z = 0.232;

export function createBook(biography, coverArt) {
  const body = new Group();
  const cover = new Group();
  cover.position.z = COVER_Z;
  body.add(cover);

  const binding = new MeshStandardMaterial({ color: '#242424', roughness: 0.88 });
  const wrap = new MeshStandardMaterial({ color: '#f3f3f3', roughness: 0.9 });
  const board = new RoundedBoxGeometry(WIDTH, HEIGHT, COVER_DEPTH, 3, 0.018);
  const back = new Mesh(board, wrap);
  back.position.set(WIDTH / 2, 0, -COVER_Z);
  body.add(back);

  const coverMap = new CanvasTexture(coverArt);
  coverMap.colorSpace = SRGBColorSpace;
  coverMap.anisotropy = 4;
  const printedFace = new MeshStandardMaterial({ map: coverMap, roughness: 0.9 });
  const front = new Mesh(board, [wrap, binding, wrap, wrap, printedFace, wrap]);
  front.position.x = WIDTH / 2;
  cover.add(front);

  const pastedown = makePage('blank');
  pastedown.position.set(WIDTH / 2, 0, -COVER_DEPTH / 2 - 0.002);
  pastedown.rotation.y = Math.PI;
  cover.add(pastedown);

  const spineGeometry = new RoundedBoxGeometry(0.178, HEIGHT - 0.06, 0.484, 4, 0.082);
  const spine = new Mesh(spineGeometry, binding);
  spine.position.x = 0.008;
  body.add(spine);

  const edge = new MeshStandardMaterial({ map: edgeTexture(), roughness: 1 });
  const paper = new MeshStandardMaterial({ color: '#d2d2d2', roughness: 1 });
  const block = new Mesh(
    new BoxGeometry(WIDTH - 0.12, HEIGHT - 0.16, 0.386),
    [edge, paper, edge, edge, paper, paper],
  );
  block.position.set(WIDTH / 2 - 0.018, 0, -0.027);
  body.add(block);

  const right = makePage('right');
  right.position.set(WIDTH / 2 - 0.018, 0, 0.167);
  body.add(right, makeBookmark());

  const leaf = new Group();
  const leafFront = makePage('blank', new PlaneGeometry(PAGE_WIDTH, PAGE_HEIGHT, 26, 8));
  leafFront.position.set(WIDTH / 2 - 0.018, 0, 0.001);
  const leafBack = makePage('left', new PlaneGeometry(PAGE_WIDTH, PAGE_HEIGHT, 26, 8), biography);
  leafBack.position.set(WIDTH / 2 - 0.018, 0, -0.001);
  leafBack.rotation.y = Math.PI;
  leaf.add(leafFront, leafBack);
  body.add(leaf);

  return { body, cover, leaf, leafFront, leafBack, right };
}

function makePage(side, geometry = new PlaneGeometry(PAGE_WIDTH, PAGE_HEIGHT), biography) {
  return new Mesh(geometry, new MeshStandardMaterial({ map: pageTexture(side, biography), roughness: 1 }));
}

export function bendPage(page, direction, flex) {
  const positions = page.geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const fromSpine = positions.getX(i) * direction / PAGE_WIDTH + 0.5;
    const across = positions.getY(i) / PAGE_HEIGHT;
    const arc = Math.sin(Math.PI * fromSpine);
    const curl = flex * (0.34 * arc + (0.14 + 0.27 * across) * fromSpine ** 2);
    positions.setZ(i, curl * direction);
  }
  positions.needsUpdate = true;
  page.geometry.computeVertexNormals();
}

function makeBookmark() {
  const bookmark = new Shape();
  bookmark.moveTo(0, 0);
  bookmark.lineTo(0.122, 0);
  bookmark.quadraticCurveTo(0.153, -0.29, 0.245, -0.49);
  bookmark.lineTo(0.157, -0.439);
  bookmark.lineTo(0.109, -0.52);
  bookmark.quadraticCurveTo(0.024, -0.247, 0, 0);

  const ribbon = new Mesh(
    new ShapeGeometry(bookmark),
    new MeshStandardMaterial({ color: '#353535', roughness: 0.85 }),
  );
  ribbon.position.set(0.58, -HEIGHT / 2 + 0.085, -0.133);
  return ribbon;
}
