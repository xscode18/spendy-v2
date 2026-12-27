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
  // What a setting does to the table: coloured light from the left and right, what lies on the wood (colour, amount), how wet it is, how dark the evening is.
  uSpL: { value: new THREE.Color(0, 0, 0) }, uSpR: { value: new THREE.Color(0, 0, 0) }, uCovC: { value: new THREE.Color(1, 1, 1) }, uCovK: { value: new THREE.Vector2(0, 0) }, uWetK: { value: 0 }, uNite: { value: 0 }, uCream: { value: 0 },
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

// Tone curve and grade, shared by the full post chain and by the direct-to-screen path on Low (every shader has it, see below).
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
  // White is always cream: a pale colour that has drifted to pink or lilac between a warm sun and a blue sky gets its green back.
  { float mg = min(c.r, c.b) - c.g, hi = max(c.r, c.b); if (mg > 0.) c.g += mg * .85 * (1. - smoothstep(.3, .62, (hi - c.g) / max(hi, 1e-3))); }
  c = max(c, 0.); vec3 s = sqrt(c); s = mix(s, s * s * (3. - 2. * s), uContrast); c = s * s;
  c = c * uGain + uLift * (1. - smoothstep(0., .45, l)) * .5;
  return clamp(c, 0., 1.);
}`;
export const gradeU = { uExpose: { value: 1 } };

// three builds every shader twice, once for the canvas and once for the HDR target. Here one shader does both: the exposure is
// 0 while drawing to a target, which stays linear, and above 0 while drawing straight to the canvas. So a phone that starts on
// Low can move up to Medium during play without building a single one.
{
  const C = THREE.ShaderChunk; if (!C.tonemapping_fragment.includes('toneMapping(') || !C.colorspace_fragment.includes('linearToOutputTexel') || !C.colorspace_pars_fragment.includes('sRGBTransferOETF')) throw new Error('three changed its colour output');
  C.colorspace_pars_fragment += `\nuniform float toneMappingExposure;\n${GRADE}\n`;
  C.tonemapping_fragment = '\nif (toneMappingExposure > 0.) gl_FragColor.rgb = sendyGrade(gl_FragColor.rgb * toneMappingExposure);\n';
  C.colorspace_fragment = '\nif (toneMappingExposure > 0.) gl_FragColor = sRGBTransferOETF(gl_FragColor);\n';
}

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
    // How the lit surface itself slopes away from the sun. Every tap is compared with the surface at that tap, not with this one
    // point of it: a face the sun only grazes used to find itself in its own way, as a fringe of dots.
    vec3 gx = dFdx(sc.xyz), gy = dFdy(sc.xyz); float gd = gx.x * gy.y - gx.y * gy.x; vec2 slope = abs(gd) > 1e-14 ? vec2(gy.y * gx.z - gx.y * gy.z, gx.x * gy.z - gy.x * gx.z) / gd : vec2(0.); slope *= min(1., 3. / max(length(slope), 1e-4));
    if (sc.x < 0. || sc.x > 1. || sc.y < 0. || sc.y > 1. || sc.z > 1.) return 1.;
    { vec2 rim = min(sc.xy, 1. - sc.xy); intensity *= smoothstep(0., .03, min(rim.x, rim.y)); } // the map ends out on the floor: shadows thin out there and never stop at a line
    float scale = size.x / 2048., w = radius * 1.15 * scale, sum = 0.;
    #ifdef ON_TABLE
      w *= 1. + uShK.z * step(abs(vWP.x), 3.2) * step(abs(vWP.z - 3.), 2.2); // without the blocker search: softer under a die that is still in the air
    #endif
    vec2 px = 1. / size; int taps = int(uShK.x);
    float phi = uShK.y > .5 ? ign(gl_FragCoord.xy) * 6.2831853 : .6; bool edge = false;
    if (uShK.y > .5) {
      // Eight looks, and fourteen more on an edge. Near things count for more than far ones: where the shade of a tile met the soft shadow of a cup,
      // some pixels only found the cup, took its wide filter and stood out as light dots in the narrow shade.
      float bl = 0., bw = 0., bn = 0.; int looks = 8; for (int i = 0; i < 22; i++) { if (i >= looks) break; vec2 o = spread(i, phi) * px * radius * 8. * scale; float gap = sc.z + dot(o, slope) - dot(textureLod(uShDep, sc.xy + o, 0.).rg, vec2(.99609375, .00389099)); if (gap > .0008) { bl += 1. / gap; bw += 1. / (gap * gap); bn += 1.; } if (i == 7 && bn > .5 && bn < 7.5) looks = 22; }
      // The search misses what is there now and then. Those pixels get the narrow filter their neighbours have: with one hard tap they stood out as a stipple.
      if (bn < .5) { float s = 0.; for (int i = 0; i < 3; i++) { float a = float(i) * 2.0943951 + phi; vec2 o = vec2(cos(a), sin(a)) * px * 1.5 * radius * scale * .8; s += textureLod(uShMap, vec3(sc.xy + o, sc.z + dot(o, slope)), 0.); } if (s > 2.99) return 1.; bl = 0.; bw = 1.; }
      w = clamp(bl / bw * 150., 1.5, 6.) * radius * scale; edge = bn < 7.5 || looks > 8;
    }
    // A ring first: if all of it agrees, and the search saw no edge either, the pixel is fully lit or fully shaded.
    px *= w; int n = 6; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0471976 + phi; vec2 o = vec2(cos(a), sin(a)) * px; sum += textureLod(uShMap, vec3(sc.xy + o, sc.z + dot(o, slope)), 0.); }
    if (edge || (sum > .01 && sum < 5.99)) { sum *= .5; for (int i = 0; i < 24; i++) { if (i >= taps) break; vec2 o = spread(i, phi) * px; sum += textureLod(uShMap, vec3(sc.xy + o, sc.z + dot(o, slope)), 0.); } n = taps + 3; }
    return mix(1., sum / float(n), intensity);
  }
  ${c.slice(end)}`;
}
// Normal maps are stored as two channels and plain roughness maps as one: half and a quarter of the memory.
// Packed ones (pack.js) keep y in alpha; a map still on its way reads as nothing and counts as flat.
{
  const n = 'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', r = 'roughnessFactor *= texelRoughness.g;', C = THREE.ShaderChunk;
  if (!C.normal_fragment_maps.includes(n) || !C.roughnessmap_fragment.includes(r)) throw new Error('three changed its material shader');
  C.common += '\nvec3 sNrm(vec4 t){ vec2 q = t.a > .99 ? t.xy : t.xw; q = t.a < .01 ? vec2(0.) : q * 2. - 1.; return vec3(q, sqrt(max(.02, 1. - dot(q, q)))); }\n';
  C.normal_fragment_maps = C.normal_fragment_maps.replace(n, 'vec3 mapN = sNrm(texture2D(normalMap, vNormalMapUv));');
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
#define ON_TABLE
${VARY}
uniform sampler2D tA, tB; uniform vec4 uRect; uniform vec3 uBulb[3]; uniform float uAO, uBounce, uTime; uniform vec3 uHaze; uniform vec4 uHazeK; uniform vec4 uTorch; uniform vec3 uFlash; uniform vec3 uWarm, uSpL, uSpR, uCovC; uniform vec2 uCovK; uniform float uTL, uFair, uWetK, uNite, uCream, uPale;
float gAO, gRise = 0.; ${FOLD}
// A step that is never narrower than a pixel, so painted edges and paint chips do not crawl.
float sStep(float a, float b, float x){ float w = fwidth(x) * .75; return smoothstep(a - w, b + w, x); }`;
const LIGHT = /* glsl */ `
{
  vec3 wn = inverseTransformDirection(normal, viewMatrix), gn = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  vec2 buv = (vWP.xz + gn.xz * .16 - uRect.xy) * uRect.zw;
  vec2 bd = smoothstep(vec2(0.), vec2(.012), buv) * smoothstep(vec2(0.), vec2(.012), 1. - buv); float inB = bd.x * bd.y;
  vec4 A = texture2D(tA, buv), B = texture2D(tB, buv);
  // A riser is lit from the bare strip of plank at its foot, three pixels of the bake wide. A little further out a tile and a gap take
  // turns, and with them the height, the shade and the bulb light: a light and a dark block for each tile. The shade is evened out
  // over one tile and its gap; the bulb light is not, so each bulb keeps its own pool.
  if (gRise > .5 && gn.z > .3) { vec2 st = (vec2(vWP.x, vWP.z + .0675) - uRect.xy) * uRect.zw; vec4 L0 = texture2D(tA, st); float s = 0.; for (int i = 0; i < 4; i++) s += texture2D(tA, vec2((clamp(vWP.x + (float(i) - 1.5) * .3, -3.1, 3.1) - uRect.x) * uRect.z, st.y)).a; A = vec4(pow(L0.rgb / (.45 + .55 * L0.a), vec3(1.4)) * 2.5, min(1., s * .31)); B.a = texture2D(tB, st).a; }
  // A board that stands up takes the shade and bounce of the whole row in front of it, not of the one tile it is behind: that
  // printed a light and a dark block per tile onto every riser. Four samples span exactly one tile and its gap.
  else if (abs(gn.y) < .3 && inB > 0.) { float s = A.a; vec3 b3 = B.rgb; for (int i = 1; i < 4; i++) { vec2 o = buv + vec2((float(i) - 1.5) * .6, 0.) * uRect.zw; s += texture2D(tA, o).a; b3 += texture2D(tB, o).rgb; } A.a = s * .25; B.rgb = b3 * .25; }
  float dh = max(0., vWP.y - B.a), onIt = inB * step(-.6, vWP.y - B.a);
  // Low on a wall gets the shade of the floor it meets; higher up opens out to the sky.
  float up = smoothstep(0., .95, dh), ao = mix(mix(A.a, A.a * .82, clamp(1. - abs(gn.y), 0., 1.) * (1. - smoothstep(0., .3, dh))), 1., up);
  ao = mix(1., ao, onIt * uAO); gAO = ao;
  vec3 alb = material.diffuseColor;
  // After dark the sky is deep blue; cream paint and prints keep about half of their own warmth under it.
  if (uFair * uNite > 0.) { vec3 ir = reflectedLight.indirectDiffuse / max(alb, vec3(.02)); reflectedLight.indirectDiffuse = alb * mix(ir, vec3(1.14, .98, .74) * dot(ir, vec3(.3, .5, .2)), uFair * uNite * .7) * (1. + .4 * uFair * uNite); }
  // Occluded light picks up the colour of the surface instead of going grey.
  vec3 aoC = max(vec3(ao), ((ao * (2.0404 * alb - .3324) + (-4.7951 * alb + .6417)) * ao + (2.7552 * alb + .6903)) * ao);
  // By day the sky is a weak second to the sun on the table, so what stands on it throws a shadow you can read.
  reflectedLight.indirectDiffuse *= aoC * mix(1., mix(.52, 1., uNite), inB);
  float nv = saturate(dot(normal, geometryViewDir)); reflectedLight.indirectSpecular *= saturate(pow(nv + ao, exp2(-12. * material.roughness - 1.)) - 1. + ao);
  reflectedLight.directDiffuse *= mix(1., ao, .28);
  vec3 bl = (uBulb[0] * A.r + uBulb[1] * A.g + uBulb[2] * A.b) * exp(-dh * 1.5) * onIt * (.8 - .22 * wn.z);
  // Red, white and blue bulbs add up to pink. What has to stay cream or true red (the name, the cups) takes their strength and only part of their tint.
  if (uFair > 0.) bl = mix(bl, vec3(1.12, .98, .76) * dot(bl, vec3(.3, .5, .2)), uFair);
  reflectedLight.indirectDiffuse += bl * alb;
  // Light that comes in over one side of the table. It fades across the board, so the two halves differ.
  float sl = saturate(.5 - vWP.x * .1), sr = saturate(.5 + vWP.x * .1), here = inB * step(-.6, vWP.y); sl *= sl * here; sr *= sr * here;
  vec3 rd = reflect(normalize(vWP - cameraPosition), wn); float gloss = 1. - material.roughness; gloss *= gloss;
  // Coming in level, it catches what stands up and what lies at the edge, and only grazes the tops of the tiles.
  float gz = mix(1., mix(.42, .15, smoothstep(.5, .95, wn.y)), smoothstep(4.4, 3.0, abs(vWP.x)));
  reflectedLight.indirectDiffuse += alb * (uSpL * sl * pow(.5 - .5 * wn.x, 1.5) + uSpR * sr * pow(.5 + .5 * wn.x, 1.5)) * 1.15 * mix(.5, 1., ao) * gz;
  float edgeK = mix(1., .16 + .84 * smoothstep(.45, .1, abs(nv)), uFair); // there it is a narrow line along the edge, not a wash over the colour
  // On print it comes in slowly and dark ink takes little of it: a navy letter was purple up to a line down its middle and navy beyond.
  vec2 sq = mix(vec2(-.05, .6), vec2(-.7, .9), step(.01, uFair)); float ink = mix(1., .12 + .88 * smoothstep(.03, .3, max(alb.r, max(alb.g, alb.b))), step(.01, uFair));
  reflectedLight.indirectSpecular += (uSpL * sl * smoothstep(sq.x, sq.y, -rd.x) + uSpR * sr * smoothstep(sq.x, sq.y, rd.x)) * gloss * .5 * edgeK * ink;
  reflectedLight.indirectSpecular += bl * .06 * (1. - material.roughness);
  reflectedLight.indirectDiffuse += B.rgb * alb * uBounce * onIt * exp(-dh * 1.4) * (.55 - .45 * wn.y);
  if (uTL > 0.) reflectedLight.indirectDiffuse += alb * uWarm * uTL * (.35 + .65 * pow(1. - abs(nv), 1.5)) * smoothstep(-.1, .8, dh + .25);
  if (uTorch.w > 0.) { float t = exp(-dot(vWP.xz - uTorch.xz, vWP.xz - uTorch.xz) * uTorch.y) * uTorch.w; float tl = saturate(dot(wn, vec3(.74, .62, -.26)) * 1.05) * .8 + .07; reflectedLight.indirectDiffuse += alb * vec3(1., .93, .78) * t * tl * 2.7; }
  reflectedLight.indirectDiffuse += alb * mix(uFlash, vec3(1.1, .97, .78) * dot(uFlash, vec3(.36, .4, .24)), uFair) * (.55 + .45 * wn.y);
}`;
// Under pink or lilac light cream paint keeps its own hue: only its brightness follows the light. How much is up to the setting (`cream` in its light).
const CREAM = /* glsl */ `
if (uPale * uCream > 0.) { float hi = max(diffuseColor.r, .001), k = smoothstep(.52, .74, min(diffuseColor.g, diffuseColor.b * 1.12) / hi) * smoothstep(.34, .6, hi) * step(hi * .8, diffuseColor.r), l = dot(gl_FragColor.rgb, vec3(.2126, .7152, .0722)); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.13, .975, .78) * l * 1.02, k * uPale * uCream * (1. - smoothstep(.9, 1.6, l))); }`;
const HAZE = /* glsl */ `
{ float d = length(vViewPosition), h = smoothstep(uHazeK.x, uHazeK.y, d) * uHazeK.w; gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, h); }`;

const flat = (r, g) => { const t = new THREE.DataTexture(new Uint8Array([r, g, 255, 255]), 1, 1); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; }, WHITE = flat(255, 255), LEVEL = flat(128, 128), hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
// Turn a standard/physical material into one that uses the shared lighting. Materials whose code is the
// same share one program, whatever their textures and colours: put anything that varies in `uniforms`.
export function lit(m, { glow, extraPars = '', extraColor = '', extraVert = '', vertPars = '', extraEnd = '', extraLight = '', uniforms = {}, key = '', translucent = 0, fair = 0, cream = fair > 0 ? 1 : 0 } = {}) {
  m.fog = false; m.userData.uniforms = uniforms; const code = hash(extraPars + extraColor + extraVert + vertPars + extraEnd + extraLight), tl = { value: translucent }, fr = { value: fair }, pl = { value: cream };
  // A plain material gets blank textures, so it can use the same program as a textured one.
  if (code === EMPTY) { m.map ||= WHITE; m.normalMap ||= LEVEL; m.roughnessMap ||= WHITE; }
  const base = m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uTL: tl, uFair: fr, uPale: pl }, uniforms); m.userData.shader = s;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VARY}\n${vertPars}`).replace('#include <project_vertex>', `${extraVert}\n#include <project_vertex>\n${VERT}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}\n${extraPars}`).replace('#include <color_fragment>', `#include <color_fragment>\n${extraColor}`).replace('#include <aomap_fragment>', LIGHT + extraLight).replace('#include <tonemapping_fragment>', `${extraEnd}\n${CREAM}\n${HAZE}\n${END}`);
  };
  m.customProgramCacheKey = () => `sendy${code === EMPTY && m.onBeforeCompile === base ? '' : key}${code}`; return m;
}
const EMPTY = hash('');
// Whether a material has no code of its own and so shares a program with every other plain one.
export const plain = (m) => m.customProgramCacheKey?.() === `sendy${EMPTY}`;
export const std = (o, x) => lit(new THREE.MeshStandardMaterial(o), x);
export const phys = (o, x) => lit(new THREE.MeshPhysicalMaterial(o), x);
export const forget = (m) => m.dispose();
