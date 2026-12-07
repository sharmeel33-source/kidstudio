/**
 * The material that draws a logo on the cloth and makes it look like its
 * production method. One shader for every method, so switching is instant.
 *
 * Everything with a texture (threads, weave, bevels) is measured in millimetres,
 * so a bigger logo gets more stitches, not bigger ones.
 */
import * as THREE from 'three'
import type { Box } from '@/features/designs/placement/measure'
import type { Method } from '@/features/designs/placement/schema'
import type { EffectMaps } from './maps'
import { patchMargin, PATCH_SHAPES, type Patch } from './patch'

const METHOD_ID: Record<Method, number> = {
  embroidery: 1, screen_print: 2, heat_transfer: 3, woven_patch: 4,
}

/** how far a patch stands off the shirt, in model units (metres) */
const PATCH_LIFT = 0.0012

export interface LogoUniforms {
  uSelected: { value: number }
  uOutline: { value: THREE.Color }
  uMethod: { value: number }
  uSizeMm: { value: THREE.Vector2 }
  uOuterHalf: { value: THREE.Vector2 }
  uArtPx: { value: THREE.Vector2 }
  uPadPx: { value: number }
  uFlat: { value: THREE.Texture | null }
  uField: { value: THREE.Texture | null }
  uShape: { value: number }
  uMargin: { value: number }
  uPatchColour: { value: THREE.Color }
  uBorderColour: { value: THREE.Color }
  uLift: { value: number }
}

export interface LogoLook {
  box: Box
  /** the patch, or the logo itself */
  outer: Box
  method: Method | null
  patch: Patch
  selected: boolean
}

export function createLogoMaterial(maps: EffectMaps, accent: string): THREE.MeshStandardMaterial {
  const map = maps.full.clone() // each skin places the picture with its own matrix
  map.matrixAutoUpdate = false

  const uniforms: LogoUniforms = {
    uSelected: { value: 0 },
    uOutline: { value: new THREE.Color(accent) },
    uMethod: { value: 0 },
    uSizeMm: { value: new THREE.Vector2() },
    uOuterHalf: { value: new THREE.Vector2() },
    uArtPx: { value: new THREE.Vector2(...maps.artPx) },
    uPadPx: { value: maps.padPx },
    uFlat: { value: maps.flat },
    uField: { value: maps.field },
    uShape: { value: 0 },
    uMargin: { value: 0 },
    uPatchColour: { value: new THREE.Color() },
    uBorderColour: { value: new THREE.Color() },
    uLift: { value: 0 },
  }

  const material = new THREE.MeshStandardMaterial({
    map,
    metalness: 0,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  })
  material.userData.uniforms = uniforms
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'uniform float uLift;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed += normalize(objectNormal) * uLift;',
    )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\n' + DECLARATIONS)
      .replace('#include <map_fragment>', SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = lgRough;')
      .replace('#include <normal_fragment_maps>', BUMPS)
      .replace('#include <opaque_fragment>', SHEEN + '\n#include <opaque_fragment>')
  }
  material.customProgramCacheKey = () => 'kidstudio-logo-v2'
  return material
}

export function updateLogoMaterial(material: THREE.MeshStandardMaterial, look: LogoLook) {
  const u = material.userData.uniforms as LogoUniforms
  const { box, outer, method, patch } = look
  const isPatch = method === 'woven_patch'

  u.uSelected.value = look.selected ? 1 : 0
  u.uMethod.value = method ? METHOD_ID[method] : 0
  u.uSizeMm.value.set(box.width_mm, box.height_mm)
  u.uOuterHalf.value.set(outer.width_mm / 2, outer.height_mm / 2)
  u.uShape.value = PATCH_SHAPES.indexOf(patch.shape)
  u.uMargin.value = patchMargin(box, patch)
  u.uPatchColour.value.set(patch.background)
  u.uBorderColour.value.set(patch.border)
  u.uLift.value = isPatch ? PATCH_LIFT : 0
}

const DECLARATIONS = /* glsl */ `
uniform float uSelected, uPadPx, uMargin;
uniform int uMethod, uShape;
uniform vec3 uOutline, uPatchColour, uBorderColour;
uniform vec2 uSizeMm, uOuterHalf, uArtPx;
uniform sampler2D uFlat, uField;

float lgHash(float n) { return fract(sin(n * 91.7) * 43758.5453); }

vec2 lgTexUv(vec2 mm) {
  vec2 logo = mm / uSizeMm + 0.5;
  return (logo * uArtPx + uPadPx) / (uArtPx + 2.0 * uPadPx);
}

// distances in millimetres, positive inside
vec4 lgField(vec2 mm) {
  vec2 uv = lgTexUv(mm);
  vec2 inside = clamp(uv, 0.0, 1.0);
  float mmPerPx = uSizeMm.x / uArtPx.x;
  float beyond = length((uv - inside) * (uArtPx + 2.0 * uPadPx)) * mmPerPx;
  vec4 f = texture2D(uField, inside);
  return vec4(f.r * mmPerPx - beyond, f.g * mmPerPx, f.b, f.a * mmPerPx - beyond);
}

float lgBox(vec2 p, vec2 half_, float radius) {
  vec2 q = abs(p) - half_ + radius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

float lgPatch(vec2 mm) {
  vec2 half_ = uSizeMm * 0.5 + uMargin;
  if (uShape == 0) return -lgBox(mm, half_, 0.3);
  if (uShape == 1) return -lgBox(mm, half_, min(half_.x, half_.y) * 0.35);
  if (uShape == 2) return uOuterHalf.x - length(mm);
  return lgField(mm).a + uMargin;
}

// 1 when a repeating detail is big enough on screen to draw without shimmering
float lgDetail(float cycles) { return 1.0 - smoothstep(0.45, 0.9, fwidth(cycles)); }
`

const SURFACE = /* glsl */ `
vec2 lgMm = (vMapUv - 0.5) * uSizeMm;
float lgAway = lgBox(lgMm, uOuterHalf, 0.0);
vec4 lgFull = texture2D(map, lgTexUv(lgMm));
vec3 lgSolid = texture2D(uFlat, lgTexUv(lgMm)).rgb;
vec4 f = lgField(lgMm);
float aa = max(fwidth(lgMm.x) + fwidth(lgMm.y), 0.02) * 0.6;

vec3 lgColour = lgFull.rgb;
float lgAlpha = lgFull.a * step(abs(vMapUv.x - 0.5), 0.5) * step(abs(vMapUv.y - 0.5), 0.5);
float lgShadow = 0.0;
float lgRough = 0.75;
vec2 lgSlope = vec2(0.0);   // rise of the surface per mm across and down
float lgThread = 0.0;       // stitch direction, radians

const float E = 0.25;       // step for slopes, mm

if (uMethod == 1) {
  // ── embroidery: rows of satin thread over a soft raised edge ──
  lgThread = f.b * PI;
  vec2 along = vec2(cos(lgThread), sin(lgThread));
  vec2 across = vec2(-along.y, along.x);
  float pitch = 0.75;
  float t = dot(lgMm, across) / pitch;
  float row = floor(t);
  float detail = lgDetail(t);
  float ridge = sin(fract(t) * PI);
  // each row ends a little differently: a soft, stitched edge
  float reach = f.r + (lgHash(row) - 0.5) * 0.55 * detail;
  lgAlpha = smoothstep(-aa - 0.08, aa + 0.08, reach);

  float stitch = fract(dot(lgMm, along) / 3.2 + lgHash(row + 7.0));
  float knot = 1.0 - smoothstep(0.0, 0.09, min(stitch, 1.0 - stitch));
  lgColour = lgSolid
    * (1.0 - detail * (0.34 * (1.0 - ridge) + 0.12 * knot))
    * (1.0 + detail * (lgHash(row) - 0.5) * 0.18);

  float bevel = 1.3;
  vec2 inward = vec2(
    lgField(lgMm + vec2(E, 0.0)).g - lgField(lgMm - vec2(E, 0.0)).g,
    lgField(lgMm + vec2(0.0, E)).g - lgField(lgMm - vec2(0.0, E)).g) / (2.0 * E);
  lgSlope = inward * (1.0 - clamp(f.g / bevel, 0.0, 1.0)) * 1.4
    + across * cos(fract(t) * PI) * 0.55 * detail;
  lgRough = 0.55;
  lgShadow = 0.3 * smoothstep(-1.0, 0.2, lgField(lgMm - vec2(0.35, 0.75)).r);

} else if (uMethod == 2) {
  // ── screen print: flat matte ink, cloth weave showing through ──
  vec2 w = lgMm / 0.7;
  float detail = lgDetail(w.x) * lgDetail(w.y);
  float gap = sin(w.x * PI) * sin(w.y * PI);
  lgColour = lgSolid * (1.0 + 0.07 * gap * detail);
  lgAlpha = smoothstep(-aa, aa, f.r) * (0.93 - 0.14 * detail * abs(gap));
  lgSlope = vec2(cos(w.x * PI) * sin(w.y * PI), sin(w.x * PI) * cos(w.y * PI)) * 0.22 * detail;
  lgRough = 1.0;

} else if (uMethod == 3) {
  // ── heat transfer: smooth glossy film with a very thin edge ──
  lgAlpha = smoothstep(-aa, aa, f.r) * max(lgFull.a, 1.0 - smoothstep(0.0, 0.6, f.r));
  vec2 inward = vec2(
    lgField(lgMm + vec2(E, 0.0)).r - lgField(lgMm - vec2(E, 0.0)).r,
    lgField(lgMm + vec2(0.0, E)).r - lgField(lgMm - vec2(0.0, E)).r) / (2.0 * E);
  lgSlope = inward * (1.0 - smoothstep(0.0, 0.5, f.r)) * 0.6;
  lgRough = 0.26;
  lgShadow = 0.2 * smoothstep(-0.35, 0.1, lgField(lgMm - vec2(0.15, 0.3)).r);

} else if (uMethod == 4) {
  // ── woven patch: its own cloth, a wrapped stitched border, raised ──
  float edge = lgPatch(lgMm);
  vec2 inward = vec2(
    lgPatch(lgMm + vec2(E, 0.0)) - lgPatch(lgMm - vec2(E, 0.0)),
    lgPatch(lgMm + vec2(0.0, E)) - lgPatch(lgMm - vec2(0.0, E))) / (2.0 * E);
  float border = min(2.2, uMargin * 0.8);

  vec2 w = lgMm / 0.9;
  float detail = lgDetail(w.x) * lgDetail(w.y);
  float over = mod(floor(w.x) + floor(w.y), 2.0);
  vec2 inCell = fract(w) * PI;
  float yarn = mix(sin(inCell.x), sin(inCell.y), over);

  lgColour = mix(uPatchColour, lgSolid, smoothstep(-aa, aa, f.r))
    * (1.0 - detail * 0.34 * (1.0 - yarn));
  lgSlope = mix(vec2(cos(inCell.x), 0.0), vec2(0.0, cos(inCell.y)), over) * 0.3 * detail;

  float inBorder = 1.0 - smoothstep(border - aa, border + aa, edge);
  if (inBorder > 0.0) {
    // threads wrapped over the edge, spaced along it
    float along = abs(inward.y) > abs(inward.x) ? lgMm.x : lgMm.y;
    float turn = (along + edge * 0.5) / 1.1;
    float wrap = lgDetail(turn);
    // the added light keeps the wraps visible on black thread
    float crest = sin(fract(turn) * PI);
    vec3 thread = uBorderColour * (1.0 - wrap * 0.5 * (1.0 - crest)) + wrap * 0.035 * crest * crest;
    lgColour = mix(lgColour, thread, inBorder);
    float roll = clamp(edge / border, 0.0, 1.0);
    lgSlope = mix(lgSlope, inward * cos(roll * PI) * 0.9, inBorder);
  }
  lgAlpha = smoothstep(-aa, aa, edge);
  lgRough = 0.8;
  lgShadow = 0.45 * smoothstep(-2.0, 0.3, lgPatch(lgMm - vec2(0.5, 1.2)));
}

if (lgAway > 3.0) { lgAlpha = 0.0; lgShadow = 0.0; }
float lgCover = lgAlpha + lgShadow * (1.0 - lgAlpha);
float lgLit = lgCover > 0.0 ? lgAlpha / lgCover : 0.0;

// dashed frame around the selected logo
if (uSelected > 0.5 && lgAway > 0.7 && lgAway < 1.7
    && fract((lgMm.x + lgMm.y) / 5.0) < 0.65) {
  lgColour = uOutline;
  lgCover = 1.0;
  lgLit = 1.0;
  lgSlope = vec2(0.0);
}
if (lgCover < 0.01) discard;
diffuseColor = vec4(lgColour, lgCover);
`

const BUMPS = /* glsl */ `
// screen directions of the logo's "across" and "down", for bumps and sheen
vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
vec2 st0 = dFdx(lgMm), st1 = dFdy(lgMm);
vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
vec3 lgT = q1p * st0.x + q0p * st1.x;
vec3 lgB = q1p * st0.y + q0p * st1.y;
float lgScale = max(dot(lgT, lgT), dot(lgB, lgB));
lgScale = lgScale > 0.0 ? inversesqrt(lgScale) : 0.0;
lgT *= lgScale;
lgB *= lgScale;
normal = normalize(normal - lgT * lgSlope.x - lgB * lgSlope.y);
`

const SHEEN = /* glsl */ `
// silky thread: the highlight depends on which way the stitches run
#if NUM_DIR_LIGHTS > 0
if (uMethod == 1) {
  vec3 thread = normalize(lgT * cos(lgThread) + lgB * sin(lgThread) + vec3(1e-5));
  vec3 view = normalize(vViewPosition);
  vec3 silk = mix(lgColour, vec3(1.0), 0.25);
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
    float th = dot(thread, normalize(directionalLights[i].direction + view));
    outgoingLight += silk * directionalLights[i].color * 0.14
      * pow(sqrt(max(0.0, 1.0 - th * th)), 22.0)
      * clamp(dot(normal, directionalLights[i].direction) + 0.25, 0.0, 1.0);
  }
}
#endif
outgoingLight *= lgLit; // the shadow part stays black
`
