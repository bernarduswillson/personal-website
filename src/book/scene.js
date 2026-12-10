import {
  AmbientLight, DirectionalLight, Group, MathUtils, Mesh, MeshBasicMaterial,
  OrthographicCamera, PlaneGeometry, Scene, Vector3, WebGLRenderer,
} from 'three';
import { bendPage, createBook, PAGE_HEIGHT, PAGE_WIDTH, WIDTH } from './model.js';
import { shadowTexture } from './textures.js';

export function mountBook(canvas, context, biography, coverArt) {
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

  function getContactLayout() {
    // Project the contact row onto the page so each icon stays a native link.
    contactPoint.set(contactX, contactY, 0).applyMatrix4(right.matrixWorld).project(camera);
    lineEnd.set(contactX + 1, contactY, 0).applyMatrix4(right.matrixWorld).project(camera);
    const dx = (lineEnd.x - contactPoint.x) * width / 2;
    const dy = (contactPoint.y - lineEnd.y) * height / 2;
    return {
      x: (1 + contactPoint.x) * width / 2,
      y: (1 - contactPoint.y) * height / 2,
      angle: Math.atan2(dy, dx),
      size: MathUtils.clamp(dx * 0.156, 15, 35),
    };
  }

  function pose(progress, nextWidth, nextHeight) {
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
  }

  return { pose, getContactLayout };
}
