import * as THREE from 'three';
import { getSpiralPoint, TREE_TOP_Y } from './crystalTree.js';

// 开场四幕时间轴（秒）
export const INTRO_TIMELINE = {
  ACT1_END: 2.2, // 流星从极光高空划落至冰面
  ACT2_SKIM_END: 4.25, // 贴冰湖优美弧线滑行，点水成漪
  ACT2_CHARGE_END: 4.65, // 湖心蓄力震开大涟漪
  ACT3_END: 9.35, // 螺旋攀升织出整棵圣诞树
  ACT4_END: 11.4, // 树顶加冕成五角星 + 瀑布光浪落定
};

const COMET_HEAD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mvCenter.xy += position.xy;
    gl_Position = projectionMatrix * mvCenter;
  }
`;

const COMET_HEAD_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uBoost;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    if (uOpacity <= 0.005) discard;
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    float core = exp(-r * r * 32.0);
    float halo = exp(-r * 4.8) * 0.52;
    float rays4 = pow(abs(cos(angle * 2.0 + uTime * 0.6)), 20.0) * exp(-r * 3.6);
    float intensity = (core * 1.35 + halo + rays4 * 0.72) * uBoost;

    vec3 col = mix(uColor, vec3(1.0), clamp(core + rays4 * 0.5, 0.0, 1.0));
    gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0) * uOpacity);
  }
`;

const TRAIL_VERTEX = /* glsl */ `
  attribute float aProgress;
  attribute float aSize;
  uniform float uPixelRatio;
  uniform float uOpacity;
  varying float vProgress;
  varying float vOpacity;

  void main() {
    vProgress = aProgress;
    vOpacity = uOpacity;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float taper = pow(max(0.0, 1.0 - aProgress), 1.35);
    gl_PointSize = clamp(aSize * taper * uPixelRatio * (130.0 / max(1.5, -mvPos.z)), 1.0, 26.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const TRAIL_FRAGMENT = /* glsl */ `
  uniform vec3 uColorHead;
  uniform vec3 uColorTail;
  varying float vProgress;
  varying float vOpacity;

  void main() {
    if (vOpacity <= 0.005) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 28.0);
    float fade = pow(max(0.0, 1.0 - vProgress), 1.85);
    vec3 col = mix(uColorHead, uColorTail, smoothstep(0.0, 0.85, vProgress));
    gl_FragColor = vec4(col * (0.85 + core * 0.45), core * fade * vOpacity * 0.82);
  }
`;

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutQuad(x) {
  return 1 - (1 - x) * (1 - x);
}

// 采样开场领航星在 t 秒时的精确 3D 位置与当前阶段状态
export function sampleIntroState(t, treeRotationY) {
  const { ACT1_END, ACT2_SKIM_END, ACT2_CHARGE_END, ACT3_END, ACT4_END } = INTRO_TIMELINE;
  const pos = new THREE.Vector3();
  let buildProgress = 0.0;
  let lakeReveal = 0.0;
  let starVisible = 1.0;
  let headBoost = 1.0;
  let topperReveal = 0.0;
  let snowOpacity = 0.24;
  let phase = 'done';

  if (t < ACT1_END) {
    // 第一幕：流星自极光右上方划破夜空俯冲至冰湖左前侧
    phase = 'act1';
    const u = easeInOutCubic(t / ACT1_END);
    const p0 = new THREE.Vector3(14.5, 13.8, -15.5);
    const p1 = new THREE.Vector3(5.5, 9.6, -4.5);
    const p2 = new THREE.Vector3(-4.2, 2.4, 3.8);
    const p3 = new THREE.Vector3(-6.4, 0.34, 4.6);

    const inv = 1 - u;
    pos
      .copy(p0).multiplyScalar(inv * inv * inv)
      .addScaledVector(p1, 3 * inv * inv * u)
      .addScaledVector(p2, 3 * inv * u * u)
      .addScaledVector(p3, u * u * u);

    lakeReveal = THREE.MathUtils.smoothstep(u, 0.65, 1.0) * 0.22;
    headBoost = 1.05;
  } else if (t < ACT2_SKIM_END) {
    // 第二幕前半：低空贴水优美盘旋掠过冰湖，沿途激起水花与同心涟漪
    phase = 'act2_skim';
    const u = (t - ACT1_END) / (ACT2_SKIM_END - ACT1_END);
    const eased = easeInOutCubic(u);
    const startAngle = Math.atan2(4.6, -6.4); // 接续第一幕落点
    const totalSpin = Math.PI * 1.95;
    const angle = startAngle - eased * totalSpin;
    const radius = THREE.MathUtils.lerp(7.9, 0.0, Math.pow(eased, 1.12));

    pos.set(
      Math.cos(angle) * radius,
      0.17 + Math.sin(u * Math.PI * 3.0) * 0.09 + (1.0 - eased) * 0.14,
      Math.sin(angle) * radius
    );

    lakeReveal = 0.22 + eased * 0.58;
    headBoost = 1.18;
  } else if (t < ACT2_CHARGE_END) {
    // 第二幕尾声：湖心正中蓄力跃起，震开盛大冰环
    phase = 'act2_charge';
    const u = (t - ACT2_SKIM_END) / (ACT2_CHARGE_END - ACT2_SKIM_END);
    const startSpiral = getSpiralPoint(0.0, 0.0, 6.6);
    startSpiral.applyAxisAngle(new THREE.Vector3(0, 1, 0), treeRotationY);

    pos.lerpVectors(new THREE.Vector3(0, 0.24, 0), startSpiral, easeOutQuad(u));
    pos.y += Math.sin(u * Math.PI) * 0.22;
    lakeReveal = 0.80 + u * 0.20;
    headBoost = 1.25 + Math.sin(u * Math.PI) * 0.45;
  } else if (t < ACT3_END) {
    // 第三幕：沿树体主螺旋高速优雅攀升，实时织出丝带与星尘松枝
    phase = 'act3_weave';
    const u = (t - ACT2_CHARGE_END) / (ACT3_END - ACT2_CHARGE_END);
    buildProgress = easeInOutCubic(u);
    const pt = getSpiralPoint(buildProgress, 0.0, 6.6);
    pt.applyAxisAngle(new THREE.Vector3(0, 1, 0), treeRotationY);
    pos.copy(pt);

    lakeReveal = 1.0;
    headBoost = 1.15;
    snowOpacity = 0.24 + buildProgress * 0.52;
  } else if (t < ACT4_END) {
    // 第四幕：冲抵最高点加冕成五角星，瀑布星辉自顶而下点亮全树
    phase = 'act4_crown';
    const u = (t - ACT3_END) / (ACT4_END - ACT3_END);
    buildProgress = 1.0;
    lakeReveal = 1.0;
    pos.set(0, TREE_TOP_Y, 0);
    starVisible = Math.max(0, 1.0 - u * 3.2);
    headBoost = 1.5 * starVisible;
    // 弹性显现树顶水晶五角星
    const spring = u < 0.35 ? easeOutQuad(u / 0.35) * 1.18 : THREE.MathUtils.lerp(1.18, 1.0, (u - 0.35) / 0.65);
    topperReveal = Math.min(1.18, spring);
    snowOpacity = 0.76 + u * 0.24;
  } else {
    phase = 'done';
    buildProgress = 1.0;
    lakeReveal = 1.0;
    starVisible = 0.0;
    topperReveal = 1.0;
    snowOpacity = 1.0;
    pos.set(0, TREE_TOP_Y, 0);
  }

  return {
    pos,
    phase,
    buildProgress,
    lakeReveal,
    starVisible,
    headBoost,
    topperReveal,
    snowOpacity,
  };
}

export function createIntroGuidingStar(palette) {
  const group = new THREE.Group();
  const pr = Math.min(window.devicePixelRatio, 2);

  // 1. 领航星灵炽白星芒核心
  const headMat = new THREE.ShaderMaterial({
    vertexShader: COMET_HEAD_VERTEX,
    fragmentShader: COMET_HEAD_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uBoost: { value: 1.0 },
      uColor: { value: new THREE.Color(palette.ribbonGlow) },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const headMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), headMat);
  headMesh.renderOrder = 9;
  group.add(headMesh);

  // 2. 丝滑彗尾粒子流（动态记录历史轨迹点，拖出梦幻极光银尾）
  const trailLen = 110;
  const trailPos = new Float32Array(trailLen * 3);
  const trailProgress = new Float32Array(trailLen);
  const trailSize = new Float32Array(trailLen);
  for (let i = 0; i < trailLen; i++) {
    trailProgress[i] = i / (trailLen - 1);
    trailSize[i] = 1.35 + (1 - i / trailLen) * 1.4;
  }

  const trailGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(trailPos, 3);
  trailGeo.setAttribute('position', posAttr);
  trailGeo.setAttribute('aProgress', new THREE.BufferAttribute(trailProgress, 1));
  trailGeo.setAttribute('aSize', new THREE.BufferAttribute(trailSize, 1));

  const trailMat = new THREE.ShaderMaterial({
    vertexShader: TRAIL_VERTEX,
    fragmentShader: TRAIL_FRAGMENT,
    uniforms: {
      uPixelRatio: { value: pr },
      uOpacity: { value: 0 },
      uColorHead: { value: new THREE.Color('#ffffff') },
      uColorTail: { value: new THREE.Color(palette.auroraLow) },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const trailPoints = new THREE.Points(trailGeo, trailMat);
  trailPoints.frustumCulled = false;
  trailPoints.renderOrder = 8;
  group.add(trailPoints);

  const history = Array.from({ length: trailLen }, () => new THREE.Vector3(14.5, 13.8, -15.5));
  let initialized = false;

  function reset(startPos) {
    initialized = false;
    const p = startPos || new THREE.Vector3(14.5, 13.8, -15.5);
    for (let i = 0; i < trailLen; i++) {
      history[i].copy(p);
      trailPos[i * 3] = p.x;
      trailPos[i * 3 + 1] = p.y;
      trailPos[i * 3 + 2] = p.z;
    }
    posAttr.needsUpdate = true;
    headMesh.position.copy(p);
  }

  function update(time, state) {
    headMat.uniforms.uTime.value = time;
    headMat.uniforms.uOpacity.value = state.starVisible;
    headMat.uniforms.uBoost.value = state.headBoost;
    trailMat.uniforms.uOpacity.value = state.starVisible;

    if (state.starVisible <= 0.005) {
      group.visible = false;
      return;
    }
    group.visible = true;

    if (!initialized) {
      reset(state.pos);
      initialized = true;
    }

    headMesh.position.copy(state.pos);

    // 将当前位置压入彗尾头部并加极细微自然散落
    for (let i = trailLen - 1; i > 0; i--) {
      history[i].copy(history[i - 1]);
    }
    history[0].copy(state.pos);

    for (let i = 0; i < trailLen; i++) {
      const p = history[i];
      const jitter = (i / trailLen) * 0.06;
      trailPos[i * 3] = p.x + Math.sin(time * 9.0 + i * 0.7) * jitter;
      trailPos[i * 3 + 1] = p.y + Math.cos(time * 8.0 + i * 0.5) * jitter;
      trailPos[i * 3 + 2] = p.z + Math.sin(time * 7.0 + i * 0.9) * jitter;
    }
    posAttr.needsUpdate = true;
  }

  return {
    group,
    reset,
    update,
    setPalette(nextPalette) {
      headMat.uniforms.uColor.value.set(nextPalette.ribbonGlow);
      trailMat.uniforms.uColorTail.value.set(nextPalette.auroraLow);
    },
    setPixelRatio(prVal) {
      trailMat.uniforms.uPixelRatio.value = prVal;
    },
  };
}
