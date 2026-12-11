import {
  AlwaysDepth, LessEqualDepth, DirectionalLight, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, MirroredRepeatWrapping, OrthographicCamera, PlaneGeometry, PointLight,
  Scene, SpotLight, SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer,
} from 'three';
import { bendPage, createBook, PAGE_HEIGHT, PAGE_WIDTH, WIDTH } from './model.js';
import { enableBookmark } from './bookmark-input.js';
import { shadowTexture, windowTransmission } from './textures.js';
import walnutUrl from '../assets/walnut-desk.webp';

export async function mountBook(canvas, context, coverArt, authorPage, storyPage, onBookmarkShape) {
  // Match the same-origin CSS image request so the first frame can reuse the desk texture.
  const walnut = await new TextureLoader().setCrossOrigin(undefined).loadAsync(walnutUrl);
  walnut.colorSpace = SRGBColorSpace;
  walnut.wrapS = walnut.wrapT = MirroredRepeatWrapping;
  walnut.anisotropy = 4;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  // Refresh room shadows only when a caster moves.
  renderer.shadowMap.autoUpdate = false;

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

  const { body, cover, leaf, leafFront, leafBack, right, bookmark, setBindingAngle } = createBook(coverArt, authorPage, storyPage, desk.position.z);
  body.traverse((part) => {
    if (part.isMesh) part.receiveShadow = true;
  });
  body.position.set(-WIDTH / 2, 0.16, 0);
  // The contact shadow belongs to the resting board, in the book's local coordinates.
  shadow.position.x = WIDTH / 2;
  shadow.scale.set(WIDTH * 1.23, 4.46, 1);
  body.add(shadow);
  scene.add(desk, body);

  const setBookmarkPose = enableBookmark(canvas, camera, bookmark, () => {
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    onBookmarkShape(previousTurn > 0 ? bookmark.footprint() : '');
  });
  const outerCorner = new Vector3();
  const leafPoint = new Vector3();
  let width = 0;
  let height = 0;
  let previousTurn = -1;
  let previousOpening = -1;

  function getSpreadBounds() {
    // Project the right page into the moving camera so its links follow the print.
    const corner = outerCorner.set(PAGE_WIDTH / 2, PAGE_HEIGHT / 2, 0)
      .applyMatrix4(right.matrixWorld).project(camera);
    const rightEdge = (1 + corner.x) * width / 2;
    const top = (1 - corner.y) * height / 2;
    const spreadWidth = 2 * PAGE_WIDTH * width / (camera.right - camera.left);
    const spreadHeight = PAGE_HEIGHT * height / (camera.top - camera.bottom);
    return { left: rightEdge - spreadWidth, top, width: spreadWidth, height: spreadHeight };
  }

  function getControlClip() {
    if (previousTurn <= 0) return null;
    if (previousTurn >= 0.5) return 'none';

    // In the straight-on camera each mesh row projects to one horizontal scanline.
    // Clip the HTML at the furthest point of the curled sheet on each scanline.
    const { widthSegments, heightSegments } = leafFront.geometry.parameters;
    const vertices = leafFront.geometry.getAttribute('position');
    const edge = [];
    for (let row = 0; row <= heightSegments; row++) {
      let extent = 0;
      for (let column = 0; column <= widthSegments; column++) {
        const index = row * (widthSegments + 1) + column;
        leafPoint.fromBufferAttribute(vertices, index).applyMatrix4(leafFront.matrixWorld);
        extent = Math.max(extent, leafPoint.x - body.position.x);
      }
      edge.push(`${50 + 50 * extent / PAGE_WIDTH}% ${100 * row / heightSegments}%`);
    }
    return `polygon(${edge.join(', ')}, 100% 100%, 100% 0%)`;
  }

  function pose(progress, nextWidth, nextHeight) {
    if (!nextWidth || !nextHeight || context.isContextLost()) return;
    if (width !== nextWidth || height !== nextHeight) {
      width = nextWidth;
      height = nextHeight;
      renderer.setSize(width, height, false);
      // Keep the same scale throughout the pan.
      const aspect = width / height;
      const framing = Math.max(5.23, 5.93 / aspect);
      camera.left = -framing * aspect / 2;
      camera.right = -camera.left;
      camera.top = framing / 2;
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
      const deskWidth = Math.max(14, framing * aspect + WIDTH + 2);
      const deskHeight = Math.max(10, framing + 2);
      desk.scale.set(deskWidth, deskHeight, 1);
      walnut.repeat.set(deskWidth / 10, deskHeight / 7.2);
      walnut.offset.set((1 - walnut.repeat.x) / 2, (1 - walnut.repeat.y) / 2);
    }

    const open = progress >= 0.999;
    const poseChanged = setBookmarkPose(open ? 'open' : progress <= 0.001 ? 'closed' : 'turning');
    // Only the exposed spread puts the ribbon above both printed leaves.
    bookmark.mesh.renderOrder = progress >= 0.999 ? 1 : 0;
    bookmark.mesh.material.depthFunc = open ? AlwaysDepth : LessEqualDepth;
    const opening = MathUtils.smoothstep(progress, 0.06, 0.69);
    const turning = MathUtils.smoothstep(progress, 0.27, 0.94);
    if (opening !== previousOpening || turning !== previousTurn || poseChanged) renderer.shadowMap.needsUpdate = true;
    // Scroll already eases the full turn. Give the camera that whole interval to reframe.
    camera.position.x = body.position.x + WIDTH / 2 * (1 - progress);
    if (opening !== previousOpening) {
      cover.rotation.y = -Math.PI * opening;
      setBindingAngle(Math.PI * opening);
      previousOpening = opening;
    }
    leaf.rotation.y = -Math.PI * turning;
    const leafMoved = turning !== previousTurn;
    if (leafMoved) {
      bookmark.turnWithPage(turning);
      const flex = Math.sin(turning * Math.PI);
      const orientation = Math.cos(turning * Math.PI);
      const clearance = 0.012 * (1 - turning);
      bendPage(leafFront, 1, flex, orientation, clearance);
      bendPage(leafBack, -1, flex, orientation, clearance);
      previousTurn = turning;
    }
    renderer.render(scene, camera);
    // The HTML ink needs the folded cloth's silhouette while any of the right page is exposed.
    if (poseChanged || leafMoved) onBookmarkShape(turning > 0 ? bookmark.footprint() : '');
  }

  return { pose, getSpreadBounds, getControlClip };
}
