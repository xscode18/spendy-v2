// The shared lighting model. Every solid material goes through `lit()`, which adds, on top of
// three's own sun and environment light:
//   - baked ambient occlusion for everything static on the table (bake.js)
//   - light from the string bulbs, baked per bulb colour so they can still twinkle and chase
//   - coloured bounce light from the surface underneath
//   - soft shadows that widen with distance, and a height haze
import * as THREE from 'three';

export const U = {
  tA: { value: null }, tB: { value: null }, uRect: { value: new THREE.Vector4(-5.3, -15.3, 1 / 10.6, 1 / 24.4) },
  uBulb: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] }, uAO: { value: 1 }, uBounce: { value: 1 }, uTime: { value: 0 },
  uHaze: { value: new THREE.Color('#ffb48a') }, uHazeK: { value: new THREE.Vector4(48, 150, 0, 0.62) }, uTorch: { value: new THREE.Vector4(0, 0, 0, 0) }, uFlash: { value: new THREE.Color(0, 0, 0) },
  uWarm: { value: new THREE.Color('#ff9a4a') }, uSoft: { value: 1 },
  uShMap: { value: null }, uShDep: { value: null }, uShK: { value: new THREE.Vector4(11, 1, 0, 0) }, uHdr: { value: 0 },
};

// Very bright pixels are folded into 1..2 before the HDR target averages its samples and unfolded after,
// so the edge of a glowing bulb is as smooth as any other edge.
export const FOLD = 'uniform float uHdr; vec3 sFold(vec3 c){ float m = max(c.r, max(c.g, c.b)); return uHdr > .5 && m > 1. ? c * ((2. - 1. / m) / m) : c; }';
export const UNFOLD = 'vec3 sOpen(vec3 c){ float m = max(c.r, max(c.g, c.b)); return m > 1. ? c * (1. / (max(2. - m, .1) * m)) : c; }';
const END = 'gl_FragColor.rgb = sFold(gl_FragColor.rgb);\n#include <tonemapping_fragment>';
// The alpha of the HDR target says how much a pixel is a light (above 1), so only lights bloom and not
// pale paint in the sun. This marks things that glow by themselves: bulbs, windows, sparks, halos.
// Added light goes straight onto a finished picture on Low, so there it must add nothing where it is black.
const ADDS = 'if (uHdr > .5) { gl_FragColor.rgb = sFold(gl_FragColor.rgb); gl_FragColor.a = min(1., max(gl_FragColor.r, gl_FragColor.g)); } else gl_FragColor.rgb = gl_FragColor.rgb * 1.3 / (1. + gl_FragColor.rgb);';
export function glows(root) { root.traverse((o) => { for (const m of o.material ? [].concat(o.material) : []) { if (m.userData.fold || m.userData.uniforms || (m.isMeshBasicMaterial && m.transparent)) continue; m.userData.fold = true;
  if (m.isMeshBasicMaterial) { m.onBeforeCompile = (s) => { s.uniforms.uHdr = U.uHdr; s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FOLD}`).replace('#include <tonemapping_fragment>', `gl_FragColor.a *= uHdr > .5 ? 2. : 1.;\n${END}`); }; m.customProgramCacheKey = () => 'glow'; }
  else if (m.isShaderMaterial && m.fragmentShader.includes('#include <tonemapping_fragment>') && !m.fragmentShader.includes('sFold')) { const add = m.blending === THREE.AdditiveBlending; if (add) { m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = m.blendDst = m.blendSrcAlpha = m.blendDstAlpha = THREE.OneFactor; } m.uniforms.uHdr = U.uHdr; m.fragmentShader = `${FOLD}\n${add ? m.fragmentShader.replace('#include <tonemapping_fragment>', ADDS).replace('#include <colorspace_fragment>', '') : m.fragmentShader.replace('#include <tonemapping_fragment>', END)}`; m.needsUpdate = true; } } }); }

// Tone curve and grade, shared by the full post chain and by the direct-to-screen path on Low.
export const GRADE = /* glsl */ `
const vec3 uLift = vec3(.010, .014, .040), uGain = vec3(.995, 1., 1.015); const float uSat = 1.07, uContrast = .32;
vec3 sendyGrade(vec3 c){
  // Khronos neutral curve: keeps brand reds and blues true while rolling highlights off.
  float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o;
  float p = max(c.r, max(c.g, c.b)); const float S = 0.76; 
  if (p > S) { float d = 1. - S, np = 1. - d * d / (p + d - S); c *= np / p; float g = 1. - 1. / (0.05 * (p - np) + 1.); c = mix(c, vec3(np), g); }
  float l = dot(c, vec3(.2126, .7152, .0722));
  // Mid tones glow a little; blacks and whites stay where they are.
  c *= 1. + .3 * smoothstep(.02, .2, l) * (1. - smoothstep(.2, .75, l));
  c = mix(vec3(l), c, uSat);
  c = max(c, 0.); vec3 s = sqrt(c); s = mix(s, s * s * (3. - 2. * s), uContrast); c = s * s;
  c = c * uGain + uLift * (1. - smoothstep(0., .45, l)) * .5;
  return clamp(c, 0., 1.);
}`;
export const gradeU = { uExpose: { value: 1 } };

THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `${GRADE}\nvec3 CustomToneMapping(vec3 color){ return sendyGrade(color * toneMappingExposure); }`);

// Soft sun shadows: tight where the caster touches, wider further away. The depth map is compared in
// hardware, so every tap is already a smooth 2x2 blend and a few of them give a clean edge. Six taps
// decide whether a pixel is on an edge at all; only edge pixels pay for the rest.
{
  const c = THREE.ShaderChunk.shadowmap_pars_fragment, a = c.indexOf('float getShadow('), e = c.indexOf('#if NUM_POINT_LIGHT_SHADOWS', a), end = e > 0 ? Math.min(...['vec2 cubeToUV', '// cubeToUV'].map((k) => c.indexOf(k, a)).filter((k) => k > 0), e) : c.lastIndexOf('#endif');
  if (a < 0) throw new Error('three changed its shadow shader');
  THREE.ShaderChunk.shadowmap_pars_fragment = `${c.slice(0, a)}
  uniform highp sampler2DShadow uShMap; uniform highp sampler2D uShDep; uniform vec4 uShK;
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
  // An even spread over the disc however many points are taken, so it can stop early.
  vec2 spread(int i, float phi){ float r = sqrt(fract(.5 + float(i) * .5698403)), t = 6.2831853 * float(i) * .7548777 + phi; return vec2(cos(t), sin(t)) * r; }
  float getShadow(sampler2D shadowMap, vec2 size, float intensity, float bias, float radius, vec4 sc){
    sc.xyz /= sc.w; sc.z += bias;
    if (sc.x < 0. || sc.x > 1. || sc.y < 0. || sc.y > 1. || sc.z > 1.) return 1.;
    float scale = size.x / 2048., w = radius * 1.15 * scale, sum = 0.; vec2 px = 1. / size; int taps = int(uShK.x);
    float phi = uShK.y > .5 ? ign(gl_FragCoord.xy) * 6.2831853 : .6;
    if (uShK.y > .5) {
      float bl = 0., bn = 0.; for (int i = 0; i < 8; i++) { float d = dot(textureLod(uShDep, sc.xy + spread(i, phi) * px * radius * 5. * scale, 0.).rg, vec2(.99609375, .00389099)); if (d < sc.z - .0008) { bl += d; bn += 1.; } }
      if (bn < .5) return 1.;
      w = clamp((sc.z - bl / bn) * 210., 1.25, 6.) * radius * scale;
    }
    // A ring first: if all of it agrees the pixel is fully lit or fully shaded.
    px *= w; int n = 6; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0471976 + phi; sum += textureLod(uShMap, vec3(sc.xy + vec2(cos(a), sin(a)) * px, sc.z), 0.); }
    if (sum > .01 && sum < 5.99) { sum *= .5; for (int i = 0; i < 24; i++) { if (i >= taps) break; sum += textureLod(uShMap, vec3(sc.xy + spread(i, phi) * px, sc.z), 0.); } n = taps + 3; }
    return mix(1., sum / float(n), intensity);
  }
  ${c.slice(end)}`;
}
// Normal maps are stored as two channels and plain roughness maps as one: half and a quarter of the memory.
{
  const n = 'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', r = 'roughnessFactor *= texelRoughness.g;', C = THREE.ShaderChunk;
  if (!C.normal_fragment_maps.includes(n) || !C.roughnessmap_fragment.includes(r)) throw new Error('three changed its material shader');
  C.normal_fragment_maps = C.normal_fragment_maps.replace(n, 'vec3 mapN = vec3(texture2D(normalMap, vNormalMapUv).xy * 2. - 1., 0.); mapN.z = sqrt(max(.02, 1. - dot(mapN.xy, mapN.xy)));');
  C.roughnessmap_fragment = C.roughnessmap_fragment.replace(r, 'roughnessFactor *= texelRoughness.g > 0. ? texelRoughness.g : texelRoughness.r;');
}

const VARY = 'varying vec3 vWP; varying float vTr;';
const VERT = `
  vec4 sWp = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
    sWp = instanceMatrix * sWp;
  #endif
  vWP = (modelMatrix * sWp).xyz; vTr = 1.;`;
const PARS = /* glsl */ `
${VARY}
uniform sampler2D tA, tB; uniform vec4 uRect; uniform vec3 uBulb[3]; uniform float uAO, uBounce, uTime; uniform vec3 uHaze; uniform vec4 uHazeK; uniform vec4 uTorch; uniform vec3 uFlash; uniform vec3 uWarm; uniform float uTL;
float gAO; ${FOLD}`;
const LIGHT = /* glsl */ `
{
  vec3 wn = inverseTransformDirection(normal, viewMatrix), gn = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  vec2 buv = (vWP.xz + gn.xz * .16 - uRect.xy) * uRect.zw;
  vec2 bd = smoothstep(vec2(0.), vec2(.012), buv) * smoothstep(vec2(0.), vec2(.012), 1. - buv); float inB = bd.x * bd.y;
  vec4 A = texture2D(tA, buv), B = texture2D(tB, buv);
  float dh = max(0., vWP.y - B.a), onIt = inB * step(-.6, vWP.y - B.a);
  // Low on a wall gets the shade of the floor it meets; higher up opens out to the sky.
  float up = smoothstep(0., .95, dh), ao = mix(mix(A.a, A.a * .82, clamp(1. - abs(gn.y), 0., 1.) * (1. - smoothstep(0., .3, dh))), 1., up);
  ao = mix(1., ao, onIt * uAO); gAO = ao;
  vec3 alb = material.diffuseColor;
  // Occluded light picks up the colour of the surface instead of going grey.
  vec3 aoC = max(vec3(ao), ((ao * (2.0404 * alb - .3324) + (-4.7951 * alb + .6417)) * ao + (2.7552 * alb + .6903)) * ao);
  reflectedLight.indirectDiffuse *= aoC;
  float nv = saturate(dot(normal, geometryViewDir)); reflectedLight.indirectSpecular *= saturate(pow(nv + ao, exp2(-12. * material.roughness - 1.)) - 1. + ao);
  reflectedLight.directDiffuse *= mix(1., ao, .28);
  vec3 bl = (uBulb[0] * A.r + uBulb[1] * A.g + uBulb[2] * A.b) * exp(-dh * 1.5) * onIt * (.72 + .28 * wn.z);
  reflectedLight.indirectDiffuse += bl * alb;
  reflectedLight.indirectSpecular += bl * .06 * (1. - material.roughness);
  reflectedLight.indirectDiffuse += B.rgb * alb * uBounce * onIt * exp(-dh * 1.4) * (.55 - .45 * wn.y);
  if (uTL > 0.) reflectedLight.indirectDiffuse += alb * uWarm * uTL * (.35 + .65 * pow(1. - abs(nv), 1.5)) * smoothstep(-.1, .8, dh + .25);
  if (uTorch.w > 0.) { float t = exp(-dot(vWP.xz - uTorch.xz, vWP.xz - uTorch.xz) * uTorch.y) * uTorch.w; reflectedLight.indirectDiffuse += alb * vec3(1., .93, .78) * t * 3.; }
  reflectedLight.indirectDiffuse += alb * uFlash * (.55 + .45 * wn.y);
}`;
const HAZE = /* glsl */ `
{ float d = length(vViewPosition), h = smoothstep(uHazeK.x, uHazeK.y, d) * uHazeK.w; gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, h); }`;

const flat = (r, g) => { const t = new THREE.DataTexture(new Uint8Array([r, g, 255, 255]), 1, 1); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; }, WHITE = flat(255, 255), LEVEL = flat(128, 128), hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
// Turn a standard/physical material into one that uses the shared lighting. Materials whose code is the
// same share one program, whatever their textures and colours: put anything that varies in `uniforms`.
export function lit(m, { glow, extraPars = '', extraColor = '', extraVert = '', vertPars = '', extraEnd = '', extraLight = '', uniforms = {}, key = '', translucent = 0 } = {}) {
  m.fog = false; m.userData.uniforms = uniforms; const code = hash(extraPars + extraColor + extraVert + vertPars + extraEnd + extraLight), tl = { value: translucent };
  // A plain material gets blank textures, so it can use the same program as a textured one.
  if (code === EMPTY) { m.map ||= WHITE; m.normalMap ||= LEVEL; m.roughnessMap ||= WHITE; }
  const base = m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uTL: tl }, uniforms); m.userData.shader = s;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VARY}\n${vertPars}`).replace('#include <project_vertex>', `${extraVert}\n#include <project_vertex>\n${VERT}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}\n${extraPars}`).replace('#include <color_fragment>', `#include <color_fragment>\n${extraColor}`).replace('#include <aomap_fragment>', LIGHT + extraLight).replace('#include <tonemapping_fragment>', `${extraEnd}\n${HAZE}\n${END}`);
  };
  m.customProgramCacheKey = () => `sendy${code === EMPTY && m.onBeforeCompile === base ? '' : key}${code}`; return m;
}
const EMPTY = hash('');
export const std = (o, x) => lit(new THREE.MeshStandardMaterial(o), x);
export const phys = (o, x) => lit(new THREE.MeshPhysicalMaterial(o), x);
export const forget = (m) => m.dispose();
