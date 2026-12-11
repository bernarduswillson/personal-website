import { CubicBezierCurve, Float32BufferAttribute, MathUtils, Mesh, PlaneGeometry, Vector2 } from 'three';

// Sweep the jacket's rounded cross-section between the two board shoulders.
export function makeCaseBinding(material, height, thickness, boardZ, pivotZ, shoulder) {
  const radius = 0.018;
  const halfY = height / 2;
  const halfD = thickness / 2;
  const rim = [];
  for (let corner = 0; corner < 4; corner++) {
    const y = corner === 0 || corner === 3 ? halfY - radius : radius - halfY;
    const d = corner < 2 ? halfD - radius : radius - halfD;
    for (let i = 0; i <= 4; i++) {
      const a = (corner + i / 4) * Math.PI / 2;
      const ny = Math.cos(a);
      const nd = Math.sin(a);
      rim.push({ y: y + radius * ny, depth: d + radius * nd, ny, nd });
    }
  }
  rim.push(rim[0]);

  const steps = 64;
  const geometry = new PlaneGeometry(1, 1, steps, rim.length - 1);
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  // A little occlusion inside the pressed hinge fades into the unmarked cover stock.
  const shades = [];
  for (const { nd } of rim) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const crease = MathUtils.smoothstep(t, 0.78, 0.91) * (1 - MathUtils.smoothstep(t, 0.91, 1));
      const shade = 1 - 0.14 * crease * Math.max(0, nd);
      shades.push(shade, shade, shade);
    }
  }
  geometry.setAttribute('color', new Float32BufferAttribute(shades, 3));
  const jacket = material.clone();
  jacket.vertexColors = true;
  const mesh = new Mesh(geometry, jacket);
  const curve = new CubicBezierCurve(
    new Vector2(shoulder, -boardZ), new Vector2(),
    new Vector2(), new Vector2(),
  );
  const centers = Array.from({ length: steps + 1 }, () => new Vector2());
  const tangent = new Vector2();
  const shadingTangent = new Vector2();
  const frontOffset = boardZ - pivotZ;
  function setAngle(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const laidFlat = MathUtils.smoothstep(angle, Math.PI / 2, Math.PI);
    const handle = MathUtils.lerp(2 * shoulder, 2 * shoulder / 3, laidFlat);
    // Endpoints and tangents stay attached to the boards as the front rotates.
    curve.v1.set(shoulder - handle, -boardZ);
    curve.v3.set(shoulder * c - frontOffset * s, pivotZ + shoulder * s + frontOffset * c);
    curve.v2.set(curve.v3.x - handle * c, curve.v3.y - handle * s);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const center = curve.getPoint(t, centers[i]);
      // Concentrate the change in board height at the fold, leaving both shoulders level.
      const foldHeight = MathUtils.lerp(curve.v0.y, curve.v3.y, MathUtils.smoothstep(t, 0.36, 0.64));
      center.y = MathUtils.lerp(center.y, foldHeight, laidFlat);
    }
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const center = centers[i];
      if (i === 0) tangent.set(-1, 0);
      else if (i === steps) tangent.set(c, s);
      else tangent.subVectors(centers[i + 1], centers[i - 1]).normalize();
      // The open jacket stacks its layers in depth at the same x as the paper fold.
      const depthX = MathUtils.lerp(-tangent.y, -s * t, laidFlat);
      const depthZ = MathUtils.lerp(tangent.x, MathUtils.lerp(-1, c, t), laidFlat);
      // The tucked layers sit at different depths. Light the visible lining as a shallow crease.
      const tilt = (Math.PI - angle) * t;
      shadingTangent.set(-Math.cos(tilt), Math.sin(tilt) + 0.25 * Math.sin(Math.PI * t) ** 2).normalize();
      shadingTangent.lerp(tangent, 1 - laidFlat).normalize();
      for (let j = 0; j < rim.length; j++) {
        const { y, depth, ny, nd } = rim[j];
        const index = j * (steps + 1) + i;
        positions.setXYZ(index, center.x + depthX * depth, y, center.y + depthZ * depth);
        normals.setXYZ(index, -shadingTangent.y * nd, ny, shadingTangent.x * nd);
      }
    }
    positions.needsUpdate = true;
    normals.needsUpdate = true;
    geometry.computeBoundingSphere();
  }
  setAngle(0);
  return { mesh, setAngle };
}
