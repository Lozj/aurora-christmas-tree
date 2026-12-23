import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import './style.css';
import { DEDICATION } from './config/dedication.js';
import { createAuroraSky } from './shaders/auroraSky.js';
import { createIceWorld } from './shaders/iceWorld.js';
import { createCrystalTree, TREE_TOP_Y } from './shaders/crystalTree.js';
import { createSnowAndSparks } from './shaders/snowAndSparks.js';
import { createIntroGuidingStar, sampleIntroState, INTRO_TIMELINE } from './shaders/introStar.js';
import { createTXCConstellation } from './shaders/constellation.js';
import { createShootingStars } from './shaders/shootingStars.js';
import { CrystalMusicBox } from './audio/musicBox.js';
import { initCodeCurtain } from './ui/codeCurtain.js';

const PALETTES = {
  silver: {
    name: '极光银白',
    auroraLow: '#26f2b8',
    auroraMid: '#4c96ff',
    auroraHigh: '#c84bff',
    treeCore: '#f2f9ff',
    treeEdge: '#9cd6ff',
    treeAccent: '#d6c2ff',
    ribbonGlow: '#a8e4ff',
    bloomStrength: 0.46,
  },
  glacier: {
    name: '深海冰蓝',
    auroraLow: '#22f2e8',
    auroraMid: '#38bdf8',
    auroraHigh: '#6366f1',
    treeCore: '#e8faff',
    treeEdge: '#56d4ff',
    treeAccent: '#8fffe8',
    ribbonGlow: '#7de9ff',
    bloomStrength: 0.50,
  },
  violet: {
    name: '北极幻紫',
    auroraLow: '#66f2dc',
    auroraMid: '#a78bfa',
    auroraHigh: '#ec4899',
    treeCore: '#fdf4ff',
    treeEdge: '#d8b4fe',
    treeAccent: '#99f6e4',
    ribbonGlow: '#e9c5ff',
    bloomStrength: 0.48,
  },
};

initCodeCurtain();

const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#050b1c', 0.0115);

const HERO_CAM_POS = new THREE.Vector3(0, 3.85, 17.6);
const HERO_TARGET = new THREE.Vector3(0, 4.15, 0);
const NAME_CAM_POS = new THREE.Vector3(0, 4.45, 16.5);
const NAME_TARGET = new THREE.Vector3(0, 4.6, 0);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 240);
camera.position.set(1.8, 2.7, 17.0);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
container.appendChild(renderer.domElement);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  PALETTES.silver.bloomStrength,
  0.46,
  0.60
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 2.5, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.minDistance = 7.2;
controls.maxDistance = 30.0;
controls.minPolarAngle = Math.PI * 0.14;
controls.maxPolarAngle = Math.PI * 0.495;
controls.autoRotate = false;
controls.autoRotateSpeed = 0.42;

// 组装极光冰晶世界与浪漫彩蛋模块
let activePalette = PALETTES.silver;
const auroraSky = createAuroraSky(activePalette);
const iceWorld = createIceWorld(activePalette);
const crystalTree = createCrystalTree(activePalette, DEDICATION.name);
const snowAndSparks = createSnowAndSparks(activePalette);
const introStar = createIntroGuidingStar(activePalette);
const constellation = createTXCConstellation(activePalette);
const shootingStars = createShootingStars(activePalette);

scene.add(auroraSky.group);
scene.add(constellation.group);
scene.add(shootingStars.group);
scene.add(iceWorld.group);
scene.add(crystalTree.group);
scene.add(introStar.group);
scene.add(snowAndSparks.group);

// 状态机
let introMode = 'waiting'; // 'waiting' | 'playing' | 'done'
let introTime = 0;
let userGrabbedCamera = false;
let userAutoRotatePref = true;

let targetScatter = 0.0;
let currentScatter = 0.0;
let targetNameMorph = 0.0;
let currentNameMorph = 0.0;
let cameraFocusName = false;

let lastSkimRippleT = -1;
let lastSkimChimeT = -1;
let lastWeaveSparkT = -1;
let firedChargeBurst = false;
let firedCrown = false;

const musicBox = new CrystalMusicBox();

// UI 元素
const introGate = document.getElementById('intro-gate');
const btnStartCeremony = document.getElementById('btn-start-ceremony');
const btnScatter = document.getElementById('btn-scatter');
const btnNameEgg = document.getElementById('btn-name-egg');
const btnWish = document.getElementById('btn-wish');
const btnReplay = document.getElementById('btn-replay');
const btnCode = document.getElementById('btn-code');
const btnRotate = document.getElementById('btn-rotate');
const btnMusic = document.getElementById('btn-music');
const btnCapture = document.getElementById('btn-capture');
const btnPure = document.getElementById('btn-pure');
const btnRestoreUi = document.getElementById('btn-restore-ui');
const codeCurtainEl = document.getElementById('code-curtain');
const wishBannerEl = document.getElementById('wish-banner');
const toastEl = document.getElementById('toast');

let toastTimer = null;
function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2300);
}

let wishTimer = null;
let wishCursor = 0;
function showWishBanner(text, durationMs = 6200) {
  if (!wishBannerEl) return;
  wishBannerEl.textContent = text;
  wishBannerEl.classList.add('visible');
  clearTimeout(wishTimer);
  if (durationMs > 0) {
    wishTimer = setTimeout(() => wishBannerEl.classList.remove('visible'), durationMs);
  }
}

function showNextCuratedWish() {
  const line = DEDICATION.wishes[wishCursor % DEDICATION.wishes.length];
  wishCursor++;
  showWishBanner(line, 6600);
}

function syncModeButtons() {
  const scattered = targetScatter > 0.5;
  const naming = targetNameMorph > 0.5;
  btnScatter?.classList.toggle('scattered', scattered);
  const scatterLabel = btnScatter?.querySelector('.label');
  if (scatterLabel) scatterLabel.textContent = scattered ? '聚拢成树' : '绽放星河';

  btnNameEgg?.classList.toggle('active', naming);
  const eggLabel = btnNameEgg?.querySelector('.label');
  if (eggLabel) eggLabel.textContent = naming ? '回归成树' : '专属星辰';
}

// 启动或重播四幕「流星掠水 · 螺旋织树」开场仪式
function startIntroCeremony(autoStartMusic = false) {
  introGate?.classList.add('dismissed');
  document.body.classList.remove('intro-waiting');
  document.body.classList.add('intro-playing');

  introMode = 'playing';
  introTime = 0;
  userGrabbedCamera = false;
  cameraFocusName = false;

  targetScatter = 0.0;
  currentScatter = 0.0;
  targetNameMorph = 0.0;
  currentNameMorph = 0.0;
  syncModeButtons();

  constellation.setPersistentReveal(false);
  controls.autoRotate = false;

  lastSkimRippleT = -1;
  lastSkimChimeT = -1;
  lastWeaveSparkT = -1;
  firedChargeBurst = false;
  firedCrown = false;

  camera.position.set(2.2, 2.45, 16.4);
  controls.target.set(-0.8, 2.2, 0);
  introStar.reset(new THREE.Vector3(14.5, 13.8, -15.5));

  if (autoStartMusic && !musicBox.isPlaying) {
    musicBox.start();
    btnMusic?.classList.add('active');
  }
  musicBox.playMeteorShimmer();
}

// 切换「漫天星河」
function toggleScatter() {
  if (introMode !== 'done') return;
  if (targetNameMorph > 0.5) {
    targetNameMorph = 0.0;
    constellation.setPersistentReveal(false);
    cameraFocusName = false;
  }
  targetScatter = targetScatter < 0.5 ? 1.0 : 0.0;
  syncModeButtons();
  controls.autoRotate = userAutoRotatePref;

  crystalTree.triggerPulse(elapsedTime);
  iceWorld.triggerRipple(0, 0, elapsedTime);
  snowAndSparks.spawnBurst(new THREE.Vector3(0, 4.2, 0), 110);
  musicBox.playChime(targetScatter > 0.5 ? 1.15 : 0.92);
  showToast(targetScatter > 0.5 ? '✦ 星尘绽放 · 极光星河' : '✦ 星光归聚 · 冰晶圣诞树');
}

// 终极彩蛋：星尘汇聚「田向聪」+ 点亮北极 T·X·C 星座
function toggleNameEasterEgg(forceEnable = null) {
  if (introMode !== 'done') return;
  const nextActive = forceEnable === null ? targetNameMorph < 0.5 : forceEnable;
  targetNameMorph = nextActive ? 1.0 : 0.0;
  if (nextActive) {
    targetScatter = 0.0;
    cameraFocusName = true;
    userGrabbedCamera = false;
    controls.autoRotate = false;
    constellation.setPersistentReveal(true);
    shootingStars.launch(true);
    crystalTree.triggerPulse(elapsedTime);
    iceWorld.triggerRipple(0, 0, elapsedTime);
    snowAndSparks.spawnBurst(new THREE.Vector3(0, 4.8, 0), 120);
    musicBox.playCrownChord();
    showWishBanner(DEDICATION.nameModeBanner, 0);
    showToast(`✧ 专属星辰彩蛋已点亮 · ${DEDICATION.name}`);
  } else {
    cameraFocusName = false;
    constellation.setPersistentReveal(false);
    controls.autoRotate = userAutoRotatePref;
    crystalTree.triggerPulse(elapsedTime);
    iceWorld.triggerRipple(0, 0, elapsedTime);
    musicBox.playChime(0.95);
    wishBannerEl?.classList.remove('visible');
    showToast('✦ 星尘归位 · 冰晶圣诞树');
  }
  syncModeButtons();
}

// 流星许愿 + 星辉脉冲
function triggerWishPulse() {
  if (introMode !== 'done') return;
  crystalTree.triggerPulse(elapsedTime);
  iceWorld.triggerRipple(0, 0, elapsedTime);
  snowAndSparks.spawnBurst(new THREE.Vector3(0, 0.9, 0), 85);
  snowAndSparks.spawnBurst(new THREE.Vector3(0, TREE_TOP_Y, 0), 65);
  shootingStars.launch(true);
  constellation.flash(elapsedTime, 5.5);
  musicBox.playChime(1.08);
  showNextCuratedWish();
}

// 射线点击交互（含树顶五角星 3 连击隐秘彩蛋）
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let downX = 0;
let downY = 0;
let starClickCount = 0;
let lastStarClickAt = 0;

renderer.domElement.addEventListener('pointerdown', (e) => {
  downX = e.clientX;
  downY = e.clientY;
});

controls.addEventListener('start', () => {
  userGrabbedCamera = true;
  cameraFocusName = false;
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (introMode !== 'done') return;
  const moveDist = Math.hypot(e.clientX - downX, e.clientY - downY);
  if (moveDist > 6) return;

  pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);

  // 1. 优先检测是否点中树顶五角星（点击放流星许愿，3连击唤醒「田向聪」星尘彩蛋）
  if (targetNameMorph < 0.5) {
    const starHits = raycaster.intersectObject(crystalTree.starHitMesh, false);
    if (starHits.length > 0) {
      const now = performance.now();
      starClickCount = now - lastStarClickAt < 3800 ? starClickCount + 1 : 1;
      lastStarClickAt = now;

      if (starClickCount >= 3) {
        starClickCount = 0;
        toggleNameEasterEgg(true);
      } else {
        triggerWishPulse();
        if (starClickCount === 2) {
          showToast('✦ 再点一次树顶星星，解锁专属彩蛋…');
        }
      }
      return;
    }
  }

  // 2. 检测树身
  const treeHits = raycaster.intersectObject(crystalTree.hitMesh, false);
  if (treeHits.length > 0) {
    const pt = treeHits[0].point;
    crystalTree.triggerPulse(elapsedTime);
    iceWorld.triggerRipple(pt.x * 0.5, pt.z * 0.5, elapsedTime);
    snowAndSparks.spawnBurst(pt, 95);
    musicBox.playChime(1.0 + Math.random() * 0.2);
    return;
  }

  // 3. 检测冰湖
  const lakeHits = raycaster.intersectObject(iceWorld.lakeMesh, false);
  if (lakeHits.length > 0) {
    const pt = lakeHits[0].point;
    if (pt.length() < 26) {
      iceWorld.triggerRipple(pt.x, pt.z, elapsedTime);
      snowAndSparks.spawnBurst(new THREE.Vector3(pt.x, 0.25, pt.z), 70);
      musicBox.playChime(0.95);
    }
  }
});

renderer.domElement.addEventListener('dblclick', () => {
  if (introMode === 'done') toggleScatter();
});

// UI 按钮绑定
btnStartCeremony?.addEventListener('click', () => startIntroCeremony(true));
btnScatter?.addEventListener('click', toggleScatter);
btnNameEgg?.addEventListener('click', () => toggleNameEasterEgg());
btnWish?.addEventListener('click', triggerWishPulse);
btnReplay?.addEventListener('click', () => startIntroCeremony(false));

document.querySelectorAll('.palette-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const key = chip.dataset.palette;
    if (!PALETTES[key]) return;
    activePalette = PALETTES[key];

    document.querySelectorAll('.palette-chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');

    auroraSky.setPalette(activePalette);
    iceWorld.setPalette(activePalette);
    crystalTree.setPalette(activePalette);
    snowAndSparks.setPalette(activePalette);
    introStar.setPalette(activePalette);
    constellation.setPalette(activePalette);
    shootingStars.setPalette(activePalette);
    bloomPass.strength = activePalette.bloomStrength;
    crystalTree.triggerPulse(elapsedTime);
    showToast(`已切换氛围：${activePalette.name}`);
  });
});

function toggleCodeCurtain() {
  const isHidden = codeCurtainEl.classList.toggle('hidden');
  btnCode?.classList.toggle('active', !isHidden);
}
btnCode?.addEventListener('click', toggleCodeCurtain);

btnRotate?.addEventListener('click', () => {
  userAutoRotatePref = !userAutoRotatePref;
  if (targetNameMorph < 0.5 && introMode === 'done') {
    controls.autoRotate = userAutoRotatePref;
  }
  btnRotate.classList.toggle('active', userAutoRotatePref);
  showToast(userAutoRotatePref ? '已开启自动环绕' : '已暂停自动环绕');
});

function toggleMusic() {
  const playing = musicBox.toggle();
  btnMusic?.classList.toggle('active', playing);
  showToast(playing ? '♪ 八音盒已开启 · Silent Night' : '♪ 八音盒已静音');
}
btnMusic?.addEventListener('click', toggleMusic);

btnCapture?.addEventListener('click', () => {
  composer.render();
  const dataUrl = renderer.domElement.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = `aurora-christmas-tree-${DEDICATION.name}-${Date.now()}.png`;
  link.href = dataUrl;
  link.click();
  showToast('已保存当前高清极光冰晶壁纸 PNG');
});

function togglePureMode() {
  const pure = document.body.classList.toggle('pure-mode');
  if (pure) showToast('纯净模式 · 按 H 键还原界面');
}
btnPure?.addEventListener('click', togglePureMode);
btnRestoreUi?.addEventListener('click', togglePureMode);

// 键盘快捷键 + 隐秘拼音暗号 "txc" 检测
let secretBuffer = '';
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  if (introMode === 'waiting' && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault();
    startIntroCeremony(true);
    return;
  }

  // 监测隐秘暗号 txc
  if (e.key.length === 1 && /^[a-zA-Z]$/.test(e.key)) {
    secretBuffer = (secretBuffer + e.key.toLowerCase()).slice(-8);
    if (secretBuffer.endsWith(DEDICATION.secretKeySequence)) {
      secretBuffer = '';
      if (introMode === 'done') {
        toggleNameEasterEgg();
      }
      return;
    }
  }

  if (e.code === 'Space') {
    e.preventDefault();
    toggleScatter();
  } else if (e.key === 'h' || e.key === 'H') {
    togglePureMode();
  } else if (e.key === 'c' || e.key === 'C') {
    toggleCodeCurtain();
  } else if (e.key === 'm' || e.key === 'M') {
    toggleMusic();
  } else if (e.key === 'r' || e.key === 'R') {
    startIntroCeremony(false);
  }
});

// 窗口自适应
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pr = Math.min(window.devicePixelRatio, 2);

  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  renderer.setSize(w, h);
  renderer.setPixelRatio(pr);
  composer.setSize(w, h);
  bloomPass.resolution.set(w, h);

  auroraSky.setPixelRatio(pr);
  crystalTree.setPixelRatio(pr);
  snowAndSparks.setPixelRatio(pr);
  introStar.setPixelRatio(pr);
  constellation.setPixelRatio(pr);
});

// 渲染主循环
const clock = new THREE.Clock();
let elapsedTime = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsedTime += dt;

  // 默认待机与完成态参数
  let build = 1.0;
  let lakeReveal = 1.0;
  let topperReveal = 1.0;
  let snowOpacity = 1.0;

  if (introMode === 'waiting') {
    build = 0.0;
    lakeReveal = 0.14;
    topperReveal = 0.0;
    snowOpacity = 0.25;
    introStar.update(elapsedTime, { pos: new THREE.Vector3(), starVisible: 0, headBoost: 0 });
    // 待机态极轻柔的极光湖面呼吸微移
    camera.position.x = Math.sin(elapsedTime * 0.14) * 1.4;
    camera.position.y = 2.75 + Math.cos(elapsedTime * 0.18) * 0.15;
    controls.target.set(0, 2.5, 0);
  } else if (introMode === 'playing') {
    introTime += dt;
    const state = sampleIntroState(introTime, crystalTree.group.rotation.y);
    build = state.buildProgress;
    lakeReveal = state.lakeReveal;
    topperReveal = state.topperReveal;
    snowOpacity = state.snowOpacity;

    introStar.update(elapsedTime, state);

    // 阶段联动视觉特效
    if (state.phase === 'act2_skim') {
      if (introTime - lastSkimRippleT > 0.24) {
        lastSkimRippleT = introTime;
        iceWorld.triggerRipple(state.pos.x, state.pos.z, elapsedTime);
        snowAndSparks.spawnBurst(new THREE.Vector3(state.pos.x, 0.22, state.pos.z), 26);
      }
      if (introTime - lastSkimChimeT > 0.48) {
        lastSkimChimeT = introTime;
        musicBox.playChime(0.95 + (introTime - INTRO_TIMELINE.ACT1_END) * 0.08);
      }
    } else if (state.phase === 'act2_charge' && !firedChargeBurst) {
      firedChargeBurst = true;
      iceWorld.triggerRipple(0, 0, elapsedTime);
      snowAndSparks.spawnBurst(new THREE.Vector3(0, 0.25, 0), 95);
      musicBox.playChime(1.22);
    } else if (state.phase === 'act3_weave') {
      if (introTime - lastWeaveSparkT > 0.095) {
        lastWeaveSparkT = introTime;
        snowAndSparks.spawnBurst(state.pos, 11);
      }
    } else if (state.phase === 'act4_crown' && !firedCrown) {
      firedCrown = true;
      crystalTree.triggerCascade(elapsedTime);
      iceWorld.triggerRipple(0, 0, elapsedTime);
      snowAndSparks.spawnBurst(new THREE.Vector3(0, TREE_TOP_Y, 0), 135);
      constellation.flash(elapsedTime, 6.2);
      shootingStars.launch(true);
      musicBox.playCrownChord();
    }

    // 开场电影运镜（若用户未手动接管鼠标）
    if (!userGrabbedCamera) {
      const lerpFactor = 1.0 - Math.exp(-dt * 2.4);
      if (state.phase === 'act1' || state.phase === 'act2_skim') {
        camera.position.lerp(new THREE.Vector3(state.pos.x * 0.22 + 1.6, 2.55, 16.4), lerpFactor);
        controls.target.lerp(new THREE.Vector3(state.pos.x * 0.26, 1.85, state.pos.z * 0.18), lerpFactor);
      } else if (state.phase === 'act2_charge' || state.phase === 'act3_weave') {
        const orbitA = state.buildProgress * 0.45;
        const desiredPos = new THREE.Vector3(
          Math.sin(orbitA) * 17.2,
          2.7 + state.buildProgress * 1.45,
          Math.cos(orbitA) * 17.2
        );
        camera.position.lerp(desiredPos, lerpFactor);
        controls.target.lerp(new THREE.Vector3(0, 2.0 + state.buildProgress * 2.35, 0), lerpFactor);
      } else {
        camera.position.lerp(HERO_CAM_POS, 1.0 - Math.exp(-dt * 3.0));
        controls.target.lerp(HERO_TARGET, 1.0 - Math.exp(-dt * 3.0));
      }
    }

    if (state.phase === 'done') {
      introMode = 'done';
      document.body.classList.remove('intro-playing');
      controls.autoRotate = userAutoRotatePref;
      showWishBanner(DEDICATION.wishes[0], 6800);
      wishCursor = 1;
    }
  } else {
    introStar.update(elapsedTime, { pos: new THREE.Vector3(), starVisible: 0, headBoost: 0 });

    // 姓名彩蛋展开时平滑正对镜头，确保「田向聪」正向居中观赏
    if (cameraFocusName && !userGrabbedCamera) {
      const f = 1.0 - Math.exp(-dt * 3.2);
      camera.position.lerp(NAME_CAM_POS, f);
      controls.target.lerp(NAME_TARGET, f);
    }
  }

  // 丝滑阻尼插值过渡聚散 & 姓名彩蛋形态
  const morphDamp = 1.0 - Math.exp(-dt * 2.5);
  currentScatter += (targetScatter - currentScatter) * morphDamp;
  currentNameMorph += (targetNameMorph - currentNameMorph) * morphDamp;

  auroraSky.update(elapsedTime);
  constellation.update(elapsedTime, dt);
  shootingStars.update(elapsedTime, dt, introMode === 'done');
  iceWorld.update(elapsedTime, Math.max(currentScatter, currentNameMorph * 0.72), lakeReveal);
  crystalTree.update(elapsedTime, dt, {
    build,
    scatter: currentScatter,
    nameMorph: currentNameMorph,
    topperReveal,
  });
  snowAndSparks.update(elapsedTime, dt, snowOpacity);

  controls.update();
  composer.render();
}

animate();
