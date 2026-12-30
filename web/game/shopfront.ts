// UVs for the existing rectangular merchandise, not new prop meshes.
// Blender's hard normals split adjacent faces: connected triangles are one
// printed panel. This gives each package its own upright label on rotated shops.
import * as THREE from 'three';

export function cartonUV(geo: THREE.BufferGeometry) {
  const pos = geo.getAttribute('position'), norm = geo.getAttribute('normal'), col = geo.getAttribute('color');
  if (!pos || !norm || !col || !geo.index) return false;
  const n = pos.count, roots = Int32Array.from({length:n}, (_,i) => i);
  const find = (v:number) => { while (roots[v] !== v) { roots[v] = roots[roots[v]]; v = roots[v]; } return v; };
  const ix = geo.index;
  for (let i=0; i<ix.count; i+=3) {
    const a = find(ix.getX(i)); roots[find(ix.getX(i+1))] = a; roots[find(ix.getX(i+2))] = a;
  }
  const spans = new Map<number, {u:number; U:number; v:number; V:number; label:number}>();
  const uv = new Float32Array(n*2);
  for (let i=0; i<n; i++) {
    const id = find(i), nx=norm.getX(i), nz=norm.getZ(i);
    const top = Math.abs(norm.getY(i))>.85;
    const u = top ? pos.getX(i) : nz*pos.getX(i)-nx*pos.getZ(i);
    const v = top ? pos.getZ(i) : pos.getY(i);
    uv[i*2]=u; uv[i*2+1]=v;
    let s = spans.get(id);
    if (!s) {
      // Old vertex colours deterministically choose related inks; products never flicker.
      const hash = Math.round(col.getX(i)*25+col.getY(i)*81+col.getZ(i)*173);
      s={u,U:u,v,V:v,label:top?7:hash%7}; spans.set(id,s);
    }
    s.u=Math.min(s.u,u); s.U=Math.max(s.U,u); s.v=Math.min(s.v,v); s.V=Math.max(s.V,v);
  }
  for (let i=0; i<n; i++) {
    const s=spans.get(find(i))!;
    const u=(uv[i*2]-s.u)/Math.max(.0001,s.U-s.u), v=(uv[i*2+1]-s.v)/Math.max(.0001,s.V-s.v);
    // Gutters prevent label bleeding in the mips.
    uv[i*2]=(s.label%4+.025+.95*u)/4;
    uv[i*2+1]=(1-Math.floor(s.label/4)+.025+.95*v)/2;
  }
  geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  return true;
}

export function dressShops(root: THREE.Object3D, signal: AbortSignal, heroBuildings: ReadonlySet<string> = new Set()) {
  const canvas = document.createElement('canvas');
  canvas.width=512; canvas.height=256;
  const ctx=canvas.getContext('2d');
  if (!ctx) return;
  const inks=[
    ['#e7d6a5','#73452d','CAFÉ'],['#ede1be','#406c54','THÉ'],
    ['#f2d594','#a55337','CACAO'],['#cedacf','#315d6e','SAVON'],
    ['#e1bd7b','#8b4935','ÉPICES'],['#daceac','#4b5e3a','RIZ'],
    ['#efdaaa','#814d3a','BISCUITS'],['#c9ae80','#a18b64',''],
  ];
  inks.forEach(([paper,ink,word],i)=>{
    ctx.save(); ctx.translate((i%4)*128,Math.floor(i/4)*128);
    ctx.fillStyle=paper; ctx.fillRect(0,0,128,128);
    ctx.fillStyle=ink; ctx.fillRect(0,6,128,4); ctx.fillRect(0,95,128,25);
    ctx.fillRect(7,15,2,72); ctx.fillRect(119,15,2,72);
    if (word) {
      // An original leaf seal, custom ink bands and short product names. No brands.
      ctx.beginPath(); ctx.ellipse(62,41,20,10,-.62,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle=paper; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(46,52); ctx.lineTo(79,30); ctx.stroke();
      ctx.fillStyle=ink; ctx.font='bold 17px sans-serif'; ctx.textAlign='center'; ctx.fillText(word,64,78,100);
      ctx.fillStyle=paper;
      for(let j=0;j<3;j++) ctx.fillRect(26+j*29,105,19,2);
    } else { ctx.fillStyle=ink; ctx.fillRect(58,0,12,128); }
    ctx.restore();
  });
  const atlas=new THREE.CanvasTexture(canvas); atlas.colorSpace=THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({name:'Akwa printed shop packages', map:atlas,roughness:.83});
  // A second original, higher-resolution atlas is used on the test street
  // only: diverse shelf products, no copied commercial trademarks.
  const retail = document.createElement('canvas');
  retail.width=1024; retail.height=512;
  const rctx=retail.getContext('2d');
  const products=[
    ['#ad5034','#f2d4a0','#4f2c23','CAFÉ','TORRÉFIÉ','bean'],
    ['#315c50','#eadbc0','#234737','THÉ','DU MATIN','leaf'],
    ['#6b392c','#e5bc7b','#f4e4cb','CACAO','EN POUDRE','bean'],
    ['#2d617d','#e3edf0','#194761','SAVON','DOUCEUR','soap'],
    ['#c39b39','#f7e4b7','#6a3728','ÉPICES','MÉLANGE','leaf'],
    ['#a44030','#f1e7cc','#63432b','RIZ','GRAINS LONGS','grain'],
    ['#415d83','#f2ddad','#263c62','BISCUITS','CROQUANTS','grain'],
    ['#b09570','#cdb18a','#856749','','','plain'],
  ];
  if(rctx) products.forEach(([base,paper,ink,word,sub,kind],i)=>{
    const x=(i%4)*256,y=Math.floor(i/4)*256;
    rctx.save();rctx.translate(x,y);
    rctx.fillStyle=base;rctx.fillRect(0,0,256,256);
    rctx.fillStyle=paper;rctx.fillRect(12,12,232,232);
    rctx.fillStyle=base;rctx.fillRect(18,18,220,25);rctx.fillRect(18,209,220,30);
    rctx.strokeStyle=ink;rctx.lineWidth=2;rctx.strokeRect(22,47,212,159);
    if (kind!=='plain'){
      rctx.fillStyle=ink;rctx.textAlign='center';rctx.font='bold 34px sans-serif';rctx.fillText(word,128,88,196);
      rctx.font='bold 13px sans-serif';rctx.fillText(sub,128,110,190);
      rctx.fillStyle=base;rctx.beginPath();rctx.arc(128,156,32,0,Math.PI*2);rctx.fill();
      rctx.fillStyle=paper;
      for(let j=0;j<5;j++){
        const a=kind==='soap'?0:j*1.14; const x=128+Math.cos(j*2.39)*16,y=156+Math.sin(j*2.39)*16;
        rctx.beginPath();rctx.ellipse(x,y,kind==='grain'?3.5:kind==='soap'?10:5.7,kind==='grain'?8:kind==='soap'?6:12,a,0,Math.PI*2);rctx.fill();
      }
      rctx.fillStyle=paper;rctx.font='bold 12px sans-serif';rctx.fillText('PRODUIT DU QUOTIDIEN',128,228,190);
      // Printed batch-code bars, not a functional barcode.
      rctx.fillStyle=ink;for(let j=0;j<14;j++)rctx.fillRect(35+j*3,191,1+(j%3===0?1:0),8);
      rctx.font='10px sans-serif';rctx.fillText('POIDS NET',175,199);
    }else{rctx.fillStyle=ink;rctx.fillRect(121,0,14,256);}
    rctx.restore();
  });
  const retailAtlas = new THREE.CanvasTexture(retail); retailAtlas.colorSpace=THREE.SRGBColorSpace;
  const retailMaterial = new THREE.MeshStandardMaterial({name:'Akwa detailed retail packages',map:retailAtlas,roughness:.82,side:THREE.DoubleSide,emissive:'#19150d',emissiveIntensity:.32});
  // Some original Blender panels face inward. Preserve both sides, but
  // mirror UV within the same tile on a reversed face so the label reads correctly.
  retailMaterial.onBeforeCompile = shader => {
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec2 retailUV = vMapUv;
        if (!gl_FrontFacing) {
          float tile = floor(retailUV.x * 4.);
          retailUV.x = (tile + 1. - fract(retailUV.x * 4.)) / 4.;
        }
        diffuseColor *= texture2D(map, retailUV);
      #endif
    `);
  };
  retailMaterial.customProgramCacheKey = () => 'akwa-retail-doublesided-u';
  const seen = new Map<THREE.BufferGeometry,boolean>();
  root.traverse(o=>{
    const mesh=o as THREE.Mesh<THREE.BufferGeometry,THREE.Material>;
    if (!mesh.isMesh || mesh.material.name!=='MAT_plastic' || !/^BLD_/.test(mesh.parent?.name ?? '')) return;
    if (!seen.has(mesh.geometry)) seen.set(mesh.geometry,cartonUV(mesh.geometry));
    if (seen.get(mesh.geometry)) mesh.material=heroBuildings.has(mesh.parent?.name ?? '') && rctx ? retailMaterial : material;
  });
  signal.addEventListener('abort',()=>{atlas.dispose();material.dispose();retailAtlas.dispose();retailMaterial.dispose();},{once:true});
}
