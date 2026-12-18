/**
 * Materials: Blinn-Phong with an optional rim light, the debug shading modes, and the
 * shader materials for additive/translucent effects and point particles.
 */
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  MeshPhongMaterial,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Texture,
} from "three";
import type { RGB } from "../../core/levels";

export type PhongOptions = {
  map?: Texture | null;
  tint?: RGB;
  /** Self-illumination; with a map, the map also drives the emissive colour. */
  emit?: RGB;
  spec?: number;
  /** Fresnel rim strength (0 = none). */
  rim?: number;
  rimColor?: RGB;
};

export function phong(o: PhongOptions) {
  const m = new MeshPhongMaterial({
    map: o.map ?? null,
    color: new Color(...(o.tint ?? [1, 1, 1])),
    specular: new Color().setScalar((o.spec ?? 0.3) * 0.35),
    shininess: 60,
    emissive: new Color(...(o.emit ?? [0, 0, 0])),
    emissiveMap: o.emit && o.map ? o.map : null,
    side: DoubleSide,
  });
  if (o.rim) {
    const uniforms = { uRim: { value: o.rim }, uRimC: { value: new Color(...(o.rimColor ?? [0.55, 0.5, 0.95])) } };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.fragmentShader =
        "uniform float uRim;uniform vec3 uRimC;\n" +
        s.fragmentShader.replace(
          "#include <opaque_fragment>",
          "outgoingLight+=uRim*pow(1.0-max(dot(normal,normalize(vViewPosition)),0.0),3.0)*uRimC;\n#include <opaque_fragment>",
        );
    };
    m.customProgramCacheKey = () => "rim";
  }
  return m;
}

/* ---------- Shading modes 1–3: world normals, distance to camera, UV ---------- */

const MODE_VS = `varying vec3 vN,vW;varying vec2 vUv;
void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;vN=mat3(modelMatrix)*normal;vUv=uv;gl_Position=projectionMatrix*viewMatrix*w;}`;
const MODE_BODY = [
  "gl_FragColor=vec4(normalize(vN)*0.5+0.5,1.0);",
  "float k=1.0-clamp(length(cameraPosition-vW)/uFar,0.0,1.0);gl_FragColor=vec4(vec3(k*k),1.0);",
  "gl_FragColor=vec4(fract(vUv),0.25,1.0);",
];

export function createModeMaterials() {
  const uFar = { value: 20 };
  const materials = MODE_BODY.map(
    (body) =>
      new ShaderMaterial({
        uniforms: { uFar },
        vertexShader: MODE_VS,
        fragmentShader: `uniform float uFar;varying vec3 vN,vW;varying vec2 vUv;void main(){${body}}`,
        side: DoubleSide,
      }),
  );
  return { materials, uFar };
}

/* ---------- Effects: colour × texture alpha × strength ---------- */

const FX_VS = `uniform vec2 uOff;varying vec2 vUv;
void main(){vUv=uv+uOff;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const FX_FS = `uniform sampler2D map;uniform vec3 uColor;uniform float uAlpha;varying vec2 vUv;
void main(){gl_FragColor=vec4(uColor,texture2D(map,vUv).a*uAlpha);}`;

/** Flowing light along floor cracks: three warped value-noise layers, brightness I^0.65. */
const FLOW_FS = `uniform sampler2D map;uniform vec3 uColor;uniform float uAlpha,uTime;varying vec2 vUv;
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash2(i),hash2(i+vec2(1.0,0.0)),f.x),mix(hash2(i+vec2(0.0,1.0)),hash2(i+vec2(1.0,1.0)),f.x),f.y);}
void main(){vec4 tx=texture2D(map,vUv);float I=tx.b,ph=tx.r/max(I,0.004);vec2 q=vUv*1.6;float t=uTime;
 float n1=vnoise(q+vec2(t*0.21,-t*0.15)),n2=vnoise(q*2.2-vec2(t*0.27,t*0.09)+n1*1.7),n3=vnoise(q*0.6+vec2(-t*0.05,t*0.07));
 float field=smoothstep(0.5,0.85,n1*0.45+n2*0.35+n3*0.3),along=0.55+0.45*sin(ph*14.0-t*2.4+n2*7.0),flick=0.8+0.2*vnoise(vec2(t*7.0,ph*4.0+n1*9.0));
 gl_FragColor=vec4(uColor,uAlpha*pow(I,0.65)*(0.035+field*along*flick*0.75));}`;

export type FxUniforms = {
  map: { value: Texture | null };
  uColor: { value: Vector3 };
  uAlpha: { value: number };
  uOff: { value: Vector2 };
};

export function fxMaterial() {
  const uniforms: FxUniforms = { map: { value: null }, uColor: { value: new Vector3() }, uAlpha: { value: 0 }, uOff: { value: new Vector2() } };
  return new ShaderMaterial({ uniforms, vertexShader: FX_VS, fragmentShader: FX_FS, transparent: true, depthWrite: false, side: DoubleSide });
}

export function crackFlowMaterial(mask: Texture) {
  return new ShaderMaterial({
    uniforms: { map: { value: mask }, uColor: { value: new Vector3() }, uAlpha: { value: 0 }, uTime: { value: 0 }, uOff: { value: new Vector2() } },
    vertexShader: FX_VS,
    fragmentShader: FLOW_FS,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
}

/* ---------- Points: per-particle colour, strength and world size ---------- */

const POINTS_VS = `attribute vec3 aColor;attribute float aAlpha,aSize;uniform float uScale;varying vec3 vC;varying float vA;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=aSize*uScale/max(-mv.z,0.05);vC=aColor;vA=aAlpha;}`;
const POINTS_FS = `uniform sampler2D map;varying vec3 vC;varying float vA;
void main(){gl_FragColor=vec4(vC,texture2D(map,gl_PointCoord).a*vA);}`;

/** `uScale` converts world size to pixels: viewport height / (2·tan(fov/2)). */
export function pointsMaterial(sprite: Texture, uScale: { value: number }) {
  return new ShaderMaterial({
    uniforms: { map: { value: sprite }, uScale },
    vertexShader: POINTS_VS,
    fragmentShader: POINTS_FS,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
}
