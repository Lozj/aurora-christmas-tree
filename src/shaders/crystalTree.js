import * as THREE from 'three';

export const TREE_BASE_Y = 0.35;
export const TREE_HEIGHT = 8.05;
export const TREE_BASE_RADIUS = 2.62;
export const TREE_TOP_Y = TREE_BASE_Y + TREE_HEIGHT + 0.14;

// 树体分层松枝轮廓
function getTreeProfileRadius(t, angle) {
  const cone = TREE_BASE_RADIUS * Math.pow(Math.max(0.001, 1.0 - t), 1.05);
  const tiers = 9.0;
  const tierPos = (t * tiers) % 1.0;
  const boughFlare = 0.72 + 0.34 * Math.pow(1.0 - tierPos, 0.72);
  const branchLobe = 0.90 + 0.10 * Math.cos(angle * 7.0 + t * 14.0);
  return cone * boughFlare * branchLobe;
}

// 螺旋流光丝带 3D 参数方程（同时供开场领航星精准沿轨飞行）
export function getSpiralPoint(t, phaseOffset = 0.0, turns = 6.6) {
  const clampedT = Math.max(0.0, Math.min(1.0, t));
  const y = TREE_BASE_Y + 0.04 + clampedT * (TREE_HEIGHT - 0.1);
  const baseCone = TREE_BASE_RADIUS * Math.pow(Math.max(0.0, 1.0 - clampedT), 1.03);
  const bottomSkirt = 1.02 * Math.exp(-clampedT * 6.8);
  const radius = baseCone * 1.12 + bottomSkirt + 0.03;
  const theta = clampedT * Math.PI * 2 * turns + phaseOffset;
  return new THREE.Vector3(Math.cos(theta) * radius, y, Math.sin(theta) * radius);
}

// 离屏 Canvas 采样「田 向 聪」的高清笔画坐标，供 3D 星尘汇聚成字
function sampleChineseNamePoints(chars, textPointCount) {
  const canvas = document.createElement('canvas');
  canvas.width = 1120;
  canvas.height = 380;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 205px "Noto Serif SC", "Songti SC", "STSong", "Microsoft YaHei", "PingFang SC", serif';

  const arr = Array.from(chars);
  const spacing = 315;
  const startX = canvas.width * 0.5 - ((arr.length - 1) * spacing) * 0.5;
  arr.forEach((ch, idx) => {
    ctx.fillText(ch, startX + idx * spacing, canvas.height * 0.52);
  });

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const validPixels = [];
  const step = 2;
  for (let y = 0; y < canvas.height; y += step) {
    for (let x = 0; x < canvas.width; x += step) {
      const alpha = img[(y * canvas.width + x) * 4 + 3];
      if (alpha > 115) {
        validPixels.push([x, y]);
      }
    }
  }

  const results = [];
  const scaleX = 11.4 / canvas.width;
  const scaleY = 3.85 / canvas.height;

  for (let i = 0; i < textPointCount; i++) {
    if (validPixels.length > 0) {
      const pick = validPixels[Math.floor(Math.random() * validPixels.length)];
      const wx = (pick[0] - canvas.width * 0.5) * scaleX + (Math.random() - 0.5) * 0.032;
      const wy = 4.65 - (pick[1] - canvas.height * 0.5) * scaleY + (Math.random() - 0.5) * 0.032;
      const wz = (Math.random() - 0.5) * 0.30;
      results.push([wx, wy, wz]);
    } else {
      results.push([(Math.random() - 0.5) * 6, 4.5 + (Math.random() - 0.5) * 2, 0]);
    }
  }
  return results;
}

// 采样悬浮于姓名上方的小型立体冰晶爱心坐标
function sampleTinyHeartPoint() {
  const t = Math.random() * Math.PI * 2;
  const fill = 0.72 + 0.28 * Math.sqrt(Math.random());
  const hx = 16 * Math.pow(Math.sin(t), 3);
  const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [
    hx * 0.030 * fill,
    7.15 + hy * 0.030 * fill,
    (Math.random() - 0.5) * 0.18,
  ];
}

// ---------- Shader: 支持成树生长(uBuild)、星河炸散(uScatter)、聚字田向聪(uNameMorph)的三态星尘粒子 ----------
const FOLIAGE_VERTEX = /* glsl */ `
  attribute vec3 aScatterPos;
  attribute vec3 aNamePos;
  attribute float aNameRole;   // 1.0: 文字/心形主体, 0.0: 外围星环晕染
  attribute float aHeightNorm; // 0..1 用于开场随领航星逐层织树
  attribute float aSize;
  attribute float aPhase;
  attribute float aKind;       // 0: 松枝星尘, 1: 螺旋星屑, 2: 钻石十字星芒
  attribute float aColorMix;

  uniform float uTime;
  uniform float uBuild;
  uniform float uScatter;
  uniform float uNameMorph;
  uniform float uPixelRatio;
  uniform float uPulseTime;
  uniform float uCascadeTime;
  uniform vec3 uColorCore;
  uniform vec3 uColorEdge;
  uniform vec3 uColorAccent;
  uniform float uIsReflection;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;
  varying float vTwinkle;

  void main() {
    // 1. 开场逐层织树进度（由底部螺旋向上唤醒凝结）
    float buildWindow = smoothstep(aHeightNorm - 0.075, aHeightNorm + 0.055, uBuild);
    float birthFlash = smoothstep(aHeightNorm - 0.08, aHeightNorm, uBuild) *
                       (1.0 - smoothstep(aHeightNorm, aHeightNorm + 0.11, uBuild));

    // 凝结前粒子从更紧、略低的螺旋涡流中升腾归位
    vec3 treePos = position;
    float riseOffset = (1.0 - buildWindow);
    float birthSpin = riseOffset * 2.4;
    float bcs = cos(birthSpin);
    float bsn = sin(birthSpin);
    treePos.xz = mat2(bcs, -bsn, bsn, bcs) * (treePos.xz * (0.45 + 0.55 * buildWindow));
    treePos.y -= riseOffset * 1.15;

    // 2. 漫天星河炸散插值
    float scatterLocal = smoothstep(0.0, 1.0, clamp(uScatter * 1.28 - aPhase * 0.28, 0.0, 1.0));
    float scatterEase = scatterLocal * scatterLocal * (3.0 - 2.0 * scatterLocal);

    vec3 pos = mix(treePos, aScatterPos, scatterEase);
    float midSwirl = sin(scatterEase * 3.14159) * 1.35;
    float swirlAngle = scatterEase * (1.8 + aPhase * 2.4);
    vec2 rotXZ = mat2(cos(swirlAngle), -sin(swirlAngle), sin(swirlAngle), cos(swirlAngle)) * pos.xz;
    pos.xz = mix(pos.xz, rotXZ, midSwirl * 0.45);

    // 3. 终极彩蛋：星尘流转汇聚为 3D「田向聪」+ 顶部星心
    float nameLocal = smoothstep(0.0, 1.0, clamp(uNameMorph * 1.26 - aPhase * 0.26, 0.0, 1.0));
    float nameEase = nameLocal * nameLocal * (3.0 - 2.0 * nameLocal);

    vec3 nameTarget = aNamePos;
    // 文字形态下保持极轻柔悬浮呼吸
    if (aNameRole < 0.5) {
      float orbitA = uTime * 0.18;
      nameTarget.xz = mat2(cos(orbitA), -sin(orbitA), sin(orbitA), cos(orbitA)) * nameTarget.xz;
    } else {
      nameTarget.y += sin(uTime * 1.4 + nameTarget.x * 0.45) * 0.045;
    }

    vec3 preNamePos = pos;
    pos = mix(preNamePos, nameTarget, nameEase);
    // 聚字过渡途中的星尘优雅弧线卷动
    float nameArc = sin(nameEase * 3.14159);
    pos.z += nameArc * (aPhase - 0.5) * 4.2;
    pos.y += nameArc * sin(aPhase * 6.2831) * 1.1;

    // 常规态轻盈微风呼吸（聚字主体笔画保持清晰稳定）
    float breathAmp = mix(0.018, 0.004, nameEase * aNameRole);
    pos.x += sin(uTime * 1.25 + aPhase * 6.2831 + position.y * 0.8) * breathAmp;
    pos.z += cos(uTime * 1.05 + aPhase * 6.2831) * breathAmp;

    // 冰湖镜像倒影
    float reflFade = 1.0;
    if (uIsReflection > 0.5) {
      pos.y = -pos.y * 0.72 - 0.06;
      pos.x += sin(uTime * 1.8 + pos.y * 2.6) * 0.05;
      reflFade = exp(pos.y * 0.45) * 0.24 * (1.0 - nameEase * 0.65);
    }

    // 脉冲光波 A：点击由下而上扫过全树
    float pulseAge = uTime - uPulseTime;
    float pulseBoost = 0.0;
    if (pulseAge > 0.0 && pulseAge < 2.2) {
      float waveY = pulseAge * 5.6;
      pulseBoost = exp(-pow((position.y - waveY) * 1.5, 2.0)) * (1.0 - pulseAge / 2.2);
    }

    // 脉冲光波 B：第四幕树顶加冕由上而下倾泻的瀑布星辉
    float cascadeAge = uTime - uCascadeTime;
    float cascadeBoost = 0.0;
    if (cascadeAge > 0.0 && cascadeAge < 2.4) {
      float waveDownY = 8.6 - cascadeAge * 5.2;
      cascadeBoost = exp(-pow((position.y - waveDownY) * 1.3, 2.0)) * (1.0 - cascadeAge / 2.4);
    }

    float totalBoost = max(pulseBoost, cascadeBoost) + birthFlash * 0.75;

    // 颜色分层
    vec3 col = mix(uColorCore, uColorEdge, aColorMix);
    if (aColorMix > 0.78) {
      col = mix(col, uColorAccent, (aColorMix - 0.78) / 0.22);
    }
    // 聚字形态下文字主体呈纯净钻石银白带淡淡极光青晕
    vec3 nameCol = mix(vec3(0.95, 0.99, 1.0), uColorEdge, aColorMix * 0.35);
    col = mix(col, nameCol, nameEase * aNameRole);
    col = mix(col, vec3(1.0), clamp(totalBoost * 0.65 + (aKind > 1.5 ? 0.45 : 0.0), 0.0, 1.0));

    float twinkleSpeed = aKind > 1.5 ? 3.4 : 2.2;
    float twinkle = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * twinkleSpeed + aPhase * 25.13), 1.6);

    float baseAlpha = aKind > 1.5 ? 0.76 : (aKind > 0.5 ? 0.28 : 0.25);
    baseAlpha *= mix(1.0, 1.85, scatterEase);
    // 文字主体清晰明亮但不过曝，外围光环轻柔烘托
    float nameAlpha = aNameRole > 0.5 ? 0.34 : 0.14;
    baseAlpha = mix(baseAlpha, nameAlpha, nameEase);

    vColor = col;
    vKind = mix(aKind, aNameRole > 0.5 ? 0.0 : aKind, nameEase);
    vTwinkle = twinkle;
    vAlpha = (baseAlpha * (0.48 + 0.52 * twinkle) + totalBoost * 0.45) * buildWindow * reflFade;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float sizeFactor = aKind > 1.5 ? 92.0 : 58.0;
    float sizeScale = aSize * (1.0 + totalBoost * 0.52 + scatterEase * 0.32);
    sizeScale = mix(sizeScale, aNameRole > 0.5 ? 0.76 : 0.68, nameEase);
    gl_PointSize = clamp(sizeScale * uPixelRatio * (sizeFactor / max(1.8, -mvPos.z)), 1.0, 22.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FOLIAGE_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;
  varying float vTwinkle;

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 56.0);
    float halo = pow(max(0.0, 1.0 - d * 2.0), 3.4) * 0.20;
    float shape = core + halo;

    if (vKind > 1.5) {
      float crossH = exp(-abs(uv.y) * 34.0) * exp(-abs(uv.x) * 5.2);
      float crossV = exp(-abs(uv.x) * 34.0) * exp(-abs(uv.y) * 5.2);
      shape += (crossH + crossV) * (0.45 + 0.45 * vTwinkle);
    }

    gl_FragColor = vec4(vColor, shape * vAlpha);
  }
`;

// ---------- Shader: 随领航星实时生长的 3D 螺旋流光丝带 ----------
const RIBBON_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uScatter;
  uniform float uNameMorph;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float dissolve = max(uScatter, uNameMorph);
    float expand = dissolve * dissolve * 4.5;
    vec2 radial = normalize(pos.xz + vec2(0.0001));
    pos.xz += radial * expand * (0.5 + uv.x);
    pos.y += sin(uv.x * 16.0 + uTime) * dissolve * 1.4;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const RIBBON_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uBuild;
  uniform float uScatter;
  uniform float uNameMorph;
  uniform float uPulseTime;
  uniform float uCascadeTime;
  uniform float uOpacity;
  uniform vec3 uColorMain;
  uniform vec3 uColorGlow;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    // 动态织出裁剪：仅显示已飞过区间 vUv.x <= uBuild
    float buildMask = 1.0 - smoothstep(uBuild - 0.025, uBuild + 0.005, vUv.x);
    if (buildMask <= 0.004) discard;

    // 生长尖端炽亮织光点
    float tipGlow = exp(-pow((vUv.x - uBuild) * 24.0, 2.0)) * step(0.01, uBuild) * step(uBuild, 0.99);

    float flow1 = 0.60 + 0.40 * sin(vUv.x * 34.0 - uTime * 3.0);
    float flow2 = pow(max(0.0, sin(vUv.x * 12.0 - uTime * 1.7)), 8.0);
    float headFade = smoothstep(0.0, 0.035, vUv.x) * (1.0 - smoothstep(0.95, 1.0, vUv.x));

    float pulseAge = uTime - uPulseTime;
    float pulseBoost = 0.0;
    if (pulseAge > 0.0 && pulseAge < 2.2) {
      float tWave = pulseAge * 0.68;
      pulseBoost = exp(-pow((vUv.x - tWave) * 8.0, 2.0)) * (1.0 - pulseAge / 2.2);
    }

    float cascadeAge = uTime - uCascadeTime;
    float cascadeBoost = 0.0;
    if (cascadeAge > 0.0 && cascadeAge < 2.4) {
      float tDown = 1.0 - cascadeAge * 0.64;
      cascadeBoost = exp(-pow((vUv.x - tDown) * 7.5, 2.0)) * (1.0 - cascadeAge / 2.4);
    }

    float centerFocus = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.65);
    vec3 col = mix(uColorGlow, uColorMain, 0.62 + 0.38 * centerFocus);
    col *= (0.72 + 0.30 * flow1 + flow2 * 0.48 + max(pulseBoost, cascadeBoost) * 0.95 + tipGlow * 1.35);

    float dissolve = max(uScatter, uNameMorph);
    float dissolveFade = 1.0 - smoothstep(0.04, 0.56, dissolve);
    float alpha = headFade * buildMask * (0.42 + 0.58 * centerFocus) * uOpacity * dissolveFade;

    gl_FragColor = vec4(col, alpha);
  }
`;

// ---------- Shader: 树顶星芒光晕 ----------
const STAR_FLARE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mvCenter.xy += position.xy;
    gl_Position = projectionMatrix * mvCenter;
  }
`;

const STAR_FLARE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uReveal;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    if (uReveal <= 0.005) discard;
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    float breathe = 0.86 + 0.14 * sin(uTime * 2.4);

    float core = exp(-r * r * 36.0);
    float halo = exp(-r * 6.2) * 0.36;
    float rays4 = pow(abs(cos(angle * 2.0)), 28.0) * exp(-r * 4.2);
    float rays8 = pow(abs(cos(angle * 4.0 + 0.39)), 34.0) * exp(-r * 5.8) * 0.35;

    float intensity = (core * 0.95 + halo + (rays4 * 0.68 + rays8) * breathe) * uReveal;
    vec3 col = mix(uColor, vec3(1.0), clamp(core + rays4 * 0.45, 0.0, 1.0));

    gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 0.92));
  }
`;

function createTaperedSpiralTube(phaseOffset, turns, radiusBottom, radiusTop, tubularSegs = 440, radialSegs = 8) {
  const pts = [];
  for (let i = 0; i <= tubularSegs; i++) {
    pts.push(getSpiralPoint(i / tubularSegs, phaseOffset, turns));
  }

  const curve = new THREE.CatmullRomCurve3(pts);
  const frames = curve.computeFrenetFrames(tubularSegs, false);

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const vertex = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    const P = curve.getPointAt(u);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = THREE.MathUtils.lerp(radiusBottom, radiusTop, Math.pow(u, 0.68));

    for (let j = 0; j <= radialSegs; j++) {
      const v = (j / radialSegs) * Math.PI * 2;
      const sinV = Math.sin(v);
      const cosV = -Math.cos(v);

      normal.x = cosV * N.x + sinV * B.x;
      normal.y = cosV * N.y + sinV * B.y;
      normal.z = cosV * N.z + sinV * B.z;
      normal.normalize();

      vertex.x = P.x + r * normal.x;
      vertex.y = P.y + r * normal.y;
      vertex.z = P.z + r * normal.z;

      positions.push(vertex.x, vertex.y, vertex.z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(u, j / radialSegs);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createFacetedStarGeometry(outerR = 0.36, innerR = 0.155, depth = 0.11) {
  const vertices = [];
  const ring = [];

  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 + Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    ring.push(new THREE.Vector3(Math.cos(angle) * r, Math.sin(angle) * r, 0));
  }

  const frontTip = new THREE.Vector3(0, 0, depth);
  const backTip = new THREE.Vector3(0, 0, -depth);

  for (let i = 0; i < 10; i++) {
    const curr = ring[i];
    const next = ring[(i + 1) % 10];
    vertices.push(frontTip.x, frontTip.y, frontTip.z, curr.x, curr.y, curr.z, next.x, next.y, next.z);
    vertices.push(backTip.x, backTip.y, backTip.z, next.x, next.y, next.z, curr.x, curr.y, curr.z);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildFoliageParticleGeometry(foliageCount, spiralDustCount, glintCount, nameString) {
  const total = foliageCount + spiralDustCount + glintCount;
  const positions = new Float32Array(total * 3);
  const scatterPositions = new Float32Array(total * 3);
  const namePositions = new Float32Array(total * 3);
  const nameRoles = new Float32Array(total);
  const heightNorms = new Float32Array(total);
  const sizes = new Float32Array(total);
  const phases = new Float32Array(total);
  const kinds = new Float32Array(total);
  const colorMix = new Float32Array(total);

  // 为主树体预采样「田向聪」+ 小星心坐标
  const textQuota = nameString ? Math.floor(total * 0.62) : 0;
  const heartQuota = nameString ? Math.floor(total * 0.065) : 0;
  const textCoords = nameString ? sampleChineseNamePoints(nameString, textQuota) : [];

  // 打乱索引分配，让树体任意位置的粒子都能流转参与拼字，视觉过渡更梦幻
  const perm = new Uint32Array(total);
  for (let i = 0; i < total; i++) perm[i] = i;
  for (let i = total - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }

  let idx = 0;
  const writeParticle = (x, y, z, hNorm, size, kind, cMix) => {
    const i3 = idx * 3;
    positions[i3] = x;
    positions[i3 + 1] = y;
    positions[i3 + 2] = z;

    // 漫天星河坐标
    const arm = idx % 3;
    const armAngle = (arm * Math.PI * 2) / 3 + Math.pow(Math.random(), 0.75) * 4.8;
    const discR = 3.2 + Math.pow(Math.random(), 0.72) * 14.5;
    const spreadY = (Math.random() - 0.5) * (6.2 + discR * 0.28);

    scatterPositions[i3] = Math.cos(armAngle) * discR + (Math.random() - 0.5) * 2.2;
    scatterPositions[i3 + 1] = 4.4 + spreadY;
    scatterPositions[i3 + 2] = Math.sin(armAngle) * discR + (Math.random() - 0.5) * 2.2;

    // 姓名形态坐标（「田向聪」+ 顶部立体小星心 + 优雅椭圆星轨光环）
    const slot = perm[idx];
    if (slot < textQuota) {
      const pt = textCoords[slot];
      namePositions[i3] = pt[0];
      namePositions[i3 + 1] = pt[1];
      namePositions[i3 + 2] = pt[2];
      nameRoles[idx] = 1.0;
    } else if (slot < textQuota + heartQuota) {
      const pt = sampleTinyHeartPoint();
      namePositions[i3] = pt[0];
      namePositions[i3 + 1] = pt[1];
      namePositions[i3 + 2] = pt[2];
      nameRoles[idx] = 1.0;
    } else {
      const ringA = Math.random() * Math.PI * 2;
      const ringR = 6.9 + Math.pow(Math.random(), 0.8) * 4.8;
      namePositions[i3] = Math.cos(ringA) * ringR;
      namePositions[i3 + 1] = 4.5 + Math.sin(ringA * 2.0) * 1.45 + (Math.random() - 0.5) * 2.2;
      namePositions[i3 + 2] = Math.sin(ringA) * ringR * 0.65 - 1.5;
      nameRoles[idx] = 0.0;
    }

    heightNorms[idx] = Math.max(0.0, Math.min(1.0, hNorm));
    sizes[idx] = size;
    phases[idx] = Math.random();
    kinds[idx] = kind;
    colorMix[idx] = cMix;
    idx++;
  };

  // 1. 分层松枝星尘
  for (let i = 0; i < foliageCount; i++) {
    const t = 1.0 - Math.sqrt(Math.random());
    const angle = Math.random() * Math.PI * 2;
    const maxR = getTreeProfileRadius(t, angle);

    const radialRatio = Math.random() < 0.84
      ? 0.78 + 0.24 * Math.pow(Math.random(), 0.5)
      : 0.18 + 0.62 * Math.sqrt(Math.random());

    const r = maxR * radialRatio;
    const y = TREE_BASE_Y + t * TREE_HEIGHT + (Math.random() - 0.5) * 0.11;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;

    const size = 0.36 + Math.pow(Math.random(), 2.8) * 0.92;
    const cMix = Math.min(1.0, (1.0 - radialRatio) * 0.3 + Math.random() * 0.7);
    writeParticle(x, y, z, t, size, 0.0, cMix);
  }

  // 2. 螺旋丝带伴生星屑
  for (let i = 0; i < spiralDustCount; i++) {
    const t = Math.random();
    const isPrimary = i < spiralDustCount * 0.72;
    const basePt = getSpiralPoint(t, isPrimary ? 0.0 : Math.PI, isPrimary ? 6.6 : 5.6);

    const spread = (isPrimary ? 0.15 : 0.11) * (1.1 - t * 0.55);
    const ox = (Math.random() - 0.5) * 2.0 * spread;
    const oy = (Math.random() - 0.5) * 2.0 * spread * 0.75;
    const oz = (Math.random() - 0.5) * 2.0 * spread;

    const size = 0.42 + Math.pow(Math.random(), 2.4) * 0.96;
    writeParticle(basePt.x + ox, basePt.y + oy, basePt.z + oz, t, size, 1.0, Math.random() * 0.42);
  }

  // 3. 英雄钻石十字星芒节点
  for (let i = 0; i < glintCount; i++) {
    const onSpiral = i < glintCount * 0.5;
    let x;
    let y;
    let z;
    let hNorm;

    if (onSpiral) {
      hNorm = 0.03 + Math.random() * 0.93;
      const pt = getSpiralPoint(hNorm, Math.random() < 0.75 ? 0.0 : Math.PI, 6.6);
      x = pt.x + (Math.random() - 0.5) * 0.10;
      y = pt.y + (Math.random() - 0.5) * 0.10;
      z = pt.z + (Math.random() - 0.5) * 0.10;
    } else {
      hNorm = 0.04 + (1.0 - Math.sqrt(Math.random())) * 0.92;
      const angle = Math.random() * Math.PI * 2;
      const r = getTreeProfileRadius(hNorm, angle) * (0.90 + Math.random() * 0.14);
      x = Math.cos(angle) * r;
      y = TREE_BASE_Y + hNorm * TREE_HEIGHT;
      z = Math.sin(angle) * r;
    }

    const size = 1.15 + Math.random() * 1.15;
    writeParticle(x, y, z, hNorm, size, 2.0, Math.random() * 0.30);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aScatterPos', new THREE.BufferAttribute(scatterPositions, 3));
  geo.setAttribute('aNamePos', new THREE.BufferAttribute(namePositions, 3));
  geo.setAttribute('aNameRole', new THREE.BufferAttribute(nameRoles, 1));
  geo.setAttribute('aHeightNorm', new THREE.BufferAttribute(heightNorms, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
  geo.setAttribute('aColorMix', new THREE.BufferAttribute(colorMix, 1));
  return geo;
}

export function createCrystalTree(palette, dedicationName = '田向聪') {
  const group = new THREE.Group();
  const pr = Math.min(window.devicePixelRatio, 2);

  // 1. 精细星尘树体（支持聚拢、漫天星河、3D 星尘聚字「田向聪」）
  const mainGeo = buildFoliageParticleGeometry(19500, 5200, 260, dedicationName);
  const sharedParticleUniforms = {
    uTime: { value: 0 },
    uBuild: { value: 0 },
    uScatter: { value: 0 },
    uNameMorph: { value: 0 },
    uPixelRatio: { value: pr },
    uPulseTime: { value: -100 },
    uCascadeTime: { value: -100 },
    uColorCore: { value: new THREE.Color(palette.treeCore) },
    uColorEdge: { value: new THREE.Color(palette.treeEdge) },
    uColorAccent: { value: new THREE.Color(palette.treeAccent) },
    uIsReflection: { value: 0.0 },
  };

  const mainMat = new THREE.ShaderMaterial({
    vertexShader: FOLIAGE_VERTEX,
    fragmentShader: FOLIAGE_FRAGMENT,
    uniforms: sharedParticleUniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const mainPoints = new THREE.Points(mainGeo, mainMat);
  mainPoints.renderOrder = 3;
  group.add(mainPoints);

  // 2. 冰下微光镜像倒影
  const reflGeo = buildFoliageParticleGeometry(2600, 1100, 30, null);
  const reflUniforms = {
    ...THREE.UniformsUtils.clone(sharedParticleUniforms),
    uIsReflection: { value: 1.0 },
  };
  const reflMat = new THREE.ShaderMaterial({
    vertexShader: FOLIAGE_VERTEX,
    fragmentShader: FOLIAGE_FRAGMENT,
    uniforms: reflUniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const reflPoints = new THREE.Points(reflGeo, reflMat);
  reflPoints.renderOrder = 1;
  group.add(reflPoints);

  // 3. 双螺旋动态织光丝带
  const primaryRibbonGeo = createTaperedSpiralTube(0.0, 6.6, 0.022, 0.007, 440, 8);
  const primaryRibbonMat = new THREE.ShaderMaterial({
    vertexShader: RIBBON_VERTEX,
    fragmentShader: RIBBON_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uBuild: { value: 0 },
      uScatter: { value: 0 },
      uNameMorph: { value: 0 },
      uPulseTime: { value: -100 },
      uCascadeTime: { value: -100 },
      uOpacity: { value: 0.76 },
      uColorMain: { value: new THREE.Color('#ffffff') },
      uColorGlow: { value: new THREE.Color(palette.ribbonGlow) },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const primaryRibbon = new THREE.Mesh(primaryRibbonGeo, primaryRibbonMat);
  primaryRibbon.renderOrder = 4;
  group.add(primaryRibbon);

  const secondaryRibbonGeo = createTaperedSpiralTube(Math.PI, 5.6, 0.013, 0.0045, 360, 6);
  const secondaryRibbonMat = new THREE.ShaderMaterial({
    vertexShader: RIBBON_VERTEX,
    fragmentShader: RIBBON_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uBuild: { value: 0 },
      uScatter: { value: 0 },
      uNameMorph: { value: 0 },
      uPulseTime: { value: -100 },
      uCascadeTime: { value: -100 },
      uOpacity: { value: 0.36 },
      uColorMain: { value: new THREE.Color(palette.treeCore) },
      uColorGlow: { value: new THREE.Color(palette.treeEdge) },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const secondaryRibbon = new THREE.Mesh(secondaryRibbonGeo, secondaryRibbonMat);
  secondaryRibbon.renderOrder = 4;
  group.add(secondaryRibbon);

  // 4. 树顶 3D 刻面立体五角星 + 衍射星芒 + 专属点击彩蛋碰撞球
  const topperGroup = new THREE.Group();
  topperGroup.position.set(0, TREE_TOP_Y, 0);

  const starMeshMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#f7fcff'),
    transparent: true,
    opacity: 0.96,
  });
  const starGeo = createFacetedStarGeometry(0.36, 0.155, 0.11);
  const starMesh = new THREE.Mesh(starGeo, starMeshMat);
  const starMeshCross = new THREE.Mesh(starGeo, starMeshMat);
  starMeshCross.rotation.y = Math.PI * 0.5;
  starMesh.add(starMeshCross);
  topperGroup.add(starMesh);

  const starFlareMat = new THREE.ShaderMaterial({
    vertexShader: STAR_FLARE_VERTEX,
    fragmentShader: STAR_FLARE_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uColor: { value: new THREE.Color(palette.ribbonGlow) },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const starFlare = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), starFlareMat);
  starFlare.renderOrder = 5;
  topperGroup.add(starFlare);

  const starHitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.75, 12, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  topperGroup.add(starHitMesh);
  group.add(topperGroup);

  // 5. 树身射线碰撞体
  const hitConeGeo = new THREE.ConeGeometry(TREE_BASE_RADIUS * 1.12, TREE_HEIGHT + 0.5, 20);
  hitConeGeo.translate(0, TREE_BASE_Y + TREE_HEIGHT * 0.5, 0);
  const hitMesh = new THREE.Mesh(hitConeGeo, new THREE.MeshBasicMaterial({ visible: false }));
  group.add(hitMesh);

  let spinAngle = 0;

  return {
    group,
    hitMesh,
    starHitMesh,
    triggerPulse(time) {
      sharedParticleUniforms.uPulseTime.value = time;
      reflUniforms.uPulseTime.value = time;
      primaryRibbonMat.uniforms.uPulseTime.value = time;
      secondaryRibbonMat.uniforms.uPulseTime.value = time;
    },
    triggerCascade(time) {
      sharedParticleUniforms.uCascadeTime.value = time;
      reflUniforms.uCascadeTime.value = time;
      primaryRibbonMat.uniforms.uCascadeTime.value = time;
      secondaryRibbonMat.uniforms.uCascadeTime.value = time;
    },
    update(time, dt, { build = 1, scatter = 0, nameMorph = 0, topperReveal = 1 }) {
      sharedParticleUniforms.uTime.value = time;
      sharedParticleUniforms.uBuild.value = build;
      sharedParticleUniforms.uScatter.value = scatter;
      sharedParticleUniforms.uNameMorph.value = nameMorph;

      reflUniforms.uTime.value = time;
      reflUniforms.uBuild.value = build;
      reflUniforms.uScatter.value = scatter;
      reflUniforms.uNameMorph.value = nameMorph;

      primaryRibbonMat.uniforms.uTime.value = time;
      primaryRibbonMat.uniforms.uBuild.value = build;
      primaryRibbonMat.uniforms.uScatter.value = scatter;
      primaryRibbonMat.uniforms.uNameMorph.value = nameMorph;

      secondaryRibbonMat.uniforms.uTime.value = time;
      secondaryRibbonMat.uniforms.uBuild.value = build;
      secondaryRibbonMat.uniforms.uScatter.value = scatter;
      secondaryRibbonMat.uniforms.uNameMorph.value = nameMorph;

      const effectiveTopper = topperReveal * (1.0 - nameMorph);
      starFlareMat.uniforms.uTime.value = time;
      starFlareMat.uniforms.uReveal.value = Math.min(1.0, effectiveTopper);
      starMeshMat.opacity = Math.min(0.96, effectiveTopper * 0.96);
      topperGroup.visible = effectiveTopper > 0.01;

      starMesh.rotation.y = time * 0.52;
      topperGroup.position.y = TREE_TOP_Y + scatter * 1.25;
      const starScale = (1.0 + Math.sin(time * 2.2) * 0.05) * effectiveTopper;
      starMesh.scale.setScalar(Math.max(0.001, starScale * (1.0 - scatter * 0.25)));
      starFlare.scale.setScalar(Math.max(0.001, (1.0 + scatter * 0.3) * Math.min(1.15, effectiveTopper)));

      // 姓名形态时平滑将树组转角对齐 2π 整数倍，确保中文「田向聪」永远正对镜头不镜像翻转
      if (nameMorph > 0.02) {
        const twoPi = Math.PI * 2;
        const nearest = Math.round(spinAngle / twoPi) * twoPi;
        spinAngle += (nearest - spinAngle) * (1.0 - Math.exp(-dt * 4.2));
      } else {
        spinAngle += dt * 0.10;
      }
      group.rotation.y = spinAngle;
    },
    setPalette(nextPalette) {
      sharedParticleUniforms.uColorCore.value.set(nextPalette.treeCore);
      sharedParticleUniforms.uColorEdge.value.set(nextPalette.treeEdge);
      sharedParticleUniforms.uColorAccent.value.set(nextPalette.treeAccent);
      reflUniforms.uColorCore.value.set(nextPalette.treeCore);
      reflUniforms.uColorEdge.value.set(nextPalette.treeEdge);
      reflUniforms.uColorAccent.value.set(nextPalette.treeAccent);
      primaryRibbonMat.uniforms.uColorGlow.value.set(nextPalette.ribbonGlow);
      secondaryRibbonMat.uniforms.uColorMain.value.set(nextPalette.treeCore);
      secondaryRibbonMat.uniforms.uColorGlow.value.set(nextPalette.treeEdge);
      starFlareMat.uniforms.uColor.value.set(nextPalette.ribbonGlow);
    },
    setPixelRatio(prValue) {
      sharedParticleUniforms.uPixelRatio.value = prValue;
      reflUniforms.uPixelRatio.value = prValue;
    },
  };
}
