import {
  AmbientLight, BoxGeometry, CanvasTexture, SRGBColorSpace, DirectionalLight, Group, MathUtils,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PlaneGeometry,
  Scene, Shape, ShapeGeometry, Vector3, WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { edgeTexture, pageTexture, shadowTexture } from './book-textures.js';

const WIDTH = 2.62;
const HEIGHT = 3.62;
const PAGE_WIDTH = WIDTH - 0.123;
const PAGE_HEIGHT = HEIGHT - 0.157;
const COVER_DEPTH = 0.105;
const COVER_Z = 0.232;

function createBook(biography, coverArt) {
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

function bendPage(page, direction, flex) {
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

export function mountBook(canvas, context, stage, contact, onResize, biography, coverArt) {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new Scene();
  const camera = new OrthographicCamera();
  camera.position.z = 12;
  scene.add(new AmbientLight('#ffffff', 1.15));

  const key = new DirectionalLight('#ffffff', 2.2);
  key.position.set(-4, 6, 8);
  const rim = new DirectionalLight('#ffffff', 0.55);
  rim.position.set(6, 1, -2);
  scene.add(key, rim);

  const shadow = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
  );
  shadow.position.set(0.25, -0.52, -1.6);
  shadow.rotation.z = -0.33;
  scene.add(shadow);

  const display = new Group();
  const { body, cover, leaf, leafFront, leafBack, right } = createBook(biography, coverArt);
  display.add(body);
  scene.add(display);

  const contactPoint = new Vector3();
  const lineEnd = new Vector3();
  const contactX = (80 / 768 - 0.5) * PAGE_WIDTH;
  const contactY = (0.5 - 839 / 1024) * PAGE_HEIGHT;
  let width = 0;
  let height = 0;
  let previousTurn = -1;

  function positionContact() {
    // Project the contact row onto the page so each icon stays a native link.
    contactPoint.set(contactX, contactY, 0).applyMatrix4(right.matrixWorld).project(camera);
    lineEnd.set(contactX + 1, contactY, 0).applyMatrix4(right.matrixWorld).project(camera);
    const dx = (lineEnd.x - contactPoint.x) * width / 2;
    const dy = (contactPoint.y - lineEnd.y) * height / 2;
    contact.style.setProperty('--contact-x', `${(1 + contactPoint.x) * width / 2}px`);
    contact.style.setProperty('--contact-y', `${(1 - contactPoint.y) * height / 2}px`);
    contact.style.setProperty('--contact-angle', `${Math.atan2(dy, dx)}rad`);
    contact.style.setProperty('--contact-size', `${MathUtils.clamp(dx * 0.156, 15, 35)}px`);
  }

  function pose(progress) {
    const nextWidth = stage.clientWidth;
    const nextHeight = stage.clientHeight;
    if (!nextWidth || !nextHeight || context.isContextLost()) return;
    if (width !== nextWidth || height !== nextHeight) {
      width = nextWidth;
      height = nextHeight;
      renderer.setSize(width, height, false);
    }

    const opening = MathUtils.smoothstep(progress, 0.06, 0.69);
    const turning = MathUtils.smoothstep(progress, 0.27, 0.94);
    const lift = Math.sin(opening * Math.PI);
    const aspect = width / height;

    display.rotation.set(
      0.035 * (1 - opening) + 0.11 * lift,
      -0.065 * (1 - opening) + 0.10 * lift,
      0,
    );
    display.position.y = MathUtils.lerp(0.22, 0.10, opening);
    body.position.x = MathUtils.lerp(-WIDTH / 2, 0, opening);
    cover.rotation.y = -Math.PI * opening;
    leaf.rotation.y = -Math.PI * turning;
    leaf.position.z = MathUtils.lerp(0.192, 0.303, turning);
    if (turning !== previousTurn) {
      const flex = Math.sin(turning * Math.PI);
      bendPage(leafFront, 1, flex);
      bendPage(leafBack, -1, flex);
      previousTurn = turning;
    }
    shadow.scale.set(MathUtils.lerp(5.4, 7.8, opening), 5.45, 1);

    const framing = Math.max(MathUtils.lerp(5.23, 4.7, opening), MathUtils.lerp(3.9, 5.93, opening) / aspect);
    camera.left = -framing * aspect / 2;
    camera.right = framing * aspect / 2;
    camera.top = framing / 2;
    camera.bottom = -framing / 2;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);

    if (!contact.hidden) positionContact();
  }

  new ResizeObserver(onResize).observe(stage);
  return { pose };
}
