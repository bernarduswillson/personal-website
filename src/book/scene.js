import {
  DirectionalLight, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, MirroredRepeatWrapping, OrthographicCamera, PlaneGeometry, PointLight,
  Scene, SpotLight, SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer,
} from 'three';
import { bendPage, createBook, PAGE_HEIGHT, PAGE_WIDTH, WIDTH } from './model.js';
import { shadowTexture, windowTransmission } from './textures.js';
import walnutUrl from '../assets/walnut-desk.webp';

export async function mountBook(canvas, context, biography, coverArt) {
  // Match the same-origin CSS image request so the first frame can reuse the desk texture.
  const walnut = await new TextureLoader().setCrossOrigin(undefined).loadAsync(walnutUrl);
  walnut.colorSpace = SRGBColorSpace;
  walnut.wrapS = walnut.wrapT = MirroredRepeatWrapping;
  walnut.anisotropy = 4;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;

  const scene = new Scene();
  const camera = new OrthographicCamera();
  camera.position.z = 12;
  const roomLight = new HemisphereLight('#fff9f3', '#ac8060', 1.05);
  roomLight.position.set(0.15, 0.15, 1);
  scene.add(roomLight);

  const key = new DirectionalLight('#fff6e9', 0.82);
  key.position.set(-3.8, 3.1, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 8;
  key.shadow.normalBias = 0.003;
  const windowLight = new PointLight('#fff5e9', 22);
  windowLight.position.set(-2.9, 2.4, 3.8);
  // Project the window from the room so its light stays put as the book turns.
  const sunlight = new SpotLight('#ffe6be', 145, 0, 0.24, 0.2);
  sunlight.position.set(-7, 6, 9);
  sunlight.target.position.set(-1.9, 1.4, 0);
  sunlight.map = windowTransmission();
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(1024, 1024);
  sunlight.shadow.normalBias = 0.006;
  scene.add(key, windowLight, sunlight, sunlight.target);

  const desk = new Mesh(new PlaneGeometry(1, 1), new MeshStandardMaterial({
    map: walnut, bumpMap: walnut, bumpScale: 0.006, roughness: 0.93,
  }));
  desk.position.z = -0.312;
  desk.receiveShadow = true;

  const shadow = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
  );
  shadow.position.z = desk.position.z + 0.002;

  const { body, cover, leaf, leafFront, leafBack, right, setBindingAngle } = createBook(biography, coverArt);
  body.traverse((part) => {
    if (part.isMesh) part.receiveShadow = true;
  });
  body.position.y = 0.16;
  // The contact shadow belongs to the resting board, in the book's local coordinates.
  shadow.position.x = WIDTH / 2;
  shadow.scale.set(WIDTH * 1.23, 4.46, 1);
  body.add(shadow);
  scene.add(desk, body);

  const contactPoint = new Vector3();
  const lineEnd = new Vector3();
  const contactX = (80 / 768 - 0.5) * PAGE_WIDTH;
  const contactY = (0.5 - 839 / 1024) * PAGE_HEIGHT;
  let width = 0;
  let height = 0;
  let previousTurn = -1;
  let previousOpening = -1;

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
      // Frame both poses at once so the grain and window projection stay fixed on screen.
      const aspect = width / height;
      const framing = Math.max(5.23, 5.93 / aspect);
      camera.left = -framing * aspect / 2;
      camera.right = -camera.left;
      camera.top = framing / 2;
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
      const deskWidth = Math.max(14, framing * aspect + 2);
      const deskHeight = Math.max(10, framing + 2);
      desk.scale.set(deskWidth, deskHeight, 1);
      walnut.repeat.set(deskWidth / 10, deskHeight / 7.2);
      walnut.offset.set((1 - walnut.repeat.x) / 2, (1 - walnut.repeat.y) / 2);
    }

    const opening = MathUtils.smoothstep(progress, 0.06, 0.69);
    const turning = MathUtils.smoothstep(progress, 0.27, 0.94);
    body.position.x = MathUtils.lerp(-WIDTH / 2, 0, opening);
    if (opening !== previousOpening) {
      cover.rotation.y = -Math.PI * opening;
      setBindingAngle(Math.PI * opening);
      previousOpening = opening;
    }
    leaf.rotation.y = -Math.PI * turning;
    if (turning !== previousTurn) {
      const flex = Math.sin(turning * Math.PI);
      const orientation = Math.cos(turning * Math.PI);
      const clearance = 0.012 * (1 - turning);
      bendPage(leafFront, 1, flex, orientation, clearance);
      bendPage(leafBack, -1, flex, orientation, clearance);
      previousTurn = turning;
    }
    renderer.render(scene, camera);
  }

  return { pose, getContactLayout };
}
