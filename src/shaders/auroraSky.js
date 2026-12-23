import * as THREE from 'three';

const SKY_VERTEX = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uAuroraA;
  uniform vec3 uAuroraB;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec3 d = normalize(vWorldDir);
    float h = clamp(d.y, -0.2, 1.0);

    // 深邃极夜暗蓝星空（为前景银白圣诞树提供高对比暗背景）
    vec3 horizonCol = vec3(0.032, 0.058, 0.135);
    vec3 midSkyCol  = vec3(0.011, 0.020, 0.062);
    vec3 zenithCol  = vec3(0.005, 0.008, 0.026);

    vec3 col = mix(horizonCol, midSkyCol, smoothstep(-0.02, 0.24, h));
    col = mix(col, zenithCol, smoothstep(0.22, 0.78, h));

    // 高空微弱极光紫蓝底色晕染（严格停留在高空 h > 0.20）
    float az = atan(d.x, -d.z);
    float band1 = sin(az * 2.2 + uTime * 0.06) * 0.08 + 0.34;
    float glow1 = exp(-pow((h - band1) * 7.5, 2.0));
    float n1 = noise(vec2(az * 4.2 + uTime * 0.05, h * 4.5));

    vec3 skyAurora = mix(uAuroraA, uAuroraB, smoothstep(0.22, 0.48, h));
    col += skyAurora * glow1 * (0.06 + 0.11 * n1) * smoothstep(0.16, 0.30, h);

    // 地平线一丝极淡的冰蓝色寒雾
    float horizonMist = exp(-pow(abs(h - 0.005) * 20.0, 2.0));
    col += vec3(0.075, 0.135, 0.245) * horizonMist * 0.32;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const AURORA_CURTAIN_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // 极光带丝绸般缓慢翻涌
    float w1 = sin(uv.x * 8.0 + uTime * 0.22 + uPhase) * 2.6;
    float w2 = cos(uv.x * 14.5 - uTime * 0.16 + uPhase * 1.6) * 1.15;
    float lift = sin(uv.x * 5.0 + uTime * 0.11 + uPhase) * 1.3;

    pos.z += (w1 + w2) * (0.35 + uv.y * 0.75);
    pos.y += lift * (0.35 + uv.y * 0.65);
    vWave = (w1 + w2) * 0.14;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const AURORA_CURTAIN_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uOpacity;
  uniform vec3 uColorLow;
  uniform vec3 uColorMid;
  uniform vec3 uColorHigh;

  varying vec2 vUv;
  varying float vWave;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec2(11.3, 6.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float drift = uTime * 0.055 + uPhase;
    // 垂帘光柱细节 + 弯曲丝带主轮廓
    float ribbonShift = fbm(vec2(vUv.x * 3.4 + drift, vUv.y * 0.9)) * 0.36;
    float yLocal = vUv.y - ribbonShift * 0.45;

    float rayCoord = vUv.x * 16.0 + fbm(vec2(vUv.x * 4.2 + drift, vUv.y * 1.1)) * 2.4;
    float rays = fbm(vec2(rayCoord, vUv.y * 1.4 - uTime * 0.04));
    float fineStreaks = noise(vec2(vUv.x * 44.0 + drift * 1.8, vUv.y * 1.8));
    float curtain = smoothstep(0.32, 0.86, rays * 0.76 + fineStreaks * 0.34);

    // 清晰明亮的翠绿底边 -> 向上延展的紫红光帘
    float bottomEdge = smoothstep(0.02, 0.16, yLocal);
    float topFade = 1.0 - smoothstep(0.36, 0.92, yLocal);
    float brightRim = exp(-pow((yLocal - 0.14) * 11.0, 2.0));

    // 两端自然消融
    float horizFade = smoothstep(0.0, 0.20, vUv.x) * (1.0 - smoothstep(0.80, 1.0, vUv.x));

    vec3 col = mix(uColorLow, uColorMid, smoothstep(0.10, 0.36, yLocal));
    col = mix(col, uColorHigh, smoothstep(0.26, 0.68, yLocal + vWave * 0.22));

    float alpha = (curtain * 0.62 + brightRim * 0.55) * bottomEdge * topFade * horizFade * uOpacity;
    col *= (0.95 + brightRim * 0.55);

    gl_FragColor = vec4(col, alpha);
  }
`;

const STARFIELD_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vTwinkle;
  varying vec3 vColor;

  void main() {
    vColor = aColor;
    vTwinkle = 0.48 + 0.52 * sin(uTime * (1.1 + aPhase * 0.5) + aPhase * 6.2831);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (72.0 / -mvPos.z), 1.0, 4.5);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STARFIELD_FRAGMENT = /* glsl */ `
  varying float vTwinkle;
  varying vec3 vColor;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 34.0);
    gl_FragColor = vec4(vColor, core * vTwinkle * 0.85);
  }
`;

function createCurvedAuroraRibbon({ radius, height, yBase, arcStart, arcEnd, waveAmp, waveFreq }) {
  const segX = 140;
  const segY = 24;
  const geo = new THREE.PlaneGeometry(1, height, segX, segY);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    const angle = THREE.MathUtils.lerp(arcStart, arcEnd, u);
    const radialFold = Math.sin(u * Math.PI * waveFreq) * waveAmp;
    const r = radius + radialFold + v * 4.0;

    const x = Math.sin(angle) * r;
    const z = -Math.cos(angle) * r;
    // 左右两端略高、中间稍有S形波浪，完美复刻截图高空双翼极光构图
    const archLift = Math.pow(Math.abs(u - 0.5) * 2.0, 1.4) * 2.8;
    const y = yBase + v * height + archLift + Math.sin(u * Math.PI * 2.5) * 1.4;
    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function createAuroraSky(palette) {
  const group = new THREE.Group();

  // 1. 深蓝极夜天空穹顶
  const skyUniforms = {
    uTime: { value: 0 },
    uAuroraA: { value: new THREE.Color(palette.auroraLow) },
    uAuroraB: { value: new THREE.Color(palette.auroraHigh) },
  };

  const skyMesh = new THREE.Mesh(
    new THREE.SphereGeometry(115, 48, 32),
    new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    })
  );
  group.add(skyMesh);

  // 2. 高空立体极光幕布（精确悬于夜空上三分之一处，绿底紫冠，与圣诞树上下呼应）
  const curtainConfigs = [
    {
      radius: 48,
      height: 14.5,
      yBase: 11.8,
      arcStart: -1.15,
      arcEnd: 1.15,
      waveAmp: 6.5,
      waveFreq: 2.3,
      phase: 0.4,
      opacity: 0.54,
    },
    {
      radius: 56,
      height: 16.5,
      yBase: 13.8,
      arcStart: -0.45,
      arcEnd: 1.38,
      waveAmp: 7.2,
      waveFreq: 2.6,
      phase: 2.1,
      opacity: 0.48,
    },
    {
      radius: 54,
      height: 13.5,
      yBase: 12.6,
      arcStart: -1.45,
      arcEnd: 0.25,
      waveAmp: 5.4,
      waveFreq: 2.0,
      phase: 4.3,
      opacity: 0.44,
    },
  ];

  const curtainMaterials = [];
  for (const cfg of curtainConfigs) {
    const geo = createCurvedAuroraRibbon(cfg);
    const mat = new THREE.ShaderMaterial({
      vertexShader: AURORA_CURTAIN_VERTEX,
      fragmentShader: AURORA_CURTAIN_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: cfg.phase },
        uOpacity: { value: cfg.opacity },
        uColorLow: { value: new THREE.Color(palette.auroraLow) },
        uColorMid: { value: new THREE.Color(palette.auroraMid) },
        uColorHigh: { value: new THREE.Color(palette.auroraHigh) },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    curtainMaterials.push(mat);
    group.add(new THREE.Mesh(geo, mat));
  }

  // 3. 锐利针尖远空繁星
  const starCount = 1500;
  const starPos = new Float32Array(starCount * 3);
  const starSize = new Float32Array(starCount);
  const starPhase = new Float32Array(starCount);
  const starColor = new Float32Array(starCount * 3);

  const tmpCol = new THREE.Color();
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.08 + Math.random() * 0.92);
    const r = 76 + Math.random() * 24;

    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi) + 1.0;
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    starSize[i] = 0.8 + Math.pow(Math.random(), 2.8) * 2.2;
    starPhase[i] = Math.random();

    const tint = Math.random();
    if (tint < 0.7) tmpCol.set('#eef7ff');
    else if (tint < 0.88) tmpCol.set('#96e2ff');
    else tmpCol.set('#d5bcff');

    starColor[i * 3] = tmpCol.r;
    starColor[i * 3 + 1] = tmpCol.g;
    starColor[i * 3 + 2] = tmpCol.b;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColor, 3));

  const starMat = new THREE.ShaderMaterial({
    vertexShader: STARFIELD_VERTEX,
    fragmentShader: STARFIELD_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  group.add(new THREE.Points(starGeo, starMat));

  return {
    group,
    update(time) {
      skyUniforms.uTime.value = time;
      starMat.uniforms.uTime.value = time;
      for (const m of curtainMaterials) {
        m.uniforms.uTime.value = time;
      }
    },
    setPalette(nextPalette) {
      skyUniforms.uAuroraA.value.set(nextPalette.auroraLow);
      skyUniforms.uAuroraB.value.set(nextPalette.auroraHigh);
      for (const m of curtainMaterials) {
        m.uniforms.uColorLow.value.set(nextPalette.auroraLow);
        m.uniforms.uColorMid.value.set(nextPalette.auroraMid);
        m.uniforms.uColorHigh.value.set(nextPalette.auroraHigh);
      }
    },
    setPixelRatio(pr) {
      starMat.uniforms.uPixelRatio.value = pr;
    },
  };
}
