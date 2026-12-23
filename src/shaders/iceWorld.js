import * as THREE from 'three';

const MOUNTAIN_VERTEX = /* glsl */ `
  varying float vHeight;
  varying vec3 vNormal;

  void main() {
    vHeight = position.y;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MOUNTAIN_FRAGMENT = /* glsl */ `
  uniform vec3 uAuroraTint;
  varying float vHeight;
  varying vec3 vNormal;

  void main() {
    // 利落冷峻的暗夜雪山剪影 + 山脊淡淡月光霜雪
    float ridgeLight = clamp(dot(normalize(vNormal), normalize(vec3(0.3, 0.85, 0.45))), 0.0, 1.0);
    float snowMask = smoothstep(1.2, 4.2, vHeight) * smoothstep(0.38, 0.88, ridgeLight);

    vec3 rockCol = vec3(0.018, 0.036, 0.082);
    vec3 snowCol = mix(vec3(0.24, 0.42, 0.62), uAuroraTint, 0.16);

    vec3 col = mix(rockCol, snowCol, snowMask * 0.58);

    float baseMist = 1.0 - smoothstep(0.0, 1.15, vHeight);
    col = mix(col, vec3(0.025, 0.052, 0.115), baseMist * 0.82);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const ICE_LAKE_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ICE_LAKE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uRingColor;
  uniform vec3 uAuroraLow;
  uniform vec3 uAuroraHigh;
  uniform float uScatter;
  uniform float uLakeReveal;
  uniform vec4 uClickRipples[6];

  varying vec3 vWorldPos;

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

  void main() {
    vec2 p = vWorldPos.xz;
    float r = length(p);
    float angle = atan(p.y, p.x);

    // 深邃暗蓝冰镜湖面 + 极微弱的极光水面微光
    float iceTex = noise(p * 0.65) * 0.6 + noise(p * 2.2 + vec2(3.1, 1.7)) * 0.4;
    vec3 iceBase = vec3(0.011, 0.022, 0.056);
    vec3 auroraRef = mix(uAuroraLow, uAuroraHigh, smoothstep(-14.0, 14.0, p.x + sin(p.y * 0.25) * 4.0));
    iceBase += auroraRef * (0.024 + 0.020 * iceTex) * exp(-r * 0.05);

    // 克制的树底星辉光晕（随开场领航星唤醒渐亮）
    float centerGlow = exp(-r * r * 0.14) * mix(1.0, 0.35, uScatter) * uLakeReveal;
    vec3 glowAccum = uRingColor * centerGlow * 0.16;

    // 纤细锐利的银白同心水波光环（精准呼应原图底部星环涟漪）
    float ringFade = smoothstep(0.9, 2.1, r) * exp(-max(0.0, r - 2.4) * 0.21);
    float wavePhase = r * 2.65 - uTime * 0.58;
    float wave1 = pow(max(0.0, cos(wavePhase)), 46.0);
    float wave2 = pow(max(0.0, cos(r * 1.45 - uTime * 0.32 + 1.1)), 54.0);

    float arcMod = 0.42 + 0.58 * sin(angle * 3.0 + r * 0.6 - uTime * 0.4);
    float fineGlint = smoothstep(0.62, 0.96, noise(vec2(angle * 16.0, r * 3.8 - uTime * 0.28)));

    float rings = (wave1 * 0.52 + wave2 * 0.36) * ringFade * (0.45 + 0.55 * arcMod);
    rings += fineGlint * wave1 * ringFade * 0.44;

    // 四圈精致纤细外扩星环（宽窄递进、通透锐利）
    float r1 = exp(-pow((r - 3.35) * 16.0, 2.0)) * (0.48 + 0.52 * sin(angle * 2.0 + uTime * 0.45));
    float r2 = exp(-pow((r - 4.75) * 14.0, 2.0)) * (0.42 + 0.58 * cos(angle * 3.0 - uTime * 0.38));
    float r3 = exp(-pow((r - 6.35) * 12.0, 2.0)) * (0.36 + 0.64 * sin(angle * 2.0 - uTime * 0.30));
    float r4 = exp(-pow((r - 8.15) * 10.0, 2.0)) * (0.30 + 0.70 * cos(angle * 2.0 + uTime * 0.24));

    float totalRings = (rings + r1 * 0.46 + r2 * 0.34 + r3 * 0.22 + r4 * 0.13) * mix(1.0, 0.35, uScatter) * uLakeReveal;

    // 柔和冰面镜面微光（采用平滑笛卡尔坐标噪声，避免极坐标格点感）
    float iceSheen = smoothstep(0.55, 0.95, noise(p * 1.15 + vec2(uTime * 0.04, -uTime * 0.03)));
    totalRings += iceSheen * 0.065 * exp(-r * 0.14) * mix(1.0, 0.35, uScatter);

    glowAccum += mix(uRingColor, vec3(1.0), 0.42) * min(totalRings, 0.85);

    // 交互点击激起的扩散光波涟漪
    for (int i = 0; i < 6; i++) {
      vec4 cr = uClickRipples[i];
      if (cr.w > 0.5) {
        float age = uTime - cr.z;
        if (age > 0.0 && age < 3.2) {
          float dist = length(p - cr.xy);
          float radiusNow = age * 4.2;
          float band = exp(-pow((dist - radiusNow) * 7.5, 2.0));
          float trail = exp(-pow((dist - max(0.0, radiusNow - 0.55)) * 7.0, 2.0)) * 0.35;
          float env = 1.0 - age / 3.2;
          env *= env;
          vec3 rippleCol = mix(uAuroraLow, vec3(1.0), 0.55);
          glowAccum += rippleCol * (band + trail) * env * 0.88;
        }
      }
    }

    // 中央略半透明以隐约透出冰下镜像树影
    float alpha = mix(0.56, 0.98, smoothstep(2.0, 20.0, r));
    alpha = clamp(alpha + totalRings * 0.45, 0.0, 1.0);

    float edgeFade = 1.0 - smoothstep(34.0, 52.0, r);
    vec3 finalCol = mix(vec3(0.022, 0.044, 0.105), iceBase + glowAccum, edgeFade);

    gl_FragColor = vec4(finalCol, alpha);
  }
`;

function createMountainRingGeometry() {
  const radialSegs = 220;
  const heightSegs = 12;
  const innerR = 46;
  const outerR = 57;

  const positions = [];
  const indices = [];

  const getPeakHeight = (angle) => {
    const backFocus = 1.0 - 0.38 * Math.exp(-Math.pow(Math.sin(angle), 2.0) * 5.5);
    const n1 = Math.abs(Math.sin(angle * 4.0 + 0.4)) * 2.4;
    const n2 = Math.abs(Math.cos(angle * 9.0 - 1.1)) * 1.35;
    const n3 = Math.abs(Math.sin(angle * 19.0 + 2.2)) * 0.65;
    const n4 = Math.abs(Math.cos(angle * 31.0 - 0.6)) * 0.25;
    return (0.75 + n1 + n2 + n3 + n4) * backFocus;
  };

  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs;
    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const angle = u * Math.PI * 2;
      const maxH = getPeakHeight(angle);

      const radius = THREE.MathUtils.lerp(innerR, outerR, Math.pow(v, 0.85));
      const y = v * maxH * (1.0 - 0.1 * Math.sin(u * 60.0 + v * 5.0));

      const x = Math.sin(angle) * radius;
      const z = -Math.cos(angle) * radius;
      positions.push(x, y - 0.25, z);
    }
  }

  const rowLen = radialSegs + 1;
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * rowLen + ix;
      const b = a + 1;
      const c = a + rowLen;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createIceWorld(palette) {
  const group = new THREE.Group();

  const mountainMat = new THREE.ShaderMaterial({
    vertexShader: MOUNTAIN_VERTEX,
    fragmentShader: MOUNTAIN_FRAGMENT,
    uniforms: {
      uAuroraTint: { value: new THREE.Color(palette.auroraLow) },
    },
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(createMountainRingGeometry(), mountainMat));

  const clickRipples = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -100, 0));
  let rippleCursor = 0;

  const lakeUniforms = {
    uTime: { value: 0 },
    uRingColor: { value: new THREE.Color(palette.treeEdge) },
    uAuroraLow: { value: new THREE.Color(palette.auroraLow) },
    uAuroraHigh: { value: new THREE.Color(palette.auroraHigh) },
    uScatter: { value: 0 },
    uLakeReveal: { value: 0 },
    uClickRipples: { value: clickRipples },
  };

  const lakeGeo = new THREE.CircleGeometry(52, 128);
  lakeGeo.rotateX(-Math.PI / 2);

  const lakeMat = new THREE.ShaderMaterial({
    vertexShader: ICE_LAKE_VERTEX,
    fragmentShader: ICE_LAKE_FRAGMENT,
    uniforms: lakeUniforms,
    transparent: true,
    depthWrite: false,
  });

  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.position.y = 0.0;
  lakeMesh.renderOrder = 2;
  group.add(lakeMesh);

  return {
    group,
    lakeMesh,
    triggerRipple(x, z, time) {
      clickRipples[rippleCursor].set(x, z, time, 1.0);
      rippleCursor = (rippleCursor + 1) % clickRipples.length;
    },
    update(time, scatterValue, lakeReveal = 1.0) {
      lakeUniforms.uTime.value = time;
      lakeUniforms.uScatter.value = scatterValue;
      lakeUniforms.uLakeReveal.value = lakeReveal;
    },
    setPalette(nextPalette) {
      mountainMat.uniforms.uAuroraTint.value.set(nextPalette.auroraLow);
      lakeUniforms.uRingColor.value.set(nextPalette.treeEdge);
      lakeUniforms.uAuroraLow.value.set(nextPalette.auroraLow);
      lakeUniforms.uAuroraHigh.value.set(nextPalette.auroraHigh);
    },
  };
}
