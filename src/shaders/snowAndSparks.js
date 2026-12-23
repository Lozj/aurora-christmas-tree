import * as THREE from 'three';

const SNOW_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aSpeed;
  attribute float aPhase;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float heightSpan = 22.0;

    float y = mod(pos.y - uTime * aSpeed, heightSpan) - 0.5;
    float driftX = sin(uTime * 0.42 + aPhase * 6.2831 + y * 0.3) * 0.75;
    float driftZ = cos(uTime * 0.34 + aPhase * 9.42 + y * 0.25) * 0.65;

    pos.x += driftX;
    pos.y = y;
    pos.z += driftZ;

    float verticalFade = smoothstep(-0.5, 1.4, y) * (1.0 - smoothstep(18.5, 21.5, y));
    vAlpha = (0.32 + 0.34 * sin(uTime * 1.4 + aPhase * 12.0) * 0.5 + 0.18) * verticalFade;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (78.0 / max(2.0, -mvPos.z)), 1.0, 9.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SNOW_FRAGMENT = /* glsl */ `
  uniform float uSnowOpacity;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float soft = pow(1.0 - d * 2.0, 2.5);
    gl_FragColor = vec4(0.86, 0.95, 1.0, soft * vAlpha * 0.55 * uSnowOpacity);
  }
`;

const SPARK_VERTEX = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    vAlpha = aAlpha;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (95.0 / max(1.8, -mvPos.z)), 1.0, 14.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SPARK_FRAGMENT = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 36.0);
    float crossH = exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 5.0);
    float crossV = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 5.0);
    float intensity = core + (crossH + crossV) * 0.42;
    vec3 col = mix(uColorB, mix(uColorA, vec3(1.0), 0.55), core);

    gl_FragColor = vec4(col, intensity * vAlpha * 0.85);
  }
`;

export function createSnowAndSparks(palette) {
  const group = new THREE.Group();
  const pr = Math.min(window.devicePixelRatio, 2);

  const snowCount = 1900;
  const sPos = new Float32Array(snowCount * 3);
  const sSize = new Float32Array(snowCount);
  const sSpeed = new Float32Array(snowCount);
  const sPhase = new Float32Array(snowCount);

  for (let i = 0; i < snowCount; i++) {
    const r = Math.sqrt(Math.random()) * 28.0;
    const angle = Math.random() * Math.PI * 2;
    sPos[i * 3] = Math.cos(angle) * r;
    sPos[i * 3 + 1] = Math.random() * 22.0;
    sPos[i * 3 + 2] = Math.sin(angle) * r;

    sSize[i] = 0.45 + Math.pow(Math.random(), 2.4) * 1.25;
    sSpeed[i] = 0.45 + Math.random() * 0.82;
    sPhase[i] = Math.random();
  }

  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  snowGeo.setAttribute('aSpeed', new THREE.BufferAttribute(sSpeed, 1));
  snowGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhase, 1));

  const snowMat = new THREE.ShaderMaterial({
    vertexShader: SNOW_VERTEX,
    fragmentShader: SNOW_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pr },
      uSnowOpacity: { value: 0.25 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.renderOrder = 6;
  group.add(snowPoints);

  const maxSparks = 540;
  const sparkPos = new Float32Array(maxSparks * 3);
  const sparkAlpha = new Float32Array(maxSparks);
  const sparkSize = new Float32Array(maxSparks);
  const sparks = Array.from({ length: maxSparks }, () => ({
    alive: false,
    age: 0,
    life: 2.2,
    vx: 0,
    vy: 0,
    vz: 0,
    swirl: 0,
  }));
  let sparkCursor = 0;

  const sparkGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(sparkPos, 3);
  const alphaAttr = new THREE.BufferAttribute(sparkAlpha, 1);
  const sizeAttr = new THREE.BufferAttribute(sparkSize, 1);
  sparkGeo.setAttribute('position', posAttr);
  sparkGeo.setAttribute('aAlpha', alphaAttr);
  sparkGeo.setAttribute('aSize', sizeAttr);

  const sparkMat = new THREE.ShaderMaterial({
    vertexShader: SPARK_VERTEX,
    fragmentShader: SPARK_FRAGMENT,
    uniforms: {
      uPixelRatio: { value: pr },
      uColorA: { value: new THREE.Color(palette.ribbonGlow) },
      uColorB: { value: new THREE.Color(palette.auroraLow) },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  sparkPoints.renderOrder = 7;
  group.add(sparkPoints);

  function spawnBurst(origin, count = 85) {
    for (let i = 0; i < count; i++) {
      const idx = sparkCursor;
      sparkCursor = (sparkCursor + 1) % maxSparks;
      const sp = sparks[idx];

      const angle = Math.random() * Math.PI * 2;
      const speed = 0.5 + Math.random() * 2.1;
      sp.alive = true;
      sp.age = 0;
      sp.life = 1.6 + Math.random() * 1.6;
      sp.vx = Math.cos(angle) * speed;
      sp.vy = 1.2 + Math.random() * 2.6;
      sp.vz = Math.sin(angle) * speed;
      sp.swirl = (Math.random() - 0.5) * 2.6;

      sparkPos[idx * 3] = origin.x + (Math.random() - 0.5) * 0.25;
      sparkPos[idx * 3 + 1] = origin.y + (Math.random() - 0.5) * 0.25;
      sparkPos[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.25;
      sparkAlpha[idx] = 1.0;
      sparkSize[idx] = 0.8 + Math.random() * 1.4;
    }
    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
  }

  return {
    group,
    spawnBurst,
    update(time, dt, snowOpacity = 1.0) {
      snowMat.uniforms.uTime.value = time;
      snowMat.uniforms.uSnowOpacity.value = snowOpacity;

      let dirty = false;
      for (let i = 0; i < maxSparks; i++) {
        const sp = sparks[i];
        if (!sp.alive) continue;
        dirty = true;
        sp.age += dt;
        if (sp.age >= sp.life) {
          sp.alive = false;
          sparkAlpha[i] = 0.0;
          continue;
        }
        const t = sp.age / sp.life;
        const drag = Math.pow(0.28, dt);
        sp.vx *= drag;
        sp.vz *= drag;

        const i3 = i * 3;
        sparkPos[i3] += (sp.vx + Math.sin(time * 3.0 + i) * 0.35 * sp.swirl) * dt;
        sparkPos[i3 + 1] += sp.vy * (1.0 - t * 0.45) * dt;
        sparkPos[i3 + 2] += (sp.vz + Math.cos(time * 3.0 + i) * 0.35 * sp.swirl) * dt;
        sparkAlpha[i] = Math.sin(t * Math.PI) * (1.0 - t * 0.35);
      }

      if (dirty) {
        posAttr.needsUpdate = true;
        alphaAttr.needsUpdate = true;
      }
    },
    setPalette(nextPalette) {
      sparkMat.uniforms.uColorA.value.set(nextPalette.ribbonGlow);
      sparkMat.uniforms.uColorB.value.set(nextPalette.auroraLow);
    },
    setPixelRatio(prValue) {
      snowMat.uniforms.uPixelRatio.value = prValue;
      sparkMat.uniforms.uPixelRatio.value = prValue;
    },
  };
}
