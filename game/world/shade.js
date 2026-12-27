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
};

// Tone curve and grade, shared by the full post chain and by the direct-to-screen path on Low.
export const GRADE = /* glsl */ `
const vec3 uLift = vec3(.010, .014, .040), uGain = vec3(1.02, 1., .975); const float uSat = 1.1, uContrast = .36;
vec3 sendyGrade(vec3 c){
  // Khronos neutral curve: keeps brand reds and blues true while rolling highlights off.
  float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o;
  float p = max(c.r, max(c.g, c.b)); const float S = 0.76; 
  if (p > S) { float d = 1. - S, np = 1. - d * d / (p + d - S); c *= np / p; float g = 1. - 1. / (0.15 * (p - np) + 1.); c = mix(c, vec3(np), g); }
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, uSat);
  c = max(c, 0.); vec3 s = sqrt(c); s = mix(s, s * s * (3. - 2. * s), uContrast); c = s * s;
  c = c * uGain + uLift * (1. - smoothstep(0., .45, l)) * .5;
  return clamp(c, 0., 1.);
}`;
export const gradeU = { uExpose: { value: 1 } };

THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `${GRADE}\nvec3 CustomToneMapping(vec3 color){ return sendyGrade(color * toneMappingExposure); }`);

// Percentage-closer soft shadows: sharp where the caster touches, softer further away.
{
  const c = THREE.ShaderChunk.shadowmap_pars_fragment, a = c.indexOf('float getShadow('), b = c.indexOf('#if NUM_POINT_LIGHT_SHADOWS', a) > 0 ? c.indexOf('vec2 cubeToUV', a) : -1;
  const end = b > 0 ? b : c.lastIndexOf('#endif'); let tail = c.slice(end); const lead = c.slice(a, end), cm = lead.lastIndexOf('// cubeToUV'); if (cm > 0) tail = lead.slice(cm) + tail;
  THREE.ShaderChunk.shadowmap_pars_fragment = `${c.slice(0, a)}
  #ifndef SHADOW_TAPS
    #define SHADOW_TAPS 10
  #endif
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
  vec2 vogel(int i, float n, float phi){ float r = sqrt((float(i) + .5) / n), t = float(i) * 2.39996323 + phi; return vec2(cos(t), sin(t)) * r; }
  float cmpBil(sampler2D m, vec2 uv, float z, vec2 size){
    vec2 px = 1. / size, f = fract(uv * size - .5), b = (floor(uv * size - .5) + .5) * px;
    return mix(mix(texture2DCompare(m, b, z), texture2DCompare(m, b + vec2(px.x, 0.), z), f.x), mix(texture2DCompare(m, b + vec2(0., px.y), z), texture2DCompare(m, b + px, z), f.x), f.y);
  }
  float getShadow(sampler2D shadowMap, vec2 size, float intensity, float bias, float radius, vec4 sc){
    sc.xyz /= sc.w; sc.z += bias;
    if (sc.x < 0. || sc.x > 1. || sc.y < 0. || sc.y > 1. || sc.z > 1.) return 1.;
    float phi = ign(gl_FragCoord.xy) * 6.2831853, sum = 0.; vec2 px = 1. / size;
    #ifdef SHADOW_SOFT
      float bl = 0., bn = 0.; for (int i = 0; i < 6; i++) { float d = unpackRGBAToDepth(texture2D(shadowMap, sc.xy + vogel(i, 6., phi) * px * radius * 5.)); if (d < sc.z) { bl += d; bn += 1.; } }
      if (bn < .5) return 1.;
      float w = clamp((sc.z - bl / bn) * 120., .35, 5.) * radius;
    #else
      float w = radius * 1.1;
    #endif
    for (int i = 0; i < SHADOW_TAPS; i++) {
      #ifdef SHADOW_SOFT
        sum += texture2DCompare(shadowMap, sc.xy + vogel(i, float(SHADOW_TAPS), phi) * px * w, sc.z);
      #else
        sum += cmpBil(shadowMap, sc.xy + vogel(i, float(SHADOW_TAPS), 0.) * px * w, sc.z, size);
      #endif
    }
    return mix(1., sum / float(SHADOW_TAPS), intensity);
  }
  ${tail}`;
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
uniform sampler2D tA, tB; uniform vec4 uRect; uniform vec3 uBulb[3]; uniform float uAO, uBounce, uTime; uniform vec3 uHaze; uniform vec4 uHazeK; uniform vec4 uTorch; uniform vec3 uFlash; uniform vec3 uWarm;
float gAO;`;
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
  #ifdef TRANSLUCENT
    reflectedLight.indirectDiffuse += alb * uWarm * TRANSLUCENT * (.35 + .65 * pow(1. - abs(nv), 1.5)) * smoothstep(-.1, .8, dh + .25);
  #endif
  if (uTorch.w > 0.) { float t = exp(-dot(vWP.xz - uTorch.xz, vWP.xz - uTorch.xz) * uTorch.y) * uTorch.w; reflectedLight.indirectDiffuse += alb * vec3(1., .93, .78) * t * 3.; }
  reflectedLight.indirectDiffuse += alb * uFlash * (.55 + .45 * wn.y);
}`;
const HAZE = /* glsl */ `
{ float d = length(vViewPosition), h = smoothstep(uHazeK.x, uHazeK.y, d) * uHazeK.w; gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, h); }`;

export const tier = { taps: 10, soft: false };
const all = new Set();
// Turn a standard/physical material into one that uses the shared lighting.
export function lit(m, { glow, extraPars = '', extraColor = '', extraVert = '', vertPars = '', extraEnd = '', extraLight = '', uniforms = {}, key = '', translucent = 0 } = {}) {
  m.defines = { ...m.defines }; if (translucent) m.defines.TRANSLUCENT = translucent.toFixed(3); all.add(m); applyTier(m); m.fog = false;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, uniforms); m.userData.shader = s;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VARY}\n${vertPars}`).replace('#include <project_vertex>', `${extraVert}\n#include <project_vertex>\n${VERT}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}\n${extraPars}`).replace('#include <color_fragment>', `#include <color_fragment>\n${extraColor}`).replace('#include <aomap_fragment>', LIGHT + extraLight).replace('#include <tonemapping_fragment>', `${extraEnd}\n${HAZE}\n#include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => `sendy${key}${extraColor.length}${extraVert.length}${extraEnd.length}${extraPars.length}${extraLight.length}`; return m;
}
function applyTier(m) { m.defines.SHADOW_TAPS = tier.taps; if (tier.soft) m.defines.SHADOW_SOFT = ''; else delete m.defines.SHADOW_SOFT; }
export function setShadowTier(taps, soft) { tier.taps = taps; tier.soft = soft; for (const m of all) { applyTier(m); m.needsUpdate = true; } }
export const std = (o, x) => lit(new THREE.MeshStandardMaterial(o), x);
export const phys = (o, x) => lit(new THREE.MeshPhysicalMaterial(o), x);
export const forget = (m) => { all.delete(m); m.dispose(); };
