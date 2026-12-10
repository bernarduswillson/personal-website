import { BufferAttribute, DoubleSide, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';

// A soft contact shadow for the printed spread. The scene lights handle the desk.
export function makeBookmarkShadow(rows, width, paperHeight, pageWidth, pageHeight) {
  const softness = [0, 0.28, 0.78, 1, 0.78, 0.28, 0];
  const columns = softness.length;
  const geometry = new PlaneGeometry(1, 1, columns - 1, rows);
  const vertices = geometry.attributes.position;
  const colors = new BufferAttribute(new Float32Array(vertices.count * 4).fill(1), 4);
  geometry.setAttribute('color', colors);
  const mesh = new Mesh(geometry, new MeshBasicMaterial({
    color: '#392d25', vertexColors: true, transparent: true,
    side: DoubleSide, depthWrite: false,
  }));
  mesh.visible = false;
  mesh.frustumCulled = false;

  function draw(centers) {
    let raised = false;
    for (let row = 0; row <= rows; row++) {
      const p = centers[row];
      const before = centers[Math.max(0, row - 1)], after = centers[Math.min(rows, row + 1)];
      const dx = after.x - before.x, dy = after.y - before.y;
      const span = Math.hypot(dx, dy) || 1;
      const lift = Math.max(0, p.z - paperHeight(p.x, p.y));
      const opacity = MathUtils.smoothstep(lift, 0.002, 0.095) * 0.21 / (1 + lift);
      for (let col = 0; col < columns; col++) {
        const spread = (2 * col / (columns - 1) - 1) * (width * 0.55 + lift * 0.22);
        // Project away from the window, which sits above and left of the book.
        const x = p.x + 0.48 * lift - dy / span * spread;
        const y = p.y - 0.38 * lift + dx / span * spread;
        const i = row * columns + col;
        const margin = Math.min(pageWidth - Math.abs(x), -y, y + pageHeight);
        const alpha = opacity * softness[col] * MathUtils.smoothstep(margin, 0, width / 2);
        vertices.setXYZ(i, x, y, paperHeight(x, y) + 0.0004);
        colors.setW(i, alpha);
        if (alpha > 0.001) raised = true;
      }
    }
    vertices.needsUpdate = true;
    colors.needsUpdate = true;
    mesh.visible = raised;
  }

  return { mesh, draw };
}
