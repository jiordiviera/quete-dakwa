// Original street materials. The 512 m Blender light plate is aligned with OSM,
// not the camera. No extra district meshes, rays, post-processing or render targets.
import * as THREE from 'three';
import { dressShops } from './shopfront';
import { HERO_BUILDINGS } from './heroStreet';

type Finish = 'mineral' | 'pavement' | 'plaster' | 'soil' | 'glazing' | 'mark';
const finishes: Record<string, Finish> = {
  MAT_asphalt: 'mineral', MAT_sidewalk: 'pavement', MAT_ground: 'soil', MAT_wall: 'plaster',
  MAT_glass: 'glazing', MAT_glass_modern: 'glazing', MAT_hero_glass: 'glazing', MAT_paint: 'mark',
};

// Gradated air to keep the horizon legible instead of a solid grey ceiling.
// Drawn as the renderer's background, never submitted to district LOD/shadow passes.
export function morningSky(realistic = false) {
  const w = 128, h = 64, data = new Uint8Array(w * h * 4);
  const horizon = new THREE.Color(realistic ? '#c6d6d7' : '#ebcfa9'), mid = new THREE.Color(realistic ? '#9ac5d8' : '#a9c7d0'), top = new THREE.Color(realistic ? '#648fae' : '#5384a5');
  const c = new THREE.Color();
  for (let y = 0; y < h; y++) {
    const elevation = Math.sin(((y + 0.5) / h - 0.5) * Math.PI);
    c.copy(horizon).lerp(mid, THREE.MathUtils.smoothstep(elevation, -0.02, 0.27))
      .lerp(top, THREE.MathUtils.smoothstep(elevation, 0.21, 0.95)).convertLinearToSRGB();
    for (let x = 0; x < w; x++) data.set([c.r * 255, c.g * 255, c.b * 255, 255], (y * w + x) * 4);
  }
  const sky = new THREE.DataTexture(data, w, h);
  sky.colorSpace = THREE.SRGBColorSpace;
  sky.mapping = THREE.EquirectangularReflectionMapping;
  sky.minFilter = sky.magFilter = THREE.LinearFilter; sky.needsUpdate = true;
  return sky;
}

export function paintDistrict(root: THREE.Object3D, signal: AbortSignal, realistic = false, heroStreet = false) {
  dressShops(root, signal, heroStreet ? new Set(HERO_BUILDINGS) : undefined);
  const interiors = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
  root.traverse(o => {
    const mesh=o as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
    if (!mesh.isMesh || mesh.material.name!=='MAT_dark' || !/^BLD_/.test(mesh.parent?.name ?? '')) return;
    if (!interiors.has(mesh.material)) {
      const room=mesh.material.clone();
      room.name='Akwa interior shade'; room.color.set('#4b4239');
      room.emissive.set('#1e160f'); room.emissiveIntensity=.20;
      interiors.set(mesh.material,room);
    }
    mesh.material=interiors.get(mesh.material)!;
  });
  signal.addEventListener('abort',()=>interiors.forEach(m=>m.dispose()),{once:true});
  const loader = new THREE.TextureLoader();
  // Art is optional: cached geometry and missions still launch if a texture is unavailable.
  const neutral = (v: number) => {
    const t = new THREE.DataTexture(new Uint8Array([v,v,v,255]), 1, 1); t.needsUpdate = true; return t;
  };
  const neutralLight = neutral(255), neutralGrain = neutral(128);
  const light = {value: neutralLight as THREE.Texture}, grain = {value: neutralGrain as THREE.Texture};
  const owned: THREE.Texture[] = [neutralLight, neutralGrain];
  function load(path: string, uniform: typeof light, repeat: boolean) {
    loader.load(path, (tex) => {
      if (signal.aborted) { tex.dispose(); return; }
      if (repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 2; }
      // Both files contain raw scalar data, not sRGB photographic colour.
      tex.colorSpace = THREE.NoColorSpace;
      owned.push(tex); uniform.value = tex;
    }, undefined, () => { /* Keep neutral 1px fallbacks. */ });
  }
  load('/art/quarter-light.png', light, false);
  load(realistic ? '/art/street-grain-realism.png' : '/art/street-grain.png', grain, true);
  signal.addEventListener('abort', () => owned.forEach(t => t.dispose()), {once:true});
  const foot = {value: new THREE.Vector3(0,-100,0)};
  const seen = new Set<THREE.Material>();
  root.traverse(o => {
    const materials = (o as THREE.Mesh).material;
    if (!materials) return;
    for (const mat of Array.isArray(materials) ? materials : [materials]) {
      const finish = finishes[mat.name];
      if (!finish || seen.has(mat)) continue;
      seen.add(mat);
      // Original signs/clothing/skin and original hue variations remain intact.
      mat.customProgramCacheKey = () => 'akwa-street-' + (realistic ? 'v3-' : 'v1-') + finish;
      mat.onBeforeCompile = shader => {
        shader.uniforms.streetFoot = foot;
        shader.uniforms.streetLight = light;
        shader.uniforms.streetGrain = grain;
        const world = `
          vec4 streetPoint = vec4(transformed, 1.);
          #ifdef USE_BATCHING
            streetPoint = batchingMatrix * streetPoint;
          #endif
          #ifdef USE_INSTANCING
            streetPoint = instanceMatrix * streetPoint;
          #endif
          vStreet = (modelMatrix * streetPoint).xyz;
        `;
        shader.vertexShader = 'varying vec3 vStreet;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + world);
        // Fades at the edge, so clamped map texels never streak into the distant district.
        const baked = `
          vec2 underFoot = (vStreet.xz - streetFoot.xz) / vec2(.38,.47);
          float contact = max(0.,1.-dot(underFoot,underFoot));
          diffuseColor.rgb *= 1.-.33*contact*contact*(1.-smoothstep(.15,.43,abs(vStreet.y-streetFoot.y)));
          #ifndef USE_SHADOWMAP
            vec2 uvLight = vec2(vStreet.x,-vStreet.z) / 512. + .5;
            float border = max(abs(vStreet.x),abs(vStreet.z));
            float cover = (1.-texture2D(streetLight, uvLight).r) * (1.-smoothstep(246.,256.,border));
            diffuseColor.rgb *= mix(vec3(1.), vec3(.38,.47,.61), cover * (1.-smoothstep(.20,.33,vStreet.y)));
          #endif
        `;
        let fac = finish === 'plaster' ? `
          // A continuous vertical texture with no per-facade UV seams.
          vec2 uvWall = vec2(vStreet.x + vStreet.z * .72, vStreet.y) / vec2(3.2,4.0);
          float runoff = texture2D(streetGrain, uvWall).g;
          float skirt = (1.-smoothstep(.20,1.5,vStreet.y)) * (.68+.32*runoff);
          diffuseColor.rgb *= (.80 + .33*runoff) * mix(vec3(1.),vec3(.69,.58,.48),skirt);
        ` : finish === 'glazing' ? `
          // Painted reflection bands; no extra reflection pass or normal map.
          float skyBand = smoothstep(.2, 9.0, vStreet.y);
          diffuseColor.rgb += mix(vec3(.012,.030,.037),vec3(.046,.083,.100),skyBand);
        ` : finish === 'mark' ? baked : `
          float grain = texture2D(streetGrain, vStreet.xz / ${finish === 'pavement' ? '3.2' : '2.7'}).${finish === 'pavement' ? 'b' : 'r'};
          diffuseColor.rgb *= ${finish === 'mineral' ? 'vec3(.78,.84,.88) * (.72 + .60*grain)' : finish === 'soil' ? 'vec3(1.02,.92,.79) * (.76 + .48*grain)' : 'vec3(.96,.93,.87) * (.56 + .76*grain)'};
        ` + baked;
        // Colab's packed linear texture adds real mineral variation in a single sample.
        // Vertex colours, road markings, meshes and original shadow plate remain intact.
        if (realistic) {
          if (finish === 'plaster') fac = `
            vec2 uvWall = vec2(vStreet.x + vStreet.z * .72, vStreet.y) / vec2(2.0,3.8);
            float surfaceGrain = texture2D(streetGrain, uvWall).g;
            float skirt = (1.-smoothstep(.15,1.65,vStreet.y)) * (.55+.45*surfaceGrain);
            diffuseColor.rgb *= (.10 + 1.85*surfaceGrain) * mix(vec3(1.),vec3(.62,.54,.43),skirt);
          `;
          else if (finish === 'glazing') fac = `
            float skyBand = smoothstep(.5,8.,vStreet.y);
            float reflection = smoothstep(.25,.62,fract((vStreet.x+vStreet.z*.66)*.43+vStreet.y*.12));
            diffuseColor.rgb *= vec3(.70,.84,.91);
            diffuseColor.rgb += mix(vec3(.015,.021,.022),vec3(.052,.098,.125),skyBand) * (.55+.45*reflection);
          `;
          else if (finish !== 'mark') fac = `
            float surfaceGrain = texture2D(streetGrain, vStreet.xz / ${finish === 'pavement' ? '2.4' : '2.15'}).${finish === 'pavement' ? 'b' : 'r'};
            diffuseColor.rgb *= ${finish === 'mineral' ? 'vec3(.78,.84,.88) * max(.28,-.35+2.65*surfaceGrain)' : finish === 'soil' ? 'vec3(1.04,.91,.75) * max(.35,.04+1.92*surfaceGrain)' : 'vec3(.98,.95,.89) * max(.31,-.24+2.08*surfaceGrain)'};
          ` + baked;
        }
        shader.fragmentShader = 'varying vec3 vStreet; uniform vec3 streetFoot; uniform sampler2D streetLight; uniform sampler2D streetGrain;\n' +
          shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + fac);
        if (realistic && finish !== 'mark' && finish !== 'glazing') {
          shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (.78 + .38 * surfaceGrain), .25, 1.);');
          // Screen-space surface gradient reuses the already sampled height.
          // Fade at distance and grazing angles to suppress aliasing on weak GPUs.
          shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            vec3 dsx = dFdx(-vViewPosition), dsy = dFdy(-vViewPosition);
            vec3 sx = cross(dsy,normal), sy = cross(normal,dsx);
            float det = dot(dsx,sx);
            vec3 grad = sign(det) * (dFdx(surfaceGrain)*sx + dFdy(surfaceGrain)*sy);
            float relief = ${finish === 'mineral' ? '.012' : finish === 'plaster' ? '.017' : '.022'} * (1.-smoothstep(8.,30.,length(vViewPosition)));
            normal = normalize(max(abs(det),1e-8)*normal - relief*grad);
          `);
        }
      };
      mat.needsUpdate = true;
    }
  });
  return (position: THREE.Vector3) => { foot.value = position; };
}
