import * as THREE from 'three';

// 隐藏在极光夜空中的专属北极星座：T · X · C
// 平时如天然星辰点缀天际，触发专属彩蛋或流星划过时亮起细腻银色星轨连线

const STAR_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uReveal;
  uniform float uPixelRatio;
  varying float vGlow;

  void main() {
    float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + aPhase * 6.2831);
    vGlow = mix(0.45, 1.0, uReveal) * twinkle;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float s = aSize * mix(0.85, 1.45, uReveal);
    gl_PointSize = clamp(s * uPixelRatio * (105.0 / max(4.0, -mvPos.z)), 2.0, 14.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vGlow;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 34.0);
    float crossH = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 4.5);
    float crossV = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 4.5);
    float shape = core + (crossH + crossV) * 0.42;
    vec3 col = mix(uColor, vec3(1.0), core * 0.75);
    gl_FragColor = vec4(col, shape * vGlow);
  }
`;

export function createTXCConstellation(palette) {
  const group = new THREE.Group();
  const pr = Math.min(window.devicePixelRatio, 2);

  // 在远方夜空弧面上布局 T（左上方）、X（中上方微偏右）、C（右上方），优雅错落如真实星官
  const letters = [
    // T
    {
      offset: [-11.5, 11.4, -34],
      scale: 2.0,
      nodes: [
        [-0.72, 0.78, 0.0], // 0 左顶
        [0.0, 0.84, 0.15],  // 1 中顶
        [0.72, 0.74, 0.0],  // 2 右顶
        [-0.02, 0.08, 0.05], // 3 竖中
        [-0.05, -0.78, 0.0], // 4 竖底
      ],
      edges: [[0, 1], [1, 2], [1, 3], [3, 4]],
    },
    // X
    {
      offset: [0.0, 13.3, -36],
      scale: 1.85,
      nodes: [
        [-0.65, 0.76, 0.0],  // 0 左上
        [0.64, 0.72, 0.1],   // 1 右上
        [0.02, 0.02, 0.18],  // 2 中心交星
        [-0.62, -0.74, 0.0], // 3 左下
        [0.66, -0.76, 0.05], // 4 右下
      ],
      edges: [[0, 2], [2, 4], [1, 2], [2, 3]],
    },
    // C
    {
      offset: [11.4, 11.2, -34],
      scale: 2.0,
      nodes: [
        [0.62, 0.58, 0.0],   // 0 右上端
        [0.05, 0.84, 0.1],   // 1 顶弧
        [-0.58, 0.44, 0.08], // 2 左上
        [-0.64, -0.28, 0.0], // 3 左下
        [-0.04, -0.82, 0.1], // 4 底弧
        [0.60, -0.56, 0.0],  // 5 右下端
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]],
    },
  ];

  const starPositions = [];
  const starSizes = [];
  const starPhases = [];
  const linePositions = [];

  for (const letter of letters) {
    const [ox, oy, oz] = letter.offset;
    const s = letter.scale;
    const pts = letter.nodes.map(([x, y, z]) => new THREE.Vector3(ox + x * s, oy + y * s, oz + z * s));

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      starPositions.push(p.x, p.y, p.z);
      starSizes.push(1.45 + (i % 2) * 0.45);
      starPhases.push(Math.random());
    }
    for (const [a, b] of letter.edges) {
      linePositions.push(pts[a].x, pts[a].y, pts[a].z, pts[b].x, pts[b].y, pts[b].z);
    }
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  starGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(starSizes, 1));
  starGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(starPhases, 1));

  const starMat = new THREE.ShaderMaterial({
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uReveal: { value: 0.08 },
      uPixelRatio: { value: pr },
      uColor: { value: new THREE.Color(palette.ribbonGlow) },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.renderOrder = 2;
  group.add(starPoints);

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: new THREE.Color(palette.ribbonGlow),
    transparent: true,
    opacity: 0.04,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const lines = new THREE.LineSegments(lineGeo, lineMat);
  lines.renderOrder = 2;
  group.add(lines);

  let targetReveal = 0.08;
  let currentReveal = 0.08;
  let flashUntil = 0;

  return {
    group,
    setPersistentReveal(active) {
      targetReveal = active ? 1.0 : 0.08;
    },
    flash(currentTime, duration = 5.5) {
      flashUntil = Math.max(flashUntil, currentTime + duration);
    },
    update(time, dt) {
      const effectiveTarget = time < flashUntil ? Math.max(targetReveal, 0.88) : targetReveal;
      currentReveal += (effectiveTarget - currentReveal) * (1.0 - Math.exp(-dt * 2.8));

      starMat.uniforms.uTime.value = time;
      starMat.uniforms.uReveal.value = currentReveal;
      lineMat.opacity = currentReveal * 0.42;
    },
    setPalette(nextPalette) {
      starMat.uniforms.uColor.value.set(nextPalette.ribbonGlow);
      lineMat.color.set(nextPalette.ribbonGlow);
    },
    setPixelRatio(prVal) {
      starMat.uniforms.uPixelRatio.value = prVal;
    },
  };
}
