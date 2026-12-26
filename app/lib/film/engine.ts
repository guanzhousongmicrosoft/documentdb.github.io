/**
 * Draws the film: 2,400 documents that build one shape after another. The places of all documents in all shapes lie in
 * one texture; the graphics chip mixes two of them, so that a frame costs the page almost nothing.
 */
import {
  NeutralToneMapping, BufferAttribute, Color, DataTexture, ExtrudeGeometry, FloatType, Fog, Group, InstancedBufferGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, NearestFilter, PerspectiveCamera, PlaneGeometry, PMREMGenerator, RGBAFormat, Scene, Shape as Outline, Vector3, WebGLRenderer,
} from "three";
import { builders, SHEETS, type Shape, type ShapeName, type Sheet } from "./shapes";

const TEXELS = 5;
const FOV = 26;

export type Layout = {
  /** The part of the screen that the shape may use, from 0 to 1: left, top, width, height */
  room: [number, number, number, number];
};

export type Film = {
  /** Shows the mix of two shapes. 0 is the first, 1 the second. */
  show(from: ShapeName, to: ShapeName, mix: number, room: Layout["room"]): void;
  resize(width: number, height: number, ratio: number): void;
  /** Turns by the pointer: around and above, in radians */
  turn(around: number, above: number): void;
  render(seconds: number): void;
  dispose(): void;
};

function sheetGeometry() {
  const r = 0.11;
  const outline = new Outline();
  outline.moveTo(-0.5 + r, -0.5);
  outline.lineTo(0.5 - r, -0.5);
  outline.quadraticCurveTo(0.5, -0.5, 0.5, -0.5 + r);
  outline.lineTo(0.5, 0.5 - r);
  outline.quadraticCurveTo(0.5, 0.5, 0.5 - r, 0.5);
  outline.lineTo(-0.5 + r, 0.5);
  outline.quadraticCurveTo(-0.5, 0.5, -0.5, 0.5 - r);
  outline.lineTo(-0.5, -0.5 + r);
  outline.quadraticCurveTo(-0.5, -0.5, -0.5 + r, -0.5);
  const solid = new ExtrudeGeometry(outline, { depth: 1, bevelEnabled: false, curveSegments: 3 });
  solid.translate(0, 0, -0.5);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute("position", solid.getAttribute("position"));
  geometry.setAttribute("normal", solid.getAttribute("normal"));
  geometry.instanceCount = SHEETS;
  const chance = new Float32Array(SHEETS * 4);
  for (let i = 0; i < chance.length; i++) chance[i] = (Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1;
  geometry.setAttribute("chance", new BufferAttribute(chance.map(Math.abs), 4));
  Object.assign(geometry.getAttribute("chance"), { isInstancedBufferAttribute: true, meshPerAttribute: 1 });
  solid.dispose();
  return geometry;
}

/** Puts the sheets of every shape in a like order, so that neighbors travel together */
function inOrder(sheets: Sheet[]) {
  const key = ({ at: [x, y, z] }: Sheet) => Math.round(y * 1.1) * 100 + Math.atan2(z, x);
  return [...sheets].sort((a, b) => key(b) - key(a));
}

function write(data: Float32Array, row: number, { sheets }: Shape) {
  const ordered = inOrder(sheets.slice(0, SHEETS));
  for (let i = 0; i < SHEETS; i++) {
    // What a shape has no use for waits, too small to see, next to a sheet that it uses
    const spare = i >= ordered.length;
    const { at, turn, size, color, glow, print, beat, axis, spin } = ordered[spare ? (i * 7) % ordered.length : i];
    const put = (texel: number, values: number[]) => data.set(values, ((row * TEXELS + texel) * SHEETS + i) * 4);
    put(0, [...at, glow]);
    put(1, turn);
    put(2, spare ? [0, 0, 0, -1] : [...size, beat]);
    put(3, [...color, print]);
    put(4, [...axis, spin]);
  }
}

const vertexHead = /* glsl */ `
uniform highp sampler2D places;
uniform float rowA, rowB, blend, seconds, paceA, paceB;
attribute vec4 chance;
varying vec3 vTint; varying vec3 vFace; varying vec3 vSide; varying float vGlow; varying float vSeed; varying float vPrint;
vec4 place(float row, int texel) { return texelFetch(places, ivec2(gl_InstanceID, int(row) * ${TEXELS} + texel), 0); }
vec3 rotate(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec4 join(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
void stand(float row, float pace, out vec3 at, out vec4 turn, out vec3 size, out vec4 tint, out float glow) {
  vec4 p = place(row, 0); vec4 s = place(row, 2); vec4 axis = place(row, 4);
  float angle = axis.w > 1.0 ? 0.6 * sin((axis.w - 1.0) * seconds) : axis.w * seconds;
  vec4 spin = vec4(0.0, sin(angle * 0.5), 0.0, cos(angle * 0.5));
  at = rotate(spin, p.xyz - axis.xyz) + axis.xyz;
  turn = join(spin, place(row, 1));
  size = s.xyz;
  tint = place(row, 3);
  float late = abs(fract(seconds * pace - s.w) - 0.5) * 2.0;
  glow = p.w + (s.w < 0.0 ? 0.0 : smoothstep(0.72, 1.0, late) * 0.4);
}
vec3 gAt; vec4 gTurn; vec3 gSize;
void settle() {
  vec3 atB, sizeB; vec4 turnB, tintA, tintB; float glowA, glowB;
  stand(rowA, paceA, gAt, gTurn, gSize, tintA, glowA);
  stand(rowB, paceB, atB, turnB, sizeB, tintB, glowB);
  // Every sheet starts and arrives at its own time
  float t = clamp((blend * 1.55 - chance.x * 0.3 - chance.y * 0.25) , 0.0, 1.0);
  t = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  float air = sin(3.14159 * t);
  vec3 drift = (chance.yzw - 0.5) * 2.0;
  gAt = mix(gAt, atB, t) + air * (drift * vec3(1.5, 1.1, 1.8) + normalize(gAt + atB + 0.001) * 0.9);
  if (dot(gTurn, turnB) < 0.0) turnB = -turnB;
  gTurn = normalize(mix(gTurn, turnB, t));
  float tumble = 6.28318 * t * (chance.z > 0.5 ? 1.0 : -1.0);
  gTurn = join(gTurn, vec4(normalize(drift + 0.01) * sin(tumble * 0.5), cos(tumble * 0.5)));
  gSize = mix(gSize, sizeB, t);
  vTint = mix(tintA.rgb, tintB.rgb, t);
  vPrint = max(mix(tintA.a, tintB.a, t), smoothstep(0.1, 0.6, air));
  vGlow = mix(glowA, glowB, t) + air * 0.05;
  vSeed = chance.w;
}
`;

const fragmentHead = /* glsl */ `
varying vec3 vTint; varying vec3 vFace; varying vec3 vSide; varying float vGlow; varying float vSeed; varying float vPrint;
`;

/** The studio around the shapes: large soft lights on black, which is what makes metal look like metal */
function studio() {
  const room = new Scene();
  const light = (x: number, y: number, z: number, w: number, h: number, strength: number, color = 0xffffff) => {
    const panel = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), side: 2 }));
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    room.add(panel);
  };
  light(0, 9, 1, 9, 5, 7);
  light(-8, 2.5, 3, 1.6, 9, 9);
  light(8, 1.5, 2, 1.1, 9, 7);
  light(5, 3, -8, 9, 2.4, 5, 0x6fa8ff);
  light(-6, -2, -7, 5, 3, 2.6, 0x3b6cff);
  light(0, 1, 10, 7, 1.3, 1.6);
  light(0, -8, 0, 14, 14, 0.16);
  return room;
}

export function createFilm(canvas: HTMLCanvasElement, names: ShapeName[]): Film {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.5, 80);
  const pmrem = new PMREMGenerator(renderer);
  const lights = studio();
  const environment = pmrem.fromScene(lights, 0.025);
  scene.environment = environment.texture;

  const data = new Float32Array(SHEETS * TEXELS * names.length * 4);
  const shapes = new Map(names.map((name, row) => {
    const built = builders[name]();
    write(data, row, built);
    return [name, { ...built, sheets: [], row }];
  }));
  const places = new DataTexture(data, SHEETS, TEXELS * names.length, RGBAFormat, FloatType);
  places.minFilter = places.magFilter = NearestFilter;
  places.needsUpdate = true;

  const uniforms = {
    places: { value: places }, rowA: { value: 0 }, rowB: { value: 0 }, blend: { value: 0 }, seconds: { value: 0 },
    paceA: { value: 0 }, paceB: { value: 0 },
  };
  const material = new MeshStandardMaterial({ metalness: 0.86, roughness: 0.34, envMapIntensity: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${vertexHead}`)
      .replace("#include <beginnormal_vertex>", "settle(); vec3 objectNormal = normalize(rotate(gTurn, normal / max(gSize, vec3(0.0005)))); vFace = position; vSide = normal;")
      .replace("#include <begin_vertex>", "vec3 transformed = gAt + rotate(gTurn, position * gSize);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${fragmentHead}`)
      .replace("#include <color_fragment>", /* glsl */ `
        diffuseColor.rgb *= vTint;
        // Lines of text, on sheets that are large enough to show them
        vec2 onSheet = vFace.xy + 0.5;
        float sharp = 1.0 - smoothstep(0.03, 0.09, fwidth(onSheet.y));
        float line = floor(onSheet.y * 8.0);
        float reach = 0.35 + 0.5 * fract(sin(line * 12.9 + vSeed * 78.2) * 43758.5);
        float ink = step(0.3, fract(onSheet.y * 8.0)) * step(fract(onSheet.y * 8.0), 0.68) * step(0.12, onSheet.x) * step(onSheet.x, reach)
          * step(0.5, line) * step(line, 6.5) * step(0.5, abs(vSide.z)) * sharp * vPrint;
        diffuseColor.rgb *= 1.0 - ink * 0.6;`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += (vTint * 1.1 + 0.03) * vGlow * 1.5;");
  };
  const geometry = sheetGeometry();
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  const group = new Group();
  group.add(mesh);
  scene.add(group);

  const fog = new Fog(0x000000, 1, 2);
  scene.fog = fog;

  let size: [number, number] = [1, 1];
  let pointer: [number, number] = [0, 0];
  const at = new Vector3();
  const look = new Vector3();

  const smooth = (t: number) => t * t * (3 - 2 * t);

  return {
    show(from, to, mix, room) {
      const [a, b] = [shapes.get(from)!, shapes.get(to)!];
      Object.assign(uniforms.rowA, { value: a.row });
      Object.assign(uniforms.rowB, { value: b.row });
      uniforms.blend.value = mix;
      uniforms.paceA.value = a.pace;
      uniforms.paceB.value = b.pace;
      const t = smooth(mix);
      const between = (x: number, y: number) => x + (y - x) * t;
      const [width, height] = size;
      const half = Math.tan((FOV * Math.PI) / 360);
      // Step back until the shape fits into the room that the text leaves
      const away = (shape: Shape) => Math.max(shape.frame[1] / (2 * half * room[3]), shape.frame[0] / (2 * half * room[2] * (width / height)));
      const distance = between(away(a), away(b)) * (1 + 0.16 * Math.sin(Math.PI * t));
      const around = between(a.camera[0], b.camera[0]) + pointer[0];
      const above = Math.min(1.35, Math.max(-0.4, between(a.camera[1], b.camera[1]) + pointer[1]));
      look.set(between(a.look[0], b.look[0]), between(a.look[1], b.look[1]), between(a.look[2], b.look[2]));
      at.set(Math.sin(around) * Math.cos(above), Math.sin(above), Math.cos(around) * Math.cos(above)).multiplyScalar(distance).add(look);
      camera.position.copy(at);
      camera.lookAt(look);
      [fog.near, fog.far] = [distance * 0.94, distance * 1.75];
      const x = (0.5 - (room[0] + room[2] / 2)) * width;
      const y = (0.5 - (room[1] + room[3] / 2)) * height;
      camera.setViewOffset(width, height, x, y, width, height);
      scene.environmentRotation.y = around * 1.6;
    },
    resize(width, height, ratio) {
      size = [width, height];
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    turn(around, above) {
      pointer = [around, above];
    },
    render(seconds) {
      uniforms.seconds.value = seconds;
      renderer.render(scene, camera);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      places.dispose();
      environment.dispose();
      pmrem.dispose();
      lights.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        object.geometry.dispose();
        (object.material as MeshBasicMaterial).dispose();
      });
      renderer.dispose();
    },
  };
}
