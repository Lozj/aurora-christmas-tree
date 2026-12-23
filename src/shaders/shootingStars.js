import * as THREE from 'three';

// 极光夜空随机与互动许愿流星系统（带渐变炽白星头与冰蓝拖尾）

const METEOR_VERTEX = /* glsl */ `
  attribute float aT;
  varying float vT;
  void main() {
    vT = aT;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const METEOR_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uColor;
  varying float vT;

  void main() {
    if (uOpacity <= 0.005) discard;
    // aT = 0 为流星头部，aT = 1 为尾端渐隐
    float tail = pow(max(0.0, 1.0 - vT), 2.4);
    vec3 col = mix(uColor, vec3(1.0), pow(max(0.0, 1.0 - vT), 4.0));
    gl_FragColor = vec4(col * 1.25, tail * uOpacity);
  }
`;

export function createShootingStars(palette) {
  const group = new THREE.Group();
  const poolSize = 4;
  const segs = 28;
  const meteors = [];

  for (let i = 0; i < poolSize; i++) {
    const positions = new Float32Array(segs * 3);
    const tAttr = new Float32Array(segs);
    for (let j = 0; j < segs; j++) tAttr[j] = j / (segs - 1);

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('aT', new THREE.BufferAttribute(tAttr, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: METEOR_VERTEX,
      fragmentShader: METEOR_FRAGMENT,
      uniforms: {
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color(palette.ribbonGlow) },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    line.renderOrder = 3;
    group.add(line);

    meteors.push({
      active: false,
      age: 0,
      life: 1.2,
      start: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      tailLen: 6.5,
      posAttr,
      positions,
      mat,
    });
  }

  let cursor = 0;
  let nextAutoTime = 16.0;

  function launch(bright = false) {
    const m = meteors[cursor];
    cursor = (cursor + 1) % poolSize;

    const fromRight = Math.random() < 0.65;
    const startX = fromRight ? 10 + Math.random() * 14 : -10 - Math.random() * 14;
    const startY = 12.5 + Math.random() * 6.0;
    const startZ = -26 - Math.random() * 12;

    const dirX = fromRight ? -(16 + Math.random() * 8) : (16 + Math.random() * 8);
    const dirY = -(5.5 + Math.random() * 4.5);
    const dirZ = (Math.random() - 0.5) * 4.0;

    m.active = true;
    m.age = 0;
    m.life = bright ? 1.35 : 1.05 + Math.random() * 0.4;
    m.start.set(startX, startY, startZ);
    m.vel.set(dirX, dirY, dirZ);
    m.tailLen = bright ? 8.2 : 5.8;
  }

  return {
    group,
    launch,
    update(time, dt, allowAuto = true) {
      if (allowAuto && time > nextAutoTime) {
        launch(false);
        nextAutoTime = time + 8.5 + Math.random() * 7.5;
      }

      for (const m of meteors) {
        if (!m.active) continue;
        m.age += dt;
        if (m.age >= m.life) {
          m.active = false;
          m.mat.uniforms.uOpacity.value = 0;
          continue;
        }
        const u = m.age / m.life;
        const headX = m.start.x + m.vel.x * m.age;
        const headY = m.start.y + m.vel.y * m.age;
        const headZ = m.start.z + m.vel.z * m.age;

        const dir = m.vel.clone().normalize();
        const currTail = m.tailLen * Math.sin(u * Math.PI);

        for (let j = 0; j < segs; j++) {
          const frac = j / (segs - 1);
          const dist = frac * currTail;
          m.positions[j * 3] = headX - dir.x * dist;
          m.positions[j * 3 + 1] = headY - dir.y * dist;
          m.positions[j * 3 + 2] = headZ - dir.z * dist;
        }
        m.posAttr.needsUpdate = true;
        m.mat.uniforms.uOpacity.value = Math.sin(u * Math.PI) * 0.95;
      }
    },
    setPalette(nextPalette) {
      for (const m of meteors) {
        m.mat.uniforms.uColor.value.set(nextPalette.ribbonGlow);
      }
    },
  };
}
