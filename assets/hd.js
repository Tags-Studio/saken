// Room with separate light, material and live reflections. Everything is linear until the display table (tex/lut.png).
import * as THREE from 'three';

const VERT = `
attribute vec2 uv1; centroid varying vec3 vP; centroid varying vec3 vN; centroid varying vec2 vL; varying vec2 vT; uniform float uFlip;
void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = vec3(w.x, w.y * uFlip, w.z); vN = normal; vL = uv; vT = uv1; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `
precision highp float; precision highp sampler3D;
centroid varying vec3 vP; centroid varying vec3 vN; centroid varying vec2 vL; varying vec2 vT;
uniform sampler2D tLight, tDetail, tNR, tMirror; uniform sampler3D tLut; uniform samplerCube tEnvA, tEnvB; uniform vec3 uPA, uPB, uBoxMin, uBoxMax, uColor, uEye; uniform vec2 uRes;
uniform float uDay, uScale, uMetal, uRough, uRelief, uFlip, uLinear, uSpec;
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
vec3 show(vec3 c){ vec3 t = clamp((log2(max(c, 1e-6)) + 10.) / 16., 0., 1.); vec3 o = texture(tLut, t * (32. / 33.) + .5 / 33.).rgb; float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); return o + (n - .5) / 255.; }
vec3 box(vec3 R, vec3 c){ vec3 k = max((uBoxMax - vP) / R, (uBoxMin - vP) / R); return vP + R * max(min(min(k.x, k.y), k.z), 0.) - c; }
vec3 probe(vec3 R, float r){
  float l = clamp(log2(max(r * r * 330., 1.)), 0., 7.); R += vec3(1e-5);
  vec3 a = textureLod(tEnvA, box(R, uPA), l).rgb, b = textureLod(tEnvB, box(R, uPB), l).rgb;
  return mix(a, b, smoothstep(-3.4, -5., vP.z)); }
vec2 brdf(float r, float nv){ vec4 q = r * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y; return vec2(-1.04, 1.04) * a + q.zw; }
void main(){
#ifdef SPECIAL
  vec3 c = pow(texture2D(tLight, vL).rgb, vec3(3.)) * uScale;
  #ifdef SHEER   // daylight straight through the thin cloth, only where the window behind it is
    vec2 w = vP.xy + vec2(.75) * (-.1 - vP.z), e = smoothstep(vec2(2., .95), vec2(2.05, 1.), w) * smoothstep(vec2(3.31, 2.16), vec2(3.24, 2.11), w);   // the sun comes in at a slant
    c += vec3(1.05, 1.08, 1.08) * e.x * e.y * mix(.45, 1., smoothstep(.015, .04, abs(w.x - 2.7))) * mix(.6, 1., abs(normalize(vN).z)) * uDay;
  #endif
#else
  vec3 V = normalize(uEye - vP), N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 G = N; float r = uRough;
  #ifdef GLASS
    if (uLinear > .5) discard;
  #else
  vec3 irr = pow(texture2D(tLight, vL).rgb, vec3(3.)) * uScale, al = uColor;
  #endif
  #ifdef DETAIL
    al *= texture2D(tDetail, vT).rgb * 2.;
  #endif
  #ifdef IMAGE
    al *= texture2D(tDetail, vT).rgb;
  #endif
  #ifdef NR
    #ifdef FUZZ
      vec2 q = vP.xz * 3.;
    #else
      vec2 q = vT;
    #endif
    vec3 nr = texture2D(tNR, q).rgb;
    #ifndef FUZZ
      r = nr.b;
    #endif
    vec2 b = (nr.rg * 2. - 1.) * uRelief;
    vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 ux = dFdx(q), uy = dFdy(q); vec3 e1 = cross(dy, G), e2 = cross(G, dx);
    vec3 T = e1 * ux.x + e2 * uy.x, B = -(e1 * ux.y + e2 * uy.y); float m = max(dot(T, T), dot(B, B));
    if (m > 1e-20) N = normalize(G + (T * b.x + B * b.y) / sqrt(m));
    #ifndef GLASS
    vec3 Ld = normalize(vec3(2.8, 2.9, -3.4) - vP); irr *= clamp(1. + (dot(N, Ld) - dot(G, Ld)) * 1.1, .3, 1.8);
    #endif
  #endif
  float nv = clamp(dot(N, V), .14, 1.);   // the floor stops bright dots on edges seen side-on
  #ifdef VELVET
    float gz = 1. - clamp(dot(G, V), 0., 1.); al *= mix(.86, 1.35, gz) + .25 * pow(gz, 4.);
  #endif
  vec3 R = reflect(-V, N); vec2 f = brdf(r, nv); vec3 F0 = mix(vec3(.04), uColor, uMetal), sp = vec3(0.);
  if (uSpec > .5) {
    #ifdef PLANAR
      if (uFlip > 0.) {
        vec2 s = gl_FragCoord.xy / uRes; float h = textureLod(tMirror, s, 3.).a * 3., vd = length(uEye - vP), hd = h / max(R.y, .08);
        float px = r * r * 1.5 * hd / (hd + vd) * uRes.y * .55 * (.35 + .65 * nv), l = max(log2(max(px, 1.)) - 1.2, 0.); vec2 o = px / uRes * .5;
        vec3 c = textureLod(tMirror, s, l).rgb * 2.; c += textureLod(tMirror, s + o * vec2(.7, 1.3), l).rgb + textureLod(tMirror, s + o * vec2(-.7, 1.3), l).rgb + textureLod(tMirror, s + o * vec2(.7, -1.3), l).rgb + textureLod(tMirror, s + o * vec2(-.7, -1.3), l).rgb;
        sp = c / 6. * (F0 * f.x + f.y);
      }
    #else
      sp = probe(R, r) * (F0 * f.x + f.y);
      #ifdef COAT
        vec2 k = brdf(.12, clamp(dot(G, V), .02, 1.)); sp += probe(reflect(-V, G), .12) * (.04 * k.x + k.y) * COAT;
      #endif
      #ifndef GLASS
        if (uMetal < .95) sp *= mix(1., smoothstep(0., .3, lum(irr)), clamp(r * 1.6, .25, 1.));   // hidden corners do not see the whole room
      #endif
    #endif
  }
  #ifdef GLASS
    sp = mix(sp, vec3(lum(sp)), .75);
    gl_FragColor = vec4(min(sp * 1.6, 1.) + vec3(.075, .075, .072), clamp(.17 + lum(sp), 0., 1.)); return;   // added over the finished picture, so no display curve here
  vec3 c = vec3(0.);
  #else
  vec3 c = irr * al * (1. - uMetal) + sp;
  #endif
#endif
  if (uLinear > .5) gl_FragColor = vec4(min(c, 40.), clamp(vP.y / 3., 0., 1.)); else gl_FragColor = vec4(show(c), 1.);
}`;

export async function loadRoom(renderer, gltfLoader, progress) {
  const J = await (await fetch('scene.json')).json(), tl = new THREE.TextureLoader(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), cache = {};
  const tex = (n, srgb, rep) => cache[n] ||= tl.loadAsync(`tex/${n}.webp`).then(t => { t.flipY = false; t.anisotropy = aniso; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
  const lut = tl.loadAsync('tex/lut.png').then(t => {
    const c = document.createElement('canvas'); c.width = 1089; c.height = 33; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(t.image, 0, 0); const s = x.getImageData(0, 0, 1089, 33).data, d = new Uint8Array(33 ** 3 * 4);
    for (let b = 0; b < 33; b++) for (let g = 0; g < 33; g++) for (let r = 0; r < 33; r++) for (let k = 0; k < 4; k++) d[(b * 1089 + g * 33 + r) * 4 + k] = s[(g * 1089 + b * 33 + r) * 4 + k];
    const v = new THREE.Data3DTexture(d, 33, 33, 33); v.minFilter = v.magFilter = THREE.LinearFilter; v.needsUpdate = true; return v; });
  const model = (await new Promise((ok, no) => gltfLoader.load('room.glb', ok, e => e.total && progress(e.loaded / e.total * .5), no))).scene;
  const rt = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  let mirror = rt(4, 4);
  const cube = () => new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), A = cube(), B = cube(), C = cube();
  const PA = new THREE.Vector3(3.3, 1.35, -2.9), PB = new THREE.Vector3(4.3, 1.45, -5.7), PC = new THREE.Vector3(2.58, .62, -2.22);
  const U = { uFlip: { value: 1 }, uLinear: { value: 0 }, uSpec: { value: 1 }, uDay: { value: 1 }, uEye: { value: new THREE.Vector3() }, uRes: { value: new THREE.Vector2() }, tLut: { value: await lut }, tMirror: { value: mirror.texture }, tEnvA: { value: null }, tEnvB: { value: null },
    uPA: { value: PA }, uPB: { value: PB }, uBoxMin: { value: new THREE.Vector3(.2, 0, -7.35) }, uBoxMax: { value: new THREE.Vector3(5.5, 2.99, -.1) } };
  const jobs = [], floor = [], glass = []; let done = 0;
  model.traverse(o => {
    if (!o.isMesh) return;
    const [src, group] = o.material.name.split('|'), m = J.materials[src] || {}, defines = {};
    if (src.startsWith('Blackout')) { o.material = new THREE.MeshBasicMaterial({ color: 0 }); return; }
    const u = { ...U, tLight: { value: null }, tDetail: { value: null }, tNR: { value: null }, uScale: { value: J.groups[group]?.scale ?? 1 }, uColor: { value: new THREE.Vector3(...(m.color || [1, 1, 1])) }, uMetal: { value: m.metal || 0 }, uRough: { value: m.rough ?? .5 }, uRelief: { value: m.relief || 0 } };
    const put = (k, p) => jobs.push(p.then(t => { u[k].value = t; progress(.5 + .45 * ++done / jobs.length); }));
    if (src === 'Glass') { defines.GLASS = 1; u.uRough.value = .03; glass.push(o); }
    else {
      put('tLight', tex(group));
      if (group.endsWith('Special')) defines.SPECIAL = 1; if (src === 'Fabric_SheerWhite') defines.SHEER = 1;
      if (m.detail) { defines.DETAIL = 1; defines.NR = 1; put('tDetail', tex(m.detail + '_d', true, true)); put('tNR', tex(m.detail + '_n', false, true)); }
      if (m.image) { defines.IMAGE = 1; put('tDetail', tex(m.image + '_d', true)); }
      if (m.fuzz) { defines.NR = defines.FUZZ = 1; put('tNR', tex(m.fuzz + '_n', false, true)); }
      if (m.velvet) defines.VELVET = 1;
      if (m.planar) { defines.PLANAR = 1; floor.push(o); }
      if (src === 'Wood_DarkWalnut') defines.COAT = '.25'; if (src === 'TV_Screen') defines.COAT = '.85'; if (src === 'Skirting_Beige') defines.COAT = '.28';
    }
    const glassy = src === 'Glass';
    o.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, defines, side: THREE.DoubleSide, transparent: glassy, depthWrite: !glassy, ...(glassy && { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }) });
    o.material.name = src;
  });
  await Promise.all(jobs);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0); scene.add(model);
  // the room photographs itself once, from two points
  U.uLinear.value = 1; U.uSpec.value = 0; glass.forEach(g => g.visible = false);
  for (const [t, p] of [[A, PA], [B, PB], [C, PC]]) { const c = new THREE.CubeCamera(.05, 30, t); c.position.copy(p); U.uEye.value.copy(p); c.update(renderer, scene); }
  U.tEnvA.value = A.texture; U.tEnvB.value = B.texture; glass.forEach(g => { g.material.uniforms.tEnvA = { value: C.texture }; g.material.uniforms.uPA = { value: PC }; }); U.uLinear.value = 0; U.uSpec.value = 1; glass.forEach(g => g.visible = true);
  const size = new THREE.Vector2(), view = new THREE.Frustum(), pm = new THREE.Matrix4(), boxes = floor.map(f => new THREE.Box3().setFromObject(f));
  return { model, scene, cubes: { A, B, C }, mirrorScale: .5, reflect: true,
    render(camera) {
      renderer.getDrawingBufferSize(size); U.uRes.value.copy(size); U.uEye.value.copy(camera.position); camera.updateMatrixWorld();
      const w = Math.ceil(size.x * this.mirrorScale), h = Math.ceil(size.y * this.mirrorScale); if (mirror.width !== w || mirror.height !== h) mirror.setSize(w, h);
      view.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      if (this.reflect && boxes.some(b => view.intersectsBox(b))) {        // floor out of sight: no second drawing
        U.uLinear.value = 1; U.uFlip.value = -1; U.tMirror.value = null; model.scale.y = -1; floor.concat(glass).forEach(f => f.visible = false);
        renderer.setRenderTarget(mirror); renderer.render(scene, camera); renderer.setRenderTarget(null);
        U.uLinear.value = 0; U.uFlip.value = 1; U.tMirror.value = mirror.texture; model.scale.y = 1; floor.concat(glass).forEach(f => f.visible = true);
      }
      renderer.render(scene, camera);
    } };
}
