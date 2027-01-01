import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// 글과 작품 목록: 관리자에서 저장한 내용(Supabase). 못 받아 오면(멈춤, 2.5초 넘음, 저장 전) 기본값 content.json
const SB = globalThis.S133;
const CONTENT = await (async () => {
  if (SB?.key) try {
    const r = await fetch(SB.url + '/rest/v1/s133_content?key=eq.public&select=data', { headers: { apikey: SB.key }, signal: AbortSignal.timeout(2500) }), rows = r.ok ? await r.json() : [];
    if (rows[0]?.data?.design) return rows[0].data;
  } catch {}
  return fetch('content.json').then(r => r.json());
})();
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
await Promise.race([document.fonts.load('600 100px Pretendard'), new Promise(r => setTimeout(r, 3500))]).catch(() => {});

const $ = s => document.querySelector(s);
const BAR = 58, VH = () => window.innerHeight - BAR;   // 아래 정보 줄만큼 비움
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = t => 1 - Math.pow(1 - t, 3);
const ss = (a, b, v) => { const x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x); };

/* ---------- 렌더러 ---------- */
// 3D(WebGL)를 못 쓰는 기기: 정지 이미지를 보여주고, 아무 곳이나 누르면 작업물 화면으로
const NOGL = (() => { try { const c = document.createElement('canvas'); return !(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return true; } })();
if (NOGL) document.body.classList.add('nogl');
const renderer = NOGL
  ? { setSize() {}, render() {}, setRenderTarget() {}, shadowMap: {}, domElement: document.createElement('div'), capabilities: { getMaxAnisotropy: () => 1 } }
  : new THREE.WebGLRenderer();
const COARSE = matchMedia('(hover: none), (pointer: coarse)').matches;   // 휴대폰·태블릿
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('#stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf4f4f4);
if (!NOGL) scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.05;

const camera = new THREE.PerspectiveCamera(30, innerWidth / VH(), 0.1, 200);
const CAM = new THREE.Vector3(10.2, 6.1, 12.2), TARGET = new THREE.Vector3(-2.2, 1.7, -3.6);

/* ---------- 재질 ---------- */
function concrete() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#808080'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},${Math.random() * .03})`; x.beginPath(); x.arc(Math.random() * 512, Math.random() * 512, 20 + Math.random() * 110, 0, 7); x.fill(); }
  const d = x.getImageData(0, 0, 512, 512), a = d.data; for (let i = 0; i < a.length; i += 4) { const n = (Math.random() - .5) * 26; a[i] += n; a[i + 1] += n; a[i + 2] += n; } x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 7); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const white = new THREE.MeshStandardMaterial({ color: 0xf7f7f7, roughness: .94 });
const floorM = new THREE.MeshStandardMaterial({ color: 0xdad6cf, map: concrete(), roughness: .55 });   // 베이지 기운의 웜그레이
floorM.color.multiplyScalar(1.55);
const darkM = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: .55, side: THREE.DoubleSide });
function box(w, h, d, x, y, z, m = white, cast = true) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z);
  o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o;
}
function cyl(r, h, x, z, y0 = 0) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 72), white); o.position.set(x, y0 + h / 2, z);
  o.castShadow = o.receiveShadow = true; scene.add(o); return o;
}

/* ---------- 화이트큐브 ---------- */
const BZ = -6, LX = -8, RX = 15, WX = 9, FZ = 16, CH = 7.4, T = .4, DX = 3.2;
{ const f = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), floorM); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; scene.add(f); }
// 뒤쪽 벽 + 문틀 없는 개구부
const SW = 3; // 계단 폭 = 통로 폭
box(DX - .95 - (LX + SW), CH, T, (LX + SW + DX - .95) / 2, CH / 2, BZ - T / 2);
box(RX - (DX + .95), CH, T, (DX + .95 + RX) / 2, CH / 2, BZ - T / 2);
box(1.9, CH - 3.3, T, DX, 3.3 + (CH - 3.3) / 2, BZ - T / 2);
const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
const door = new THREE.Mesh(new THREE.PlaneGeometry(4, 5), black); door.position.set(DX, 2, BZ - T - .05); scene.add(door);
// 왼쪽 벽, 천장
box(T, CH, FZ - BZ, LX - T / 2, CH / 2, (BZ + FZ) / 2);
box(WX - LX, .3, FZ - BZ, (LX + WX) / 2, CH + .15, (BZ + FZ) / 2);
// 천장 조명 레일 + 스포트 기구
for (const z of [-3.2, 2.2]) {
  box(RX - LX - 2, .05, .05, (LX + RX) / 2, CH - .03, z, darkM, false);
  for (const x of [-4.5, -1, 2.5]) { const g = new THREE.Group(); g.position.set(x, CH - .22, z); const c = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, .22, 20), darkM); c.rotation.x = Math.PI / 2; g.add(c); scene.add(g); g.lookAt(x - 1, 0, z - 1.5); }
}
// 계단 (왼쪽 벽을 따라 뒤로 올라감)
const STEPS = 7, SD = .8, SR = .46;
for (let i = 0; i < STEPS; i++) { const h = (STEPS - i) * SR; box(SW, h, SD, LX + SW / 2, h / 2, BZ + SD / 2 + i * SD); }
const IN = 11;
for (let i = 0; i < IN; i++) {
  const h = (STEPS + 1 + i) * SR, k = Math.pow(i / (IN - 1), .7);
  const c = new THREE.Color(0xd0d0d0).lerp(new THREE.Color(0x000000), Math.min(1, .35 + k));
  box(SW, h, SD, LX + SW / 2, h / 2, BZ - T - SD / 2 - i * SD, new THREE.MeshStandardMaterial({ color: c, roughness: 1 }), false);
}
function fadeTex(dark0 = .35) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 4; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, `rgba(0,0,0,${dark0})`); g.addColorStop(.35, 'rgba(0,0,0,.85)'); g.addColorStop(1, '#000');
  x.fillStyle = '#e6e6e6'; x.fillRect(0, 0, 256, 4); x.fillStyle = g; x.fillRect(0, 0, 256, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
{ const L = IN * SD + 1, z0 = BZ - T;
  const side = new THREE.Mesh(new THREE.PlaneGeometry(L, 14), new THREE.MeshStandardMaterial({ map: fadeTex(.6), roughness: 1, side: THREE.DoubleSide }));
  side.rotation.y = Math.PI / 2; side.position.set(LX + .01, 7, z0 - L / 2); side.receiveShadow = true; scene.add(side);
  const side2 = new THREE.Mesh(new THREE.PlaneGeometry(L, 14), new THREE.MeshStandardMaterial({ map: fadeTex(.6), roughness: 1, side: THREE.DoubleSide }));
  side2.rotation.y = -Math.PI / 2; side2.scale.x = -1; side2.position.set(LX + SW - .01, 7, z0 - L / 2); side2.receiveShadow = true; scene.add(side2);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(SW, L), new THREE.MeshStandardMaterial({ map: fadeTex(.5), roughness: 1, side: THREE.DoubleSide }));
  top.material.map.rotation = Math.PI / 2; top.material.map.center.set(.5, .5);
  top.rotation.x = Math.PI / 2; top.position.set(LX + SW / 2, CH, z0 - L / 2); scene.add(top);
  const end = new THREE.Mesh(new THREE.PlaneGeometry(SW, 14), black); end.position.set(LX + SW / 2, 7, z0 - L); scene.add(end);
  // 통로 안에는 햇빛이 들지 않게: 옆·윗면이 그림자를 드리우고, 입구에는 보이지 않는 가림막
  for (const m of [side, side2, top]) m.castShadow = true;
  box(T, CH, T, LX - T / 2, CH / 2, BZ - T / 2);   // 통로 입구 왼쪽 틈(벽 두께만큼 비어 밖이 하얗게 보이던 곳) 메움
  const gate = new THREE.Mesh(new THREE.BoxGeometry(SW, CH, T), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  gate.position.set(LX + SW / 2, CH / 2, BZ - T / 2); gate.castShadow = true; scene.add(gate); }
// 좌대 (세 개를 함께 앞으로)
const PX = 0.6, PZ = 2.6;
const BOXP = { w: 1.75, h: .8 };   // S 좌대 (자리는 아래 AT 의 S)
const DISC = { x: 1.3 + PX, z: -3.0 + PZ, r: 1.7, h: .8 };     // STUDIO 좌대
const TALL = { x: -1.4 + PX, z: -4.4 + PZ, r: .75, h: 2.3 };  // 비너스 좌대
cyl(TALL.r, TALL.h, TALL.x, TALL.z);
cyl(DISC.r, DISC.h, DISC.x, DISC.z);
const boxStand = box(BOXP.w, BOXP.h, BOXP.w, 0, BOXP.h / 2, 0);

/* ---------- 기하학 모빌 (천장에 매달려 천천히 회전) ---------- */
const mob = new THREE.Group(); mob.position.set(4.6, CH, -.4); mob.scale.setScalar(.62); scene.add(mob);
const rod = (len) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, len, 8), rodM); m.castShadow = true; return m; };
const mobM = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: .5, side: THREE.DoubleSide });
const rodM = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: .5 });
const plate = (geo) => { const m = new THREE.Mesh(geo, mobM); m.castShadow = m.receiveShadow = true; return m; };
const wire0 = rod(3.4); wire0.position.y = -1.7; mob.add(wire0);
const arm1 = new THREE.Group(); arm1.position.y = -3.4; mob.add(arm1);
{ const bar = rod(3.6); bar.rotation.z = Math.PI / 2; arm1.add(bar);
  const w = rod(.6); w.position.set(1.8, -.3, 0); arm1.add(w);
  const disc = plate(new THREE.CylinderGeometry(.62, .62, .03, 64)); disc.rotation.x = Math.PI / 2; disc.position.set(1.8, -1.22, 0); arm1.add(disc); }
const arm2 = new THREE.Group(); arm2.position.set(-1.8, -.9, 0); arm1.add(arm2);
{ const w = rod(.9); w.position.y = .45; arm2.add(w);
  const bar = rod(2.6); bar.rotation.z = Math.PI / 2; arm2.add(bar);
  const sq = plate(new THREE.BoxGeometry(.9, .9, .03)); sq.position.set(1.3, -.75, 0); arm2.add(sq);
  const w2 = rod(.3); w2.position.set(1.3, -.15, 0); arm2.add(w2);
  const tri = new THREE.Shape(); tri.moveTo(0, .6); tri.lineTo(.55, -.35); tri.lineTo(-.55, -.35); tri.closePath();
  const tg = plate(new THREE.ExtrudeGeometry(tri, { depth: .03, bevelEnabled: false })); tg.position.set(-1.3, -.85, 0); arm2.add(tg);
  const w3 = rod(.25); w3.position.set(-1.3, -.12, 0); arm2.add(w3); }

/* ---------- 창문 빛: 화면 밖 오른쪽 벽의 큰 창 (그림자만 만드는 보이지 않는 벽) ---------- */
const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
function gbox(w, h, d, x, y, z) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ghost); o.position.set(x, y, z); o.castShadow = true; scene.add(o); }
// 창 두 개: z -2.4~.8, 1.6~4.8 / 높이 2.2~7.2
gbox(.3, 2.2, 40, WX, 1.1, 4); gbox(.3, 3, 40, WX, 8.7, 4);
gbox(.3, 5, 20, WX, 4.7, -12.4); gbox(.3, 5, .8, WX, 4.7, 1.2); gbox(.3, 5, 20, WX, 4.7, 14.8);
for (const z of [-.8, 3.2]) { gbox(.3, 5, .12, WX, 4.7, z); gbox(.3, .12, 3.2, WX, 4.7, z); }
// 새는 빛 막기: 방 앞쪽(카메라 뒤) 열린 면, 천장 위 전체
// (창 바깥쪽 x > WX 로는 넘어가지 않게: 창으로 들어오는 빛은 막지 않음)
gbox(WX - LX + 2, 20, .3, (LX - 2 + WX) / 2, 10, FZ + .3);
gbox(WX - LX + 2, .5, FZ - BZ + 4, (LX - 2 + WX) / 2, CH + .7, (BZ + FZ) / 2);
const sun = new THREE.DirectionalLight(0xffffff);
// 해의 경로: 시작(빛 자국이 화면 왼쪽 아래 밖) → 끝(화면 오른쪽 중간 밖)
const SUN_A = new THREE.Vector3(-1, -.28, .6).normalize(), SUN_B = new THREE.Vector3(-1, -.6, -1.5).normalize();
sun.castShadow = true; sun.shadow.mapSize.set(COARSE ? 1024 : 2048, COARSE ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 90 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xffffff, 0xcccccc); scene.add(hemi);
const fill = new THREE.DirectionalLight(0xffffff); fill.position.set(.12, 1, .62); scene.add(fill);   // 윗면·앞면·옆면이 서로 다른 톤으로 갈리게 하는 보조 빛

/* ---------- 로고 글자 데이터 ---------- */
// 로고 파일(로고 블랙(가로).ai)의 윤곽선 그대로: 133 = 벡터 경로, STUDIO = 픽셀 사각형
const LOGO = {"px":{"S":{"w":10.775,"r":[[2.694,0,2.694,2.694],[5.388,0,2.694,2.694],[8.081,0,2.694,2.694],[0,2.694,2.694,2.694],[2.694,5.388,2.694,2.694],[5.388,5.388,2.694,2.694],[8.081,8.081,2.694,2.694],[0,10.775,2.694,2.694],[2.694,10.775,2.694,2.694],[5.388,10.775,2.694,2.694]],"x0":62.754},"T":{"w":10.775,"r":[[0,0,2.694,2.694],[2.694,0,2.694,2.694],[5.388,0,2.694,2.694],[8.081,0,2.694,2.694],[4.041,2.694,2.694,2.694],[4.041,5.388,2.694,2.694],[4.041,8.081,2.694,2.694],[4.041,10.775,2.694,2.694]],"x0":76.484},"U":{"w":10.775,"r":[[0,0,2.694,2.694],[8.081,0,2.694,2.694],[0,2.694,2.694,2.694],[8.081,2.694,2.694,2.694],[0,5.388,2.694,2.694],[8.081,5.388,2.694,2.694],[0,8.081,2.694,2.694],[8.081,8.081,2.694,2.694],[2.694,10.775,2.694,2.694],[5.388,10.775,2.694,2.694]],"x0":90.051},"D":{"w":10.775,"r":[[0,0,2.694,2.694],[2.694,0,2.694,2.694],[5.388,0,2.694,2.694],[0,2.694,2.694,2.694],[8.081,2.694,2.694,2.694],[0,5.388,2.694,2.694],[8.081,5.388,2.694,2.694],[0,8.081,2.694,2.694],[8.081,8.081,2.694,2.694],[0,10.775,2.694,2.694],[2.694,10.775,2.694,2.694],[5.388,10.775,2.694,2.694]],"x0":103.844},"I":{"w":2.694,"r":[[0,0,2.694,2.694],[0,2.694,2.694,2.694],[0,5.388,2.694,2.694],[0,8.081,2.694,2.694],[0,10.775,2.694,2.694]],"x0":117.453},"O":{"w":10.775,"r":[[2.694,0,2.694,2.694],[5.388,0,2.694,2.694],[0,2.694,2.694,2.694],[8.081,2.694,2.694,2.694],[0,5.388,2.694,2.694],[8.081,5.388,2.694,2.694],[0,8.081,2.694,2.694],[8.081,8.081,2.694,2.694],[2.694,10.775,2.694,2.694],[5.388,10.775,2.694,2.694]],"x0":122.906}},"pxH":13.469,"big":{"d":"M 20.984 25.086 L 20.984 48.004 C 20.984 48.254 20.777 48.461 20.523 48.461 L 15.492 48.461 C 15.238 48.461 15.035 48.254 15.035 48.004 L 15.035 35.684 C 15.133 34.031 15.051 32.793 14.902 32.355 C 14.77 31.965 14.527 31.738 14.527 31.738 C 14.527 31.738 14.383 31.605 14.176 31.508 C 13.785 31.332 12.809 31.211 11.516 31.223 L 10.926 31.223 L 10.926 28.801 C 10.926 28.59 11.078 28.41 11.281 28.363 C 13.902 27.738 15.922 26.547 17.348 24.793 C 17.43 24.688 17.559 24.625 17.691 24.625 L 20.523 24.625 C 20.777 24.625 20.984 24.832 20.984 25.086 Z M 36.875 34.508 C 36.594 34.707 36.613 35.121 36.918 35.293 C 37.441 35.586 37.855 35.969 38.164 36.449 C 38.602 37.141 38.824 38.766 38.824 41.316 C 38.824 43.211 38.609 44.684 38.176 45.73 C 37.746 46.773 37 47.57 35.938 48.113 C 34.879 48.66 33.52 48.934 31.859 48.934 C 29.977 48.934 28.496 48.617 27.422 47.984 C 26.348 47.348 25.641 46.574 25.301 45.656 C 24.961 44.738 24.793 43.145 24.793 40.879 L 24.793 39.461 C 24.793 39.203 25.004 38.996 25.258 38.996 L 30.277 38.996 C 30.535 38.996 30.742 39.203 30.742 39.461 L 30.742 42.867 C 30.742 43.898 30.805 44.555 30.926 44.832 C 31.047 45.113 31.32 45.25 31.742 45.25 C 32.203 45.25 32.508 45.074 32.656 44.723 C 32.805 44.367 32.875 43.445 32.875 41.953 L 32.875 40.305 C 32.875 39.391 32.773 38.727 32.566 38.301 C 32.359 37.879 32.059 37.605 31.656 37.473 C 31.309 37.355 30.68 37.285 29.77 37.254 C 29.52 37.246 29.313 37.043 29.313 36.789 L 29.313 34.246 C 29.313 33.988 29.527 33.785 29.781 33.781 C 30.922 33.77 31.641 33.719 31.934 33.621 C 32.27 33.512 32.508 33.277 32.656 32.914 C 32.805 32.551 32.875 31.98 32.875 31.207 L 32.875 29.883 C 32.875 29.047 32.793 28.496 32.617 28.23 C 32.449 27.969 32.18 27.836 31.816 27.836 C 31.402 27.836 31.121 27.973 30.969 28.254 C 30.816 28.535 30.742 29.129 30.742 30.043 L 30.742 31.535 C 30.742 31.793 30.535 32 30.277 32 L 25.258 32 C 25.004 32 24.793 31.793 24.793 31.535 L 24.793 29.969 C 24.793 27.691 25.313 26.156 26.355 25.355 C 27.395 24.555 29.047 24.156 31.316 24.156 C 34.152 24.156 36.078 24.711 37.086 25.816 C 38.098 26.926 38.602 28.465 38.602 30.438 C 38.602 31.77 38.422 32.734 38.059 33.328 C 37.801 33.746 37.406 34.141 36.875 34.508 Z M 54.734 34.496 C 54.445 34.699 54.469 35.125 54.777 35.301 C 55.293 35.594 55.703 35.977 56.004 36.449 C 56.445 37.141 56.668 38.766 56.668 41.316 C 56.668 43.215 56.449 44.684 56.02 45.73 C 55.586 46.773 54.84 47.57 53.781 48.117 C 52.719 48.66 51.363 48.934 49.703 48.934 C 47.82 48.934 46.34 48.617 45.266 47.984 C 44.188 47.352 43.484 46.574 43.145 45.656 C 42.805 44.738 42.637 43.145 42.637 40.879 L 42.637 39.473 C 42.637 39.207 42.848 38.996 43.113 38.996 L 48.105 38.996 C 48.371 38.996 48.586 39.207 48.586 39.473 L 48.586 42.867 C 48.586 43.898 48.645 44.551 48.766 44.832 C 48.891 45.113 49.164 45.254 49.586 45.254 C 50.047 45.254 50.352 45.074 50.496 44.723 C 50.645 44.367 50.719 43.445 50.719 41.953 L 50.719 40.305 C 50.719 39.391 50.613 38.727 50.41 38.305 C 50.203 37.879 49.898 37.605 49.496 37.469 C 49.152 37.355 48.527 37.285 47.625 37.254 C 47.367 37.246 47.156 37.035 47.156 36.777 L 47.156 34.258 C 47.156 33.996 47.371 33.781 47.637 33.781 C 48.77 33.77 49.48 33.715 49.777 33.621 C 50.109 33.512 50.352 33.277 50.496 32.914 C 50.645 32.551 50.719 31.98 50.719 31.207 L 50.719 29.883 C 50.719 29.047 50.633 28.496 50.461 28.234 C 50.289 27.969 50.023 27.836 49.66 27.836 C 49.246 27.836 48.965 27.977 48.813 28.254 C 48.66 28.535 48.586 29.129 48.586 30.043 L 48.586 31.523 C 48.586 31.789 48.371 32 48.105 32 L 43.113 32 C 42.848 32 42.637 31.789 42.637 31.523 L 42.637 29.969 C 42.637 27.691 43.156 26.152 44.195 25.355 C 45.238 24.555 46.891 24.156 49.156 24.156 C 51.992 24.156 53.918 24.711 54.93 25.816 C 55.941 26.926 56.445 28.465 56.445 30.438 C 56.445 31.77 56.266 32.734 55.902 33.328 C 55.648 33.742 55.258 34.133 54.734 34.496 Z","x0":10.926,"y0":24.156,"w":45.742,"h":24.778},"pxX0":62.754};
/* ---------- 비너스 흉상: 사진을 오려 살짝 볼록한 부조로 세움 ----------
   venus_photo.png = 배경 지운 사진(명암을 절반쯤 눌러 둠), venus_depth.png = 윤곽에서 둥글게 부풀린 깊이 */
let venusMat = null;
const venusReady = new Promise(res => {
  const HGT = 1.75;                                  // 받침 포함 높이
  const g = new THREE.Group(); g.name = 'venus'; g.position.set(TALL.x, TALL.h, TALL.z);
  g.rotation.y = Math.atan2(CAM.x - TALL.x, CAM.z - TALL.z); scene.add(g);
  const cvT = document.createElement('canvas'), tex = new THREE.CanvasTexture(cvT);
  const photo = new Image(); photo.onload = () => {   // 얼굴 명암을 키워 망점에서도 눈·코·입이 보이게
    cvT.width = photo.width; cvT.height = photo.height; const c = cvT.getContext('2d'); c.drawImage(photo, 0, 0);
    const im = c.getImageData(0, 0, cvT.width, cvT.height), a = im.data, ls = [];
    for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 128) ls.push(a[i]);
    ls.sort((x, y) => x - y); const lo = ls[ls.length * .04 | 0], hi = ls[ls.length * .9 | 0];
    for (let i = 0; i < a.length; i += 4) { const v = 45 + 210 * clamp((a[i] - lo) / (hi - lo)); a[i] = a[i + 1] = a[i + 2] = v; }
    c.putImageData(im, 0, 0); tex.dispose(); tex.needsUpdate = true;
  }; photo.src = 'venus_photo.png';
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const img = new Image();
  img.onload = () => {
    const W = img.width, H = img.height, cv = document.createElement('canvas');
    cv.width = W; cv.height = H; const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
    const px = cx.getImageData(0, 0, W, H).data;
    const wW = HGT * W / H, DEP = wW * .34, SX = 130, SY = Math.round(SX * H / W);
    const geo = new THREE.PlaneGeometry(wW, HGT, SX, SY), pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = Math.round(uv.getX(i) * (W - 1)), y = Math.round((1 - uv.getY(i)) * (H - 1));
      pos.setZ(i, px[(y * W + x) * 4] / 255 * DEP);
    }
    geo.translate(0, HGT / 2, 0); geo.computeVertexNormals();
    // 석고는 그늘에서도 벽보다 살짝 밝게 읽히도록 사진 자체를 약하게 발광
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .5, roughness: .92, emissive: 0xffffff, emissiveMap: tex });
    venusMat = mat;
    const front = new THREE.Mesh(geo, mat), back = new THREE.Mesh(geo, mat);
    back.scale.z = -.5;                               // 뒤쪽은 얕게 막아 그림자도 덩어리로 떨어지게
    for (const m of [front, back]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    res();
  };
  img.onerror = () => res(); img.src = 'venus_depth.png';
});

/* ---------- 글자 등장: 순서대로 하나씩 서서히 나타남 (접속 시 한 번, 다시보기로 재생) ---------- */
const INK = { start: .9, gap: .42, dur: .42 };   // S·T·U·D·I·O 가 한 글자씩 차례로 서서히 나타남
const inkProg = (t, i) => ss(0, 1, (t - INK.start - i * INK.gap) / INK.dur);

/* ---------- 화면 위 평면 글자 133 (배치 기준 이미지 1013×677) ---------- */
const REF = { w: 1013, h: 677 };
const TYPE = [                                   // [글자, 왼쪽, 위, 높이]  (기준 이미지 픽셀)
  ['1', 21, 28, 110], ['3a', 94, 28, 110], ['3b', 184, 28, 110],        // STUDIO 글자 높이(약 107)와 비슷하게
];
// STUDIO: 바닥이나 좌대 윗면에 세움. [글자, 높이, 왼쪽, 위] (기준 이미지 픽셀). 왼쪽·위는 AT 에 자리가 없을 때만 쓰임
const SPOTS = [ ['S', 108], ['T', 106], ['U', 107], ['D', 107, 531, 392], ['I', 107, 679, 435], ['O', 107, 798, 531] ];
const typeEl = $('#type');
const typeSvgs = LOGO.big.d.trim().split(/(?=M)/).map(d => {   // 로고 벡터에서 숫자 하나씩
  const xs = d.match(/-?\d+\.?\d*/g).map(Number).filter((_, k) => k % 2 === 0);
  const x0 = Math.min(...xs), w = Math.max(...xs) - x0, { y0, h } = LOGO.big;
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', `${x0} ${y0} ${w} ${h}`); el.setAttribute('preserveAspectRatio', 'none');
  el.innerHTML = `<path d="${d}"/>`; el.dataset.ar = w / h;
  typeEl.appendChild(el); return el;
});
function layoutType() {
  const W = innerWidth, H = VH(), k = Math.min(W / REF.w, H / REF.h);
  TYPE.forEach(([, x, y, h], i) => {
    const el = typeSvgs[i], hh = h * k;
    el.style.left = (x / REF.w * W) + 'px'; el.style.top = (y / REF.h * H) + 'px';
    el.style.height = hh + 'px'; el.style.width = (hh * el.dataset.ar) + 'px';
  });
}

/* ---------- STUDIO 입체 글자: 화면 배치 → 공간 속 자리 찾기 ---------- */
const letterM = new THREE.MeshBasicMaterial({ color: 0x0b0b0b });   // 빛에 회색으로 뜨지 않는 순수 검정 (그림자는 드리움)
function makeLetter(ch) {                          // 높이 1, 바닥 중앙이 원점. 로고 픽셀 한 칸 = 상자 하나
  const L = LOGO.px[ch], s = 1 / LOGO.pxH, g = new THREE.Group();
  for (const [rx, ry, rw, rh] of L.r) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(rw * s * 1.01, rh * s * 1.01, 1), letterM); o.castShadow = o.receiveShadow = true;
    o.position.set((rx + rw / 2 - L.w / 2) * s, (LOGO.pxH - Math.max(0, ry) - rh / 2) * s, 0); g.add(o);
  }
  scene.add(g); return g;
}
const spotLetters = SPOTS.map(([ch]) => makeLetter(ch));
const ray = new THREE.Raycaster();
function worldTargets() {
  const out = [];
  scene.traverse(o => {
    if (!o.isMesh || o.material.colorWrite === false) return;
    for (let p = o; p; p = p.parent) if (p === mob || p.name === 'venus' || spotLetters.includes(p)) return;
    out.push(o);
  });
  return out;
}
// 공간 속에 자리를 고정한 글자 (S는 상자 좌대 윗면이고, 좌대도 S를 따라 옮겨짐. 133은 세로 화면에서만 계단 통로 왼쪽 벽)
const at = (x, y, z) => new THREE.Vector3(x, y, z);
const AT = {
  wide: { S: at(-2.95, BOXP.h, 2.75), T: at(-.75, 0, 3.5), U: at(-1.04, 0, .89) },
  tall: { 133: at(-8, 5.76, -3.73), S: at(-2.3, BOXP.h, 1.75), T: at(-.48, 0, 2.41), U: at(-.81, 0, .03), I: at(4.02, 0, 1.4), O: at(5.6, 0, 2.04) },
};
// 세로 화면: 문이 화면 안에 들어오도록 카메라를 오른쪽으로 살짝 옮김
const PAN = new THREE.Vector3(), _tgt = new THREE.Vector3();
const isPortrait = () => innerWidth / VH() < .8;
const toScreen = v => { const p = v.clone().project(camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * VH()]; };
function placeLetters() {
  const W = innerWidth, H = VH(), k = Math.min(W / REF.w, H / REF.h);
  const tall = isPortrait(), fixed = tall ? AT.tall : AT.wide;
  boxStand.position.x = fixed.S.x; boxStand.position.z = fixed.S.z;
  PAN.set(0, 0, 0);
  if (tall) PAN.subVectors(TARGET, CAM).cross(camera.up).setY(0).normalize().multiplyScalar(.55);
  camera.position.copy(CAM).add(PAN); camera.lookAt(_tgt.copy(TARGET).add(PAN)); camera.updateMatrixWorld(); scene.updateMatrixWorld(true);
  if (tall) {                                      // 133 묶음을 표시 지점 가운데에
    const s133 = .88, x0 = TYPE[0][1], hh = TYPE[0][3] * k * s133;   // 133: 계단 통로 왼쪽 벽 (공간 속 지점), 세로 화면에선 조금 작게
    const last = typeSvgs[2], wAll = (TYPE[2][1] - x0) * k * s133 + hh * last.dataset.ar;
    let [px, py] = toScreen(fixed[133]); px = Math.max(px, 12 + wAll / 2);
    TYPE.forEach(([, x], i) => { const el = typeSvgs[i]; el.style.left = (px - wAll / 2 + (x - x0) * k * s133) + 'px'; el.style.top = (py - hh / 2) + 'px'; el.style.height = hh + 'px'; el.style.width = (hh * el.dataset.ar) + 'px'; });
  }
  scene.getObjectByName('venus')?.scale.setScalar(tall ? 1.35 : 1);   // 세로 화면에서는 조각상을 조금 크게
  const targets = worldTargets(), fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
  SPOTS.forEach(([ch, h, x, y], i) => {
    const g = spotLetters[i], L = LOGO.px[ch];
    const hPx = h * k;
    let [cx, by] = fixed[ch] ? toScreen(fixed[ch]) : [x / REF.w * W + hPx * L.w / LOGO.pxH / 2, y / REF.h * H + hPx], hit = null;
    // 글자 바닥 중앙 아래의 면 찾기: 윗면(바닥·좌대 위)이 아니면 조금씩 아래로 내려가며 찾음
    for (let step = 0; step < 40 && !hit; step++, by += 4) {
      ray.setFromCamera(new THREE.Vector2(cx / W * 2 - 1, -(by / H * 2 - 1)), camera);
      const hs = ray.intersectObjects(targets, false);
      if (hs.length) { const n = hs[0].face.normal.clone().transformDirection(hs[0].object.matrixWorld); if (n.y > .7) hit = hs[0].point; }
    }
    if (!hit) { g.visible = false; g.userData.off = true; return; }
    const d = hit.clone().sub(camera.position).dot(fwd);
    let hW = hPx / H * 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    g.position.copy(hit); g.position.y += .002;
    g.rotation.set(0, Math.atan2(camera.position.x - hit.x, camera.position.z - hit.z), 0);
    const dep = Math.min(.08, hW * .1);
    g.scale.set(hW, hW, dep); g.updateMatrixWorld();
    // 위에서 내려다봐서 짧아 보이는 만큼 한 번 보정
    const top = new THREE.Vector3(0, 1, 0).applyMatrix4(g.matrixWorld).project(camera), bot = hit.clone().project(camera);
    const seen = (top.y - bot.y) / 2 * H; if (seen > 1) { hW *= hPx / seen; g.scale.set(hW, hW, dep); }
    g.visible = true; g.userData.off = false;
  });
}

function fit() {
  layoutType();
  const a = innerWidth / VH(); camera.aspect = a;
  const hf = THREE.MathUtils.degToRad(40);
  camera.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / a)), 26, 58);
  camera.updateProjectionMatrix();
  placeLetters();
}
fit(); addEventListener('resize', fit);

/* ---------- 상호작용 ---------- */
let mx = 0, my = 0, sx = 0, sy = 0;
addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = -(e.clientY / VH() * 2 - 1); });
document.addEventListener('mouseleave', () => { mx = my = 0; });

/* ---------- 인쇄 효과: 화면을 잉크·모래·종이 세 색의 망점(디더)으로 ---------- */
const DPR = window.devicePixelRatio || 1;
const CELL = Math.max(1, Math.round((COARSE ? 1 : 1.4) * DPR)) / DPR;   // 망점 한 칸(화면 px). 기기 픽셀에 딱 맞춰 번지지 않게
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); const rt0 = rt.clone();
function sizeView() {                              // 그림은 망점 개수만큼만 그리고, 화면에는 또렷하게 확대
  const w = Math.ceil(innerWidth / CELL), h = Math.ceil(VH() / CELL);
  renderer.setSize(w, h, false); rt.setSize(w, h); rt0.setSize(w, h);
  Object.assign(renderer.domElement.style, { width: w * CELL + 'px', height: h * CELL + 'px' });
}
sizeView(); addEventListener('resize', sizeView);
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), postScene = new THREE.Scene();
const post = new THREE.ShaderMaterial({ depthTest: false, toneMapped: false,
  uniforms: { t: { value: rt.texture }, t0: { value: rt0.texture }, uMix: { value: 0 }, uExp: { value: 1 } },
  vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `uniform sampler2D t, t0; uniform float uExp, uMix; varying vec2 v;
  float b2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
  float b4(vec2 a){ return b2(.5 * a) * .25 + b2(a); }
  float b8(vec2 a){ return b4(.5 * a) * .25 + b2(a); }
  vec3 dots(sampler2D src){
    float l = dot(texture2D(src, v).rgb, vec3(.2126, .7152, .0722)) * uExp * .6;
    l = clamp(l * (2.51 * l + .03) / (l * (2.43 * l + .59) + .14), 0., 1.); l = pow(l, 1. / 2.2);
    vec3 ink = vec3(20., 20., 20.) / 255., sand = vec3(198., 179., 143.) / 255., paper = vec3(246., 240., 226.) / 255.;
    float d = b8(v * vec2(textureSize(t, 0))) * .98 + .01;
    vec3 c = l < .5 ? (smoothstep(.04, .47, l) > d ? sand : ink) : (smoothstep(.53, .88, l) > d ? paper : sand);
    return c; }
  void main(){
    vec3 c = uMix >= 1. ? dots(t) : uMix <= 0. ? dots(t0) : mix(dots(t0), dots(t), uMix);
    gl_FragColor = vec4(c, 1.); }` });
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));

/* ---------- 루프 ---------- */
const t0 = performance.now();
let lastT = 0, inkBase = 0;                       // inkBase: 다시보기를 누르면 글자 등장을 처음부터
let enterReady = false, moved = false;            // enterReady: STUDIO가 다 나타나 들어갈 수 있는 상태
const enterEl = $('#enter');
// 문 안쪽 면 위의 글자 자리 (아래쪽). 네 모서리를 화면에 투영해 원근 그대로 붙임
const ENTER_Q = [[-.62, .78], [.62, .78], [.62, .55], [-.62, .55]].map(([x, y]) => new THREE.Vector3(DX + x, y, BZ - T - .04));
const _q = new THREE.Vector3();
function quadMatrix(w, h, p) {                     // 직사각형(w×h) → 화면 사각형 p 로 보내는 CSS matrix3d
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / den, hh = (dx1 * dy3 - dx3 * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3;
  return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${hh / h},0,0,1,0,${x0},${y0},0,1)`;
}
$('#replay').addEventListener('click', () => { inkBase = lastT - (INK.start - .35); });
function frame(now, opts = {}) {
  const t = opts.t ?? (now - t0) / 1000;
  // 모빌: 공기에 흔들리듯 천천히, 팔마다 다른 속도
  mob.rotation.y = t * .22 + Math.sin(t * .31) * .4;
  arm2.rotation.y = -t * .41 + Math.sin(t * .53) * .6;
  arm1.rotation.z = Math.sin(t * .7) * .025;
  // 햇빛: 20초 동안 왼쪽 아래 → 오른쪽으로 지나가고, 1.5초 어두웠다가 반복
  const PASS = 20, CYC = 21.5;
  const tc = opts.phase != null ? opts.phase * PASS : (t + 1.5) % CYC;
  const ph = clamp(tc / PASS);
  const k = tc > PASS ? 0 : ss(0, .1, ph) * (1 - ss(.9, 1, ph));
  sun.position.copy(SUN_A).lerp(SUN_B, ph).normalize().multiplyScalar(-40);
  sun.intensity = 17 * k; hemi.intensity = .28 + .06 * k; fill.intensity = .62 + .1 * k;
  if (venusMat) venusMat.emissiveIntensity = .5 + .1 * k;   // 어두울 때는 흉상도 다른 기물처럼 어둡게
  // 글자 등장: 133은 고정, S T U D I O만 하나씩
  lastT = t;
  const tk = opts.ink ?? (t - inkBase);
  const inkN = clamp(Math.floor((tk - INK.start) / INK.gap), 0, 5), inkP = inkProg(tk, inkN);   // 지금 나타나는 글자 번호와 그 진행(0~1)
  // 작업 보러가기: STUDIO 마지막 글자가 다 나오는 즉시 문 안에 등장하고 바로 누를 수 있음
  const wasReady = enterReady; enterReady = tk > INK.start + 5 * INK.gap + INK.dur;
  if (enterReady && !wasReady && view === 'home' && !COARSE && moved) document.body.classList.toggle('hot', overDoor());   // 마우스가 이미 문 위에 있으면 바로 손 모양
  document.body.classList.toggle('live', enterReady); enterEl.classList.toggle('on', enterReady);
  if (!enterReady) enterEl.classList.remove('hot');
  // 인트로: 빛이 확 들어왔다가 자리 잡음
  const it = opts.intro ?? clamp(t / 2.4);
  renderer.toneMappingExposure = 1 + 2.2 * (1 - easeOut(it));
  // 카메라: 마우스를 살짝 따라감
  if (COARSE) { mx = .55 * Math.sin(t * Math.PI * 2 / 16); my = .12 * Math.sin(t * Math.PI * 2 / 23); }   // 손 없이 천천히 흔들림
  sx += (mx - sx) * .05; sy += (my - sy) * .05;
  camera.position.set(CAM.x + PAN.x - sx * .7 + sy * .1, CAM.y + sy * .35, CAM.z + PAN.z + sx * .6); camera.lookAt(_tgt.copy(TARGET).add(PAN));
  // 문구를 문 가운데에 붙임 (시점이 움직여도 문을 따라감)
  camera.updateMatrixWorld();
  const pts = ENTER_Q.map(v => { _q.copy(v).project(camera); return [(_q.x + 1) / 2 * innerWidth, (1 - _q.y) / 2 * VH()]; });
  enterEl.style.transform = quadMatrix(240, 44, pts);
  // 지금 글자가 없는 장면과 있는 장면을 각각 망점으로 만든 뒤 부드럽게 겹침 → 점이 하나씩 켜지지 않고 글자째 스르륵 나타남
  const draw = (to, n) => { spotLetters.forEach((g, i) => { g.visible = i < n && !g.userData.off; }); renderer.setRenderTarget(to); renderer.render(scene, camera); };
  if (inkP < 1) draw(rt0, inkN);
  if (inkP > 0) draw(rt, inkN + 1);
  spotLetters.forEach(g => { g.visible = !g.userData.off; });
  renderer.setRenderTarget(null); post.uniforms.uMix.value = inkP;
  post.uniforms.uExp.value = renderer.toneMappingExposure; renderer.render(postScene, postCam);
}
$('#veil').classList.add('off'); document.body.classList.add('ready');
/* ---------- 문 클릭 → 작업물 화면 ---------- */
let view = 'home';
const worksEl = $('#works');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function goWorks() {
  if (view !== 'home') return; document.body.classList.remove('hot');
  view = 'works';                                  // 첫 화면은 이 순간 그대로 멈춤
  $('#haze').classList.add('on');                  // 화면 전체가 함께 서서히 바뀜
  worksEl.hidden = false; stepWorks(); void worksEl.offsetWidth;
  worksEl.classList.add('in');
  await wait(950);
}
async function goHome() {
  if (view !== 'works') return;
  worksEl.classList.remove('in'); $('#haze').classList.remove('on');   // 화면 전체가 함께 서서히 첫 화면으로
  await wait(950);
  worksEl.hidden = true; view = 'home';         // 전시장이 다시 움직임
}
// 누르면 작업물 화면으로 가는 것: 문, 비너스 흉상, STUDIO 글자
let clickTargets = null;
function overDoor(nx = mx, ny = my) {
  if (!clickTargets) { clickTargets = worldTargets(); scene.traverse(o => { if (o.isMesh && (o.parent?.name === 'venus' || spotLetters.includes(o.parent))) clickTargets.push(o); }); }
  ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
  const h = ray.intersectObjects(clickTargets, false)[0];
  return !!h && (h.object === door || h.object.parent?.name === 'venus' || spotLetters.includes(h.object.parent));
}
addEventListener('pointermove', () => {
  moved = true;
  if (view === 'home' && enterReady) document.body.classList.toggle('hot', overDoor());
});
$('#stage').addEventListener('click', e => { if (enterReady && view === 'home' && overDoor(e.clientX / innerWidth * 2 - 1, -(e.clientY / VH() * 2 - 1))) go('work'); });
enterEl.addEventListener('click', () => { if (enterReady) go('work'); });
// 휴대폰: 글자가 다 나타난 뒤에는 화면 어디를 탭해도 작업물 화면으로 (다시보기 아이콘 제외)
document.addEventListener('click', e => { if ((COARSE || NOGL) && view === 'home' && (enterReady || NOGL) && !e.target.closest('#replay, #works, #footGo')) go('work'); });
enterEl.addEventListener('pointerenter', () => enterEl.classList.add('hot')); enterEl.addEventListener('pointerleave', () => enterEl.classList.remove('hot'));
typeEl.addEventListener('click', () => { if (enterReady) go('work'); });        // 133
$('#footGo').addEventListener('click', e => { e.preventDefault(); go('work'); });
$('#toHome').addEventListener('click', e => { e.preventDefault(); go(''); });
// About / Work / Contact
function showPane(name, instant) {
  worksEl.querySelectorAll('nav > button').forEach(b => b.classList.toggle('on', b.dataset.pane === name));
  $('#sub').classList.toggle('idle', name !== 'work');   // Design·Website는 항상 보이고, 다른 화면에서는 선택 표시(밑줄)만 뺌
  worksEl.querySelectorAll('.pane').forEach(p => { const off = p.id !== 'pane-' + name; p.classList.toggle('off', off); p.inert = off; });
}
worksEl.querySelectorAll('nav > button').forEach(b => b.addEventListener('click', () => go(b.dataset.pane)));
// 가로 스크롤: 휠(세로) → 가로, 끌어서 넘기기, 위치 표시
const track = $('#track'), count = $('#count'), barfill = $('#barfill');
let goal = 0, cur = 0;
track.addEventListener('wheel', e => { if (detail.classList.contains('on')) return; e.preventDefault(); goal = clamp(goal + (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX), 0, track.scrollWidth - track.clientWidth); }, { passive: false });
let dragX = null, dragGoal = 0;
track.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; dragX = e.clientX; dragGoal = goal; track.setPointerCapture(e.pointerId); });
track.addEventListener('pointermove', e => { if (dragX === null) return; goal = clamp(dragGoal - (e.clientX - dragX) * 1.4, 0, track.scrollWidth - track.clientWidth); });
track.addEventListener('pointerup', () => { dragX = null; });
const MQ_SMALL = matchMedia('(max-width:700px)');
function stepWorks() {
  if (MQ_SMALL.matches) cur = goal = track.scrollLeft;          // 휴대폰: 손가락 스크롤 그대로
  else { cur += (goal - cur) * .12; if (Math.abs(goal - cur) < .5) cur = goal; track.scrollLeft = cur; }
  const max = Math.max(1, track.scrollWidth - track.clientWidth), cards = track.children.length;
  barfill.style.transform = `translateX(${(cur / max) * (100 / (1 / cards) - 100)}%)`;
  const n = Math.min(cards, 1 + Math.round(cur / max * (cards - 1)));
  const txt = String(n).padStart(2, '0') + ' / ' + String(cards).padStart(2, '0'); if (count.textContent !== txt) count.textContent = txt;
}

requestAnimationFrame(function loop(now) { if (view === 'home') frame(now); else stepWorks(); requestAnimationFrame(loop); });

/* ---------- 작업물 ---------- */
// 내용은 content.json 에서. 선택 항목: year '2027'(없으면 2026), text [['Background', '…'], …], credit '협업·촬영 등', more [['이름', '4/5', '' 또는 'w'(넓게), 'works/파일명.jpg'], …]
const toWork = (r, base, label) => ({ year: '2026', text: [], credit: '',
  thumb: `works/${r.img}_t.jpg`, ...base, ...r,
  imgs: [[label, String(r.ar || base.ar), 'w', r.src || `works/${r.img}.jpg`], ...(r.more || [])] });
const DESIGN = CONTENT.design.map(r => toWork(r, { cat: 'design', category: 'Poster' }, 'Main Visual'));
const WEB = CONTENT.web.map(r => toWork(r, { cat: 'web', category: 'Website', ar: 1.6, scope: '기획, UI 디자인, 개발, 배포' }, 'Main Screen'));
const WORKS = [...DESIGN, ...WEB];
let curCat = 'design';
const listOf = cat => WORKS.map((w, i) => i).filter(i => WORKS[i].cat === cat);
const ph = (w, k, hero) => { const [label, ar, wide, src] = w.imgs[k];
  return `<div class="ph${hero ? ' hero' : ''}${wide ? ' w' : ''}${w.dark ? ' dark' : ''}" style="--bg:${w.bg};aspect-ratio:${ar}" data-k="${k}"><img src="${src}" alt="${esc(w.title)} — ${esc(label)}" loading="lazy"></div>`; };
function renderCards() {
  const ids = listOf(curCat);
  track.innerHTML = ids.map(i => { const w = WORKS[i];
    return `<article class="card${w.ar > 1 ? ' wide' : ''}" data-i="${i}" style="--ar:${w.ar}"><div class="thumb" style="background:${w.bg}"><img src="${esc(w.thumb)}" alt="${esc(w.title)}" loading="lazy"></div><h3>${esc(w.title)}</h3><p>${esc(w.year)} · ${esc(w.category)}${w.fictional ? ' · 가상 프로젝트' : ''}</p></article>`; }).join('');
  barfill.style.width = (100 / Math.max(1, ids.length)) + '%';
  goal = cur = 0; track.scrollLeft = 0; stepWorks();
}
$('#workN').textContent = WORKS.length; $('#nDesign').textContent = DESIGN.length; $('#nWeb').textContent = WEB.length;
function showCat(cat) {
  if (cat === curCat) return;
  curCat = cat; worksEl.querySelectorAll('.sub button').forEach(b => b.classList.toggle('on', b.dataset.cat === cat));
  track.style.opacity = 0; setTimeout(() => { renderCards(); track.style.opacity = 1; }, 220);
}
worksEl.querySelectorAll('.sub button').forEach(b => b.addEventListener('click', () => go(b.dataset.cat === 'web' ? 'website' : 'work')));
renderCards();

/* ---------- 상세 팝업 ---------- */
const detail = $('#detail'), dIn = $('#dIn');
let curWork = -1;
function openWork(i) {
  const w = WORKS[i]; curWork = i;
  const ids = listOf(w.cat), p = ids.indexOf(i), pi = ids[(p + ids.length - 1) % ids.length], ni = ids[(p + 1) % ids.length];
  const site = w.url ? `<dt>Site</dt><dd><a href="${esc(w.url)}" target="_blank" rel="noopener">Visit ↗</a></dd>` : '';
  dIn.innerHTML = `
    ${ph(w, 0, true)}
    <div class="d-head"><h2>${esc(w.title)}</h2><p>${esc(w.summary)}</p></div>
    <div class="d-body${w.imgs.length > 1 ? '' : ' solo'}">
      <div class="d-info">
        <dl><dt>Year</dt><dd>${esc(w.year)}</dd>${w.client ? `<dt>Client</dt><dd>${esc(w.client)}</dd>` : ''}<dt>Category</dt><dd>${esc(w.category)}</dd>${w.scope ? `<dt>Scope</dt><dd>${esc(w.scope)}</dd>` : ''}${site}</dl>
        ${w.text.length ? `<div class="txt">${w.text.map(([h, p]) => `<p><b>${h}</b>${p}</p>`).join('')}</div>` : ''}
        ${w.credit ? `<p class="cred">${w.credit}</p>` : ''}
      </div>
      ${w.imgs.length > 1 ? `<div class="d-imgs">${w.imgs.slice(1).map((_, k) => ph(w, k + 1)).join('')}</div>` : ''}
    </div>
    <div class="d-nav"><button data-go="${pi}">← Prev<b>${esc(WORKS[pi].title)}</b></button><button data-go="${ni}">Next →<b>${esc(WORKS[ni].title)}</b></button></div>`;
  dIn.scrollTop = 0;
  detail.classList.add('on'); fitTitle(); worksEl.classList.add('under'); detail.setAttribute('aria-hidden', 'false');
}
function fitTitle() {                              // 작품 제목: 한 줄에 들어갈 때까지 글자를 줄임
  const h = dIn.querySelector('.d-head h2'); if (!h || curWork < 0) return;
  const im = dIn.querySelector('.hero img'), cs = getComputedStyle(im), pad = parseFloat(cs.paddingLeft);   // 화면에 보이는 포스터 폭을 재서 글 폭으로 씀
  dIn.style.setProperty('--pw', Math.floor(Math.min(im.clientWidth - pad * 2, (im.clientHeight - pad * 2) * WORKS[curWork].ar)) + 'px');
  h.style.fontSize = ''; let s = parseFloat(getComputedStyle(h).fontSize);
  while (h.scrollWidth > h.clientWidth && s > 16) h.style.fontSize = (s -= 1) + 'px';
}
addEventListener('resize', fitTitle);
function closeWork() { worksEl.classList.remove('under'); detail.classList.remove('on'); detail.setAttribute('aria-hidden', 'true'); curWork = -1; }
let downX = 0;
track.addEventListener('pointerdown', e => { downX = e.clientX; }, true);
track.addEventListener('click', e => { const c = document.elementFromPoint(e.clientX, e.clientY)?.closest('.card'); if (c && Math.abs(e.clientX - downX) < 6) go('work-' + WORKS[+c.dataset.i].img); });
detail.addEventListener('click', e => { if (e.target === detail) leaveWork(); });
$('#dClose').addEventListener('click', leaveWork);
dIn.addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g) { go('work-' + WORKS[+g.dataset.go].img); return; }
  const p = e.target.closest('.ph'); if (p) openLb(+p.dataset.k);
});

/* ---------- 이미지 크게 보기 ---------- */
const lb = $('#lb'), lbStage = $('#lbStage'); let lbK = 0;
function openLb(k) { lbK = k; drawLb(); lb.classList.add('on'); lb.setAttribute('aria-hidden', 'false'); }
function closeLb() { lb.classList.remove('on'); lb.setAttribute('aria-hidden', 'true'); }
function drawLb() {
  const w = WORKS[curWork], n = w.imgs.length; lbK = (lbK + n) % n;
  const [label, ar] = w.imgs[lbK], [a, b = 1] = String(ar).split('/').map(Number), r = a / b;
  const maxW = innerWidth * .86, maxH = VH() * .8, W = Math.min(maxW, maxH * r);
  lbStage.innerHTML = ph(w, lbK); lbStage.firstChild.style.width = W + 'px';
  $('#lbCnt').textContent = String(lbK + 1).padStart(2, '0') + ' / ' + String(n).padStart(2, '0');
  $('#lbCap').textContent = w.title + ' — ' + label;
  ['#lbP', '#lbN', '#lbCnt'].forEach(s => { $(s).style.display = n > 1 ? '' : 'none'; });
}
$('#lbX').addEventListener('click', closeLb);
$('#lbP').addEventListener('click', () => { lbK--; drawLb(); });
$('#lbN').addEventListener('click', () => { lbK++; drawLb(); });
lb.addEventListener('click', e => { if (e.target === lb) closeLb(); });
addEventListener('keydown', e => {
  if (lb.classList.contains('on')) { if (e.key === 'Escape') closeLb(); if (e.key === 'ArrowLeft') { lbK--; drawLb(); } if (e.key === 'ArrowRight') { lbK++; drawLb(); } return; }
  if (detail.classList.contains('on') && e.key === 'Escape') leaveWork();
});
addEventListener('resize', () => { if (lb.classList.contains('on')) drawLb(); });

// 크게 보기: 손가락으로 밀어서 넘기기
let lbX0 = null;
lb.addEventListener('touchstart', e => { lbX0 = e.touches[0].clientX; }, { passive: true });
lb.addEventListener('touchend', e => { if (lbX0 === null) return; const dx = e.changedTouches[0].clientX - lbX0; lbX0 = null; if (Math.abs(dx) > 40) { lbK += dx < 0 ? 1 : -1; drawLb(); } });

/* ---------- 주소: #work #website #about #contact #board #work-w3 (뒤로 가기로 이전 화면) ---------- */
function go(name) { if (location.hash.slice(1) === name) route(); else location.hash = name; }
function leaveWork() { go(curCat === 'web' ? 'website' : 'work'); }
let chain = Promise.resolve();
function route() { chain = chain.then(applyRoute).catch(e => console.error(e)); }
const PANES = ['about', 'contact', 'board'];
async function stillRoom() {                       // 안쪽 화면 주소로 바로 들어와 전시장이 덜 그려졌을 때, 다 그려진 장면을 배경으로 둠
  if (NOGL || enterReady) return;
  await Promise.race([venusReady, wait(2500)]);
  frame(0, { t: 9, intro: 1, phase: .62, ink: 9 });
}
async function applyRoute() {
  const h = location.hash.slice(1), i = h.startsWith('work-') ? WORKS.findIndex(w => 'work-' + w.img === h) : -1;
  if (lb.classList.contains('on')) closeLb();
  if (i < 0) closeWork();
  if (!['work', 'website', ...PANES].includes(h) && i < 0) return goHome();
  if (i >= 0) showCat(WORKS[i].cat); else if (h === 'website') showCat('web'); else if (h === 'work') showCat('design');
  const pane = PANES.includes(h) ? h : 'work';
  if (view === 'home') await stillRoom();
  showPane(pane);
  await goWorks();
  if (i >= 0) openWork(i);
}
addEventListener('hashchange', route); if (location.hash.length > 1) route();

/* ---------- 개인정보 처리방침 팝업 ---------- */
const optedOut = () => { try { return localStorage.getItem('s133-no-visit') === '1'; } catch { return false; } };
{ const d = $('#privacy'), off = $('#pvOff');
  document.querySelectorAll('[data-privacy]').forEach(b => b.addEventListener('click', () => { off.checked = optedOut(); d.showModal(); d.querySelector('.pv').scrollTop = 0; }));
  $('#pvX').addEventListener('click', () => d.close());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });   // 바깥을 누르면 닫기
  addEventListener('hashchange', () => d.close());
  off.addEventListener('change', () => { try { off.checked ? localStorage.setItem('s133-no-visit', '1') : localStorage.removeItem('s133-no-visit'); } catch { } off.checked = optedOut(); });
}

/* ---------- 방문 기록: 공개 주소에서만, 관리자로 로그인한 적이 있는 기기는 빼고 ---------- */
{ const admin = (() => { try { return localStorage.getItem('s133-admin'); } catch { return null; } })();
  if (SB?.key && !admin && !navigator.webdriver && /^(www\.)?133studio\.co\.kr$/.test(location.hostname)) {
    const send = o => optedOut() || navigator.sendBeacon?.('/api/visit/', JSON.stringify(o));
    const name = () => { const h = location.hash.slice(1); return ['work', 'website', 'about', 'contact', 'board'].includes(h) || WORKS.some(w => 'work-' + w.img === h) ? h : 'home'; };
    let page = name(), t = document.hidden ? 0 : Date.now();
    const flush = () => { if (!t) return; const s = Math.min(300, Math.round((Date.now() - t) / 1000)); t = 0; if (s) send({ p: page, s }); };   // 켜 두고 자리를 비운 시간은 5분까지만
    send({ p: page, v: 1 });
    addEventListener('hashchange', () => { const n = name(); if (n === page) return; flush(); page = n; t = Date.now(); send({ p: page, v: 1 }); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else t = Date.now(); });
    addEventListener('pagehide', flush);
  } }

/* ---------- 소개·연락처 내용 채우기 ---------- */
{ const A = CONTENT.about, C = CONTENT.contact;
  $('#aText').innerHTML = A.text.map(t => `<p>${esc(t.body)}</p>`).join('');
  $('#aInfo').innerHTML = A.info.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  const rows = C.info || [['Email', C.email], ['의뢰 안내', C.note]];
  const link = v => /^\S+@\S+\.\S+$/.test(v) ? `<a href="mailto:${esc(v)}">${esc(v)}</a>` : /^https?:\/\/\S+$/.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener">${esc(v)}</a>` : esc(v);
  $('#cInfo').innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${link(v)}</dd>`).join('');
  const mail = rows.map(r => r[1]).find(v => /^\S+@\S+\.\S+$/.test(v)); if (mail) $('#pvMail').innerHTML = $('#naMail').innerHTML = link(mail); }
