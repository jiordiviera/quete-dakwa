import * as T from 'three';
import {makeLosslessLoader} from "./lossless-transport.mjs";
import {resolveRoadMaterial} from "./material-fallback.mjs";
import {StreetAudio} from './street-audio.js';
import {cameraPlacement,cameraFraction} from './camera-collision.mjs';
import {clone as cloneSkeleton} from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from './vendor/meshopt_decoder.mjs';
const moduleStart=performance.now();const $=s=>document.querySelector(s),errors=[],metrics={firstFrames:[],renderedFrames:0,idleSkipped:0,hudWrites:0};let renderToken=0,lastRenderToken=-1;window.akwa={ready:false,errors,metrics};
try {
const params=new URLSearchParams(),profiling=false,optimized=true;
metrics.optimized=optimized;const perfProfiling=params.has('perf-profile');let perfMode=params.has('perf-original')?'base':'candidate';metrics.perfMode=perfMode;let perfPath=null,perfAnimate=false;let actorFrame={active:0,skipped:0,ms:0};const perfFrustum=new T.Frustum(),perfMatrix=new T.Matrix4(),perfSphere=new T.Sphere(new T.Vector3(),1.72);let perfFrustumValid=false;
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',precision:'highp'});const fastRefraction=optimized&&!params.has('full-refraction');renderer.transmissionResolutionScale=fastRefraction?.65:1;metrics.refractionScale=renderer.transmissionResolutionScale;
renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(1);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.09;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;document.body.prepend(renderer.domElement);
const gl=renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info'),timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');metrics.gpu={renderer:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),version:gl.getParameter(gl.VERSION),size:[gl.drawingBufferWidth,gl.drawingBufferHeight],timer:!!timer};
const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,innerWidth/innerHeight,.055,120);scene.fog=new T.Fog(0xc8d3d5,53,113);
// Téléphones et économie de données : textures réduites (assets-light/, produit au build par make-light-assets.py).
// localStorage « akwa-leger » = 1 ou 0 force le choix. Sans le dossier, ou en cas d’erreur, on charge les originaux.
const choixLeger=(()=>{try{return localStorage.getItem('akwa-leger');}catch{return null;}})();
const fichiersLegers=new Set((choixLeger==='1'||(choixLeger!=='0'&&(matchMedia('(pointer: coarse)').matches||navigator.connection?.saveData)))&&typeof DecompressionStream==='function'?await fetch('./assets-light/index.json').then(r=>r.ok?r.json():[]).catch(()=>[]):[]);
const versLeger=url=>{const nom=url.split('/assets/').pop();return url.includes('/assets/')&&fichiersLegers.has(nom)?url.replace('/assets/','/assets-light/'):url;};
T.DefaultLoadingManager.setURLModifier(versLeger);metrics.light=fichiersLegers.size;
const chargerExact=await makeLosslessLoader(location.href,metrics);
// Les copies gzip ne concernent que les originaux : un fichier allégé passe par le chargeur ordinaire.
async function chargerLeger(chargeur,rel){
 const nom=rel.split('/assets/').pop();
 if(!/\.(glb|hdr)$/.test(nom))return chargeur.loadAsync(rel);
 try{
  const r=await fetch('./assets-light/'+nom+'.gz');if(!r.ok)throw Error(nom);
  let data=await r.arrayBuffer();const t=new Uint8Array(data,0,2);
  // Certains serveurs décompressent déjà le .gz : on ne le fait que si l’en-tête gzip est là.
  if(t[0]===0x1f&&t[1]===0x8b)data=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(nom.endsWith('.glb'))return await chargeur.parseAsync(data,new URL('./assets/',location.href).href);
  const url=URL.createObjectURL(new Blob([data]));try{return await chargeur.loadAsync(url);}finally{URL.revokeObjectURL(url);}
 }catch(e){fichiersLegers.delete(nom);return chargerExact(chargeur,rel);}
}
const loadLossless=(chargeur,rel)=>fichiersLegers.has(rel.split('/assets/').pop())?chargerLeger(chargeur,rel):chargerExact(chargeur,rel);
const h=await loadLossless(new RGBELoader(),'./assets/sky.hdr');h.mapping=T.EquirectangularReflectionMapping;scene.background=h;scene.backgroundIntensity=.9;scene.backgroundRotation.y=.5;
const pm=new T.PMREMGenerator(renderer);scene.environment=pm.fromEquirectangular(h).texture;scene.environmentIntensity=.72;pm.dispose();
const hemi=new T.HemisphereLight(0xebf3ff,0xc0ad8e,.58);scene.add(hemi);const sun=new T.DirectionalLight(0xffe6c6,3.55);sun.position.set(1,30,18);sun.target.position.set(10,0,5);scene.add(sun,sun.target);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-23,right:23,top:25,bottom:-19,near:.5,far:78});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.003;sun.shadow.bias=-.00012;sun.shadow.radius=2;const bounce=new T.DirectionalLight(0xfaf0dc,.72);bounce.position.set(13,11,-8);bounce.target.position.set(12,2,14);scene.add(bounce,bounce.target);
await MeshoptDecoder.ready;const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);const gpuTextures=optimized&&params.has('gpu-textures');if(gpuTextures){const {KTX2Loader}=await import('three/addons/loaders/KTX2Loader.js');const ktx=new KTX2Loader().setTranscoderPath('./vendor/three/examples/jsm/libs/basis/').setWorkerLimit(2).detectSupport(renderer);loader.setKTX2Loader(ktx);metrics.gpuTextureSupport=ktx.workerConfig;}
// The public beta serves exact pieces under Cloudflare's per-file limit. No texture degradation.
async function loadBlockMaterials(){
 if(fichiersLegers.has('block-materials.glb'))return loadLossless(loader,'./assets/block-materials.glb');
 const response=await fetch('./assets/block-materials.parts.json');
 if(!response.ok)throw Error('Manifest des matériaux introuvable');
 const manifest=await response.json(),data=new Uint8Array(manifest.bytes);
 let offset=0;
 for(const part of manifest.parts){
   const r=await fetch('./assets/'+part.file);if(!r.ok||!r.body)throw Error('Matériau indisponible : '+part.file);
   const reader=r.body.getReader(),end=offset+part.bytes;
   while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.length>end)throw Error('Taille de matériau incorrecte');data.set(value,offset);offset+=value.length;}
   if(offset!==end)throw Error('Matériau incomplet');
 }
 if(offset!==manifest.bytes)throw Error('Bloc incomplet');
 return loader.parseAsync(data.buffer,new URL('./assets/',location.href).href);
}
const begin=performance.now();const [baseDoc,nearDoc,farDoc]=await Promise.all([loadBlockMaterials(),loadLossless(loader,'./assets/block-near.glb'),loadLossless(loader,'./assets/block-far.glb')]);const base=baseDoc.scene,near=nearDoc.scene,far=farDoc.scene;metrics.assetLoadMs=Math.round(performance.now()-begin);
const mats=new Map(),sig=o=>['color','normal','tangent','uv','uv1'].filter(k=>!!o.geometry?.attributes[k]).join(',');base.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){if(!mats.has(m.name))mats.set(m.name,[]);if(!mats.get(m.name).some(a=>a.m===m))mats.get(m.name).push({m,sig:sig(o)});}});
const textureLevel=Math.min(8,renderer.capabilities.getMaxAnisotropy());for(const entries of mats.values())for(const {m} of entries)for(const tex of Object.values(m))if(tex?.isTexture){tex.anisotropy=textureLevel;tex.needsUpdate=true;}metrics.textureAnisotropy=textureLevel;
const missing=[];const patchMat=mats.get("Reprise bitume")?.[0]?.m;if(patchMat){patchMat.color.multiplyScalar(.72);patchMat.roughness=.94;}const roadMat=mats.get("Bitume granulaire")?.[0]?.m;if(roadMat){roadMat.color.multiplyScalar(.52);roadMat.normalScale.set(.7,.7);}for(const root of [near,far]){root.traverse(o=>{if(!o.isMesh)return;const swap=m=>{const a=mats.get(m.name);if(!a){missing.push(m.name);return m;}return (a.find(v=>v.sig===sig(o))||a[0]).m;};o.material=Array.isArray(o.material)?o.material.map(swap):swap(o.material);o.castShadow=true;o.receiveShadow=true;});scene.add(root);root.updateMatrixWorld(true);}far.visible=false;metrics.missingMaterials=missing;
// Materials and real metre-scale UVs: reused local CC0 scans, no flat façades.
const tl=new T.TextureLoader();async function scan(dir,color,normal=.45){const [map,n,rough]=await Promise.all(['base','normal','rough'].map(s=>tl.loadAsync(`./assets/${dir}/${s}.jpg`)));for(const t of [map,n,rough]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());}map.colorSpace=T.SRGBColorSpace;return new T.MeshStandardMaterial({map,normalMap:n,normalScale:new T.Vector2(normal,normal),roughnessMap:rough,color,roughness:.93});}
metrics.roadScan={fallback:!roadMat};
const [plaster,concrete,paving,asphalt]=await Promise.all([scan('worn_plaster_wall',0xb7aa96,.55),scan('concrete_wall_005',0xcfc7b8,.6),scan('concrete_pavement_02',0xa89b80,.72),resolveRoadMaterial(roadMat,()=>scan('asphalt_02',0xb2b0a7,.5))]);
const cPl=document.createElement("canvas");cPl.width=cPl.height=2048;const cp=cPl.getContext("2d");cp.drawImage(plaster.map.image,0,0,2048,2048);const ip=cp.getImageData(0,0,2048,2048);for(let i=0;i<ip.data.length;i+=4){ip.data[i]=Math.round(222*.28+ip.data[i]*.72);ip.data[i+1]=Math.round(212*.28+ip.data[i+1]*.72);ip.data[i+2]=Math.round(191*.28+ip.data[i+2]*.72);}cp.putImageData(ip,0,0);const plTex=new T.CanvasTexture(cPl);plTex.colorSpace=T.SRGBColorSpace;plTex.wrapS=plTex.wrapT=T.RepeatWrapping;plTex.anisotropy=8;plaster.map=plTex;plaster.color.set(0xf4eee3);plaster.normalScale.set(.27,.27);const salmon=plaster.clone();salmon.color.set(0xd7a38c);const shade=plaster.clone();shade.color.set(0xe4ddca);const glass=new T.MeshStandardMaterial({color:0x537d89,metalness:.48,roughness:.18,envMapIntensity:1.55});const duskyGlass=glass.clone();duskyGlass.color.set(0x7d9690);duskyGlass.roughness=.32;const shopWarm=new T.MeshStandardMaterial({color:0xbba281,roughness:.82,emissive:0x9c7951,emissiveIntensity:.13});const shopGlass=new T.MeshStandardMaterial({color:0x749eae,metalness:.15,roughness:.25,transparent:true,opacity:.27,depthWrite:false,envMapIntensity:1.10});const retailInterior=new T.MeshStandardMaterial({color:0xa99c86,roughness:.88,emissive:0xbda77f,emissiveIntensity:.13});
const paint=c=>new T.MeshStandardMaterial({color:c,roughness:.72}),metal=c=>new T.MeshStandardMaterial({color:c,metalness:.62,roughness:.48}),dark=paint(0x282e2c),white=paint(0xd0c8b7),rail=metal(0x4b514c),wood=paint(0x6d4931),blue=paint(0x34586e),red=paint(0x995549),yellow=paint(0xb58a34),green=paint(0x52634c),cloth=paint(0xd5c5a6),rubber=paint(0x171b1b),chrome=metal(0x9ea5a1),lamp=metal(0xe4ddca);
const woodMap=await tl.loadAsync('./assets/wood-fine.jpg');woodMap.wrapS=woodMap.wrapT=T.RepeatWrapping;woodMap.colorSpace=T.SRGBColorSpace;woodMap.anisotropy=8;wood.map=woodMap;wood.color.set(0xbea58d); const cardboard=paint(0xb2915d),tape=paint(0xc8ad7b),parcelWhite=paint(0xe4ddca);const counterBlue=paint(0x304c62);let bins=new Map(),colliders=[];function addGeo(g,m,tx=0,ty=0,tz=0){g.translate(tx,ty,tz);if(g.index)g=g.toNonIndexed();if(!bins.has(m))bins.set(m,[]);bins.get(m).push(g);}
function box(x,y,z,w,h,d,m,rot=0,tile=1.6){const g=new T.BoxGeometry(w,h,d);if(m.map&&!m.userData.sign){const a=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv;for(let i=0;i<a.count;i++){const X=a.getX(i),Y=a.getY(i),Z=a.getZ(i),nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i));u.setXY(i,((nx>.5?Z:X)+x)/tile,((ny>.5?Z:Y)+y)/tile);}}if(rot)g.rotateY(rot);addGeo(g,m,x,y,z);}
function rod(a,b,r,m,segments=8,r2=r){const va=new T.Vector3(...a),vb=new T.Vector3(...b),d=vb.clone().sub(va);const g=new T.CylinderGeometry(r2,r,d.length(),segments);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));const p=va.add(vb).multiplyScalar(.5);addGeo(g,m,p.x,p.y,p.z);}
function quad(a,b,c,d,m){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3));g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,0,1,1,0,1],2));g.computeVertexNormals();addGeo(g,m);}
function obstacle(id,x,z,w,d){const c={id,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2};colliders.push(c);return c;}function updateBox(c,x,z,w,d){c.minX=x-w/2;c.maxX=x+w/2;c.minZ=z-d/2;c.maxZ=z+d/2;}
const useSignAtlas=params.has('sign-atlas');const pendingSigns=[];metrics.signAtlas={enabled:useSignAtlas,count:0,atlases:0,sourcePixels:0,atlasPixels:0,pixelMismatch:0};
function extrude(ctx,can,x,y,p){const w=can.width,h=can.height;ctx.drawImage(can,x,y);ctx.drawImage(can,0,0,1,h,x-p,y,p,h);ctx.drawImage(can,w-1,0,1,h,x+w,y,p,h);ctx.drawImage(can,0,0,w,1,x,y-p,w,p);ctx.drawImage(can,0,h-1,w,1,x,y+h,w,p);for(const [sx,sy,dx,dy] of [[0,0,x-p,y-p],[w-1,0,x+w,y-p],[0,h-1,x-p,y+h],[w-1,h-1,x+w,y+h]])ctx.drawImage(can,sx,sy,1,1,dx,dy,p,p);}
function flushSigns(){if(!pendingSigns.length)return;const pad=16,tileW=1024+pad*2,cols=3,maxH=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE)),sorted=pendingSigns.splice(0).sort((a,b)=>b.can.height-a.can.height);let rows=[],y=0,row=[];function addRow(){if(!row.length)return;const h=Math.max(...row.map(a=>a.can.height))+2*pad;if(y+h>maxH&&rows.length){renderAtlas(rows,y);rows=[];y=0;}rows.push({y,h,items:row});y+=h;row=[];}for(const item of sorted){row.push(item);if(row.length===cols)addRow();}addRow();if(rows.length)renderAtlas(rows,y);
 function renderAtlas(rows,height){const can=document.createElement('canvas'),width=Math.max(...rows.map(r=>r.items.length))*tileW;can.width=width;can.height=height;const c=can.getContext('2d',{alpha:false,willReadFrequently:perfProfiling});c.imageSmoothingEnabled=false;for(const row of rows)for(let k=0;k<row.items.length;k++){const it=row.items[k],x=k*tileW+pad,y=row.y+pad;extrude(c,it.can,x,y,pad);const uv=it.q.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,(x+uv.getX(i)*it.can.width)/width,1-(y+(1-uv.getY(i))*it.can.height)/height);if(perfProfiling){const a=it.can.getContext('2d').getImageData(0,0,it.can.width,it.can.height).data,b=c.getImageData(x,y,it.can.width,it.can.height).data;let bad=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])bad++;metrics.signAtlas.pixelMismatch+=bad;}metrics.signAtlas.sourcePixels+=it.can.width*it.can.height;metrics.signAtlas.count++;}const tex=new T.CanvasTexture(can);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;tex.name='contextual signs atlas '+metrics.signAtlas.atlases;const mat=new T.MeshStandardMaterial({map:tex,roughness:.82});mat.userData.sign=true;mat.name='contextual sign atlas';for(const row of rows)for(const it of row.items)addGeo(it.q,mat,it.x,it.y,it.z);metrics.signAtlas.atlases++;metrics.signAtlas.atlasPixels+=width*height;}
}
function flush(name){flushSigns();const root=new T.Group();root.name=name;for(const [mat,gs] of bins){const geo=mergeGeometries(gs,false);const mesh=new T.Mesh(geo,mat);mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);gs.forEach(g=>g.dispose());}bins.clear();scene.add(root);return root;}
let labelCount=0;function sign(text,x,y,z,w,h,color,bg,dir=1){const can=document.createElement('canvas');can.width=1024;can.height=Math.round(1024*h/w);const c=can.getContext('2d');c.fillStyle=bg;c.fillRect(0,0,can.width,can.height);c.strokeStyle='#ffffff38';c.lineWidth=5;c.strokeRect(5,5,can.width-10,can.height-10);c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';let font=Math.floor(can.height*.52);c.font=`800 ${font}px system-ui`;while(c.measureText(text).width>can.width*.9&&font>10)c.font=`800 ${--font}px system-ui`;c.fillText(text,can.width/2,can.height/2);box(x,y,z,w,h,.035,white);const q=new T.PlaneGeometry(w,h);if(dir===-1)q.rotateY(Math.PI);if(useSignAtlas){pendingSigns.push({can,q,x,y,z:z+dir*.0185});}else{const tex=new T.CanvasTexture(can);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;const ma=new T.MeshStandardMaterial({map:tex,roughness:.82});ma.userData.sign=true;addGeo(q,ma,x,y,z+dir*.0185);}labelCount++;}
// Distinct contextual buildings, actual recessed bays and balconies, not copies of the gallery.
function building({x,w,z,dir,levels,wall,trim,groundNames,balconies=true,tall=false}){
 const fl=3.0,gh=3.6,height=gh+levels*fl,back=z-dir*5.2,bays=Math.max(2,Math.round(w/3.2)),bw=w/bays;
 const f=z,front=(v)=>f+dir*v;
 box(x,height/2,back,w,height,.18,wall);box(x-w/2+.11,height/2,z-dir*2.6,.22,height,5.25,wall);box(x+w/2-.11,height/2,z-dir*2.6,.22,height,5.25,wall);box(x,height+.13,z-dir*2.6,w+.24,.26,5.6,trim);
 for(let k=0;k<=levels;k++){let yy=k===0?gh:gh+k*fl;box(x,yy,front(.02),w+.18,.25,.49,trim);if(k>0)box(x,yy+.04,z-dir*2.6,w,.16,5.2,concrete);}
 // Lower storefront wall separated by columns, with genuinely recessed commercial glazing.
 for(let b=0;b<bays;b++){const bx=x-w/2+(b+.5)*bw;
  const storeName=groundNames?.[b]||""; const relay=storeName==="POINT RELAIS";if(relay){box(bx,1.65,front(-1.65),bw-.3,3.15,.12,plaster);box(bx,.91,front(-.7),bw-.6,1.15,.56,wood);box(bx,1.54,front(-.7),bw-.48,.075,.68,wood);box(bx,1.03,front(-.40),bw-.75,.68,.045,counterBlue);sign('RETRAIT DE COLIS',bx,1.14,front(-.36),bw-.92,.21,'#eae3ce','#304c62',dir);sign('DÉPÔT • LIVRAISON',bx,.83,front(-.36),bw-.94,.18,'#eae3ce','#304c62',dir);for(let i=0;i<6;i++)box(bx-bw*.355+i*bw*.14,.38,front(-.40),.032,.22,.045,wood);for(let shelf=0;shelf<3;shelf++){box(bx-.48,1.05+shelf*.46,front(-1.43),1.17,.055,.36,wood);for(let k=0;k<3;k++){const ww=.22+.055*((k+shelf)%3),hh=.18+.035*((2*k+shelf)%4),xp=bx-.93+k*.35,yy=1.09+shelf*.46+hh/2;box(xp,yy,front(-1.36),ww,hh,.27,cardboard);box(xp,yy+hh/2+.003,front(-1.36),.065,.006,.27,tape);box(xp,yy,front(-1.219),ww*.68,hh*.55,.008,parcelWhite);for(let j=0;j<5;j++)box(xp-.045+j*.018,yy,front(-1.211),.007,hh*.28,.004,dark);}}box(bx+.62,1.91,front(-1.47),.64,.77,.07,wood);sign('HORAIRES',bx+.62,2.13,front(-1.416),.57,.14,'#1b3853','#e6dec6',dir);sign('08H – 18H',bx+.62,1.95,front(-1.416),.57,.14,'#1b3853','#e6dec6',dir);sign('LUN – SAM',bx+.62,1.77,front(-1.416),.57,.12,'#1b3853','#e6dec6',dir);box(bx-.52,1.61,front(-.65),.23,.09,.19,dark);box(bx-.52,1.66,front(-.65),.19,.015,.15,duskyGlass);box(bx+.47,1.59,front(-.55),.26,.025,.18,parcelWhite);box(bx+.49,1.61,front(-.55),.012,.012,.16,blue);box(bx,2.74,front(-.89),1.5,.075,.12,white);}else if(['PHARMACIE','ÉPICERIE','LIBRAIRIE','CAFÉ','POINT SERVICES','BOUTIQUE','RESTAURANT'].includes(storeName)&&!tall){box(bx,1.66,front(-1.90),bw-.3,3.1,.12,retailInterior);box(bx,.27,front(-1.12),bw-.35,.10,1.25,concrete);const reta=storeName==='PHARMACIE'||storeName==='LIBRAIRIE'?white:wood;for(let i=0;i<2;i++){let sx=bx-bw*.23+i*bw*.46;box(sx,1.44,front(-1.61),.88,2.13,.14,reta);for(let sh=0;sh<5;sh++){box(sx,.58+sh*.38,front(-1.43),.83,.045,.36,reta);for(let n=0;n<4;n++){const m=[cardboard,parcelWhite,blue,green,yellow,red][(sh*3+n+b)%6],hh=.15+.035*((n+sh+b)%3);box(sx-.30+n*.20,.61+sh*.38+hh/2,front(-1.30),.14,hh,.22,m);box(sx-.30+n*.20,.61+sh*.38+hh/2,front(-1.185),.10,.075,.009,parcelWhite);}}}box(bx,2.79,front(-.93),1.75,.06,.12,white);const g=new T.PlaneGeometry(bw-.36,2.45);if(dir===-1)g.rotateY(Math.PI);addGeo(g,shopGlass,bx,1.62,front(-.51));}else{box(bx,1.66,front(-.63),bw-.3,3.10,.14,b%3===0?shopWarm:duskyGlass);for(let j=0;j<20;j++)box(bx,.33+j*.12,front(-.4),bw-.34,.06,.024,rail);}box(bx,.27,front(-.3),bw-.28,.54,.24,concrete);box(bx,2.80,front(-.47),bw-.27,.46,.28,wood);
  for(const off of relay?[-.36,.36]:[-.36,0,.36])box(bx+bw*off,1.62,front(-.48),.045,2.54,.07,rail);
  if(!relay)box(bx,1.45,front(-.46),bw-.35,.05,.07,rail);box(bx,2.57,front(-.46),bw-.35,.05,.07,rail);
  box(bx-bw/2+.13,1.72,front(-.06),.26,3.45,.35,trim);if(b===bays-1)box(bx+bw/2-.13,1.72,front(-.06),.26,3.45,.35,trim);
  box(bx,3.14,front(.07),bw-.32,.45,.16,white);const n=groundNames?.[b]||['BOUTIQUE','ATELIER','ÉPICERIE','SERVICES'][b%4];const palette={'PHARMACIE':['#f4f6e8','#247d53'],'ÉPICERIE':['#215680','#e7e1d1'],'POINT SERVICES':['#183b52','#e8bb39'],'CAFÉ':['#f2dfb0','#58352b'],'RESTAURANT':['#fbeaaf','#974f39'],'ATELIER':['#e6d5bd','#464c49'],'POINT RELAIS':['#e8e2d1','#304c62'],'LIBRAIRIE':['#f4edd7','#456757']};const pc=palette[n]||['#173750','#e5e0d1'];sign(n,bx,3.14,front(.18),bw-.37,.37,pc[0],pc[1],dir);
  if(b%2===0&&storeName!=='PHARMACIE'){const aw=.85+(b%3)*.10,awningColor=storeName==='CAFÉ'?red:storeName==='POINT SERVICES'?yellow:b%3===0?blue:green;for(let j=0;j<9;j++){const ax=bx-bw/2+.19+j*(bw-.38)/9,bx2=ax+(bw-.38)/9;quad([ax,2.94,front(.12)],[bx2,2.94,front(.12)],[bx2,2.58,front(aw)],[ax,2.58,front(aw)],j%2?cloth:awningColor);box((ax+bx2)/2,2.49,front(aw),bx2-ax,.18,.045,j%2?cloth:awningColor);}rod([bx-bw/2+.15,2.58,front(aw)],[bx+bw/2-.15,2.58,front(aw)],.035,rail);}
 }
 for(let k=0;k<levels;k++){let low=gh+k*fl,mid=low+1.54;
  for(let b=0;b<bays;b++){const bx=x-w/2+(b+.5)*bw,ww=bw*.58,hh=1.67;
   if(tall){box(bx,mid,front(-.05),bw-.1,fl-.18,.13,glass);box(bx,mid,front(.04),.055,fl-.12,.06,rail);box(bx,mid+.67,front(.04),bw-.12,.05,.06,rail);}
   else {
    box(bx,low+.29,front(-.09),bw,.58,.24,wall);box(bx,low+2.68,front(-.09),bw,.64,.24,wall);box(bx-bw/2+(bw-ww)/4,mid,front(-.09),(bw-ww)/2,1.84,.24,wall);box(bx+bw/2-(bw-ww)/4,mid,front(-.09),(bw-ww)/2,1.84,.24,wall);
    box(bx,mid,front(-.21),ww,hh,.08,duskyGlass);for(let n=0;n<3;n++)box(bx-ww/2+n*ww/2,mid,front(-.14),.045,hh+.04,.07,rail);box(bx,mid,front(-.14),ww,.05,.07,rail);box(bx,mid-hh/2,front(-.045),ww+.12,.105,.19,concrete);box(bx,mid+hh/2,front(-.045),ww+.12,.08,.19,trim);
    if(balconies&&(k+b)%3!==1){const span=bw-.22;box(bx,low+.12,front(.66),span,.25,1.46,concrete);box(bx,low+1.22,front(1.34),span,.052,.06,rail);box(bx,low+.35,front(1.34),span,.05,.05,rail);for(let i=0;i<=Math.floor(span/.16);i++)box(bx-span/2+.16*i,low+.78,front(1.34),.023,.88,.036,rail);for(const ofx of [-span/2,span/2]){box(bx+ofx,low+.79,front(.69),.035,.85,1.28,rail);box(bx+ofx,low+1.22,front(.69),.05,.05,1.28,rail);}if((b+k)%2===0){box(bx+span*.28,low+.30,front(.72),.42,.34,.34,wood);}}
    if((b+2*k)%3===0){let ax=bx+bw*.36;box(ax,low+1.95,front(.10),.58,.44,.27,white);for(let j=0;j<7;j++)box(ax,low+1.78+j*.051,front(.245),.47,.012,.02,dark);rod([ax+.25,low+1.79,front(.1)],[ax+.29,low+.65,front(.08)],.012,rail);}
   }
  }
 }
 if(!tall){for(const sx of [-1,1])rod([x+sx*(w/2-.12),.15,front(.14)],[x+sx*(w/2-.12),height,front(.14)],.045,rail);}
 if(optimized&&params.has('spatial-cull'))flush('Immeuble - '+x+' / '+z);
}
building({x:21.3,w:14.5,z:-.05,dir:1,levels:3,wall:salmon,trim:concrete,groundNames:['MERCERIE','COIFFURE','BOUTIQUE','ATELIER']});
building({x:-10,w:13,z:-.05,dir:1,levels:2,wall:shade,trim:concrete,groundNames:['PRESSING','ALIMENTATION','DÉPÔT']});
building({x:5.7,w:15.5,z:15.9,dir:-1,levels:2,wall:plaster,trim:concrete,groundNames:['PHARMACIE','ÉPICERIE','POINT SERVICES','LIBRAIRIE','CAFÉ'],balconies:true});
building({x:21.7,w:15.8,z:15.9,dir:-1,levels:2,wall:shade,trim:concrete,groundNames:['POINT RELAIS','ATELIER','BOUTIQUE','PRESSING','RESTAURANT']});
building({x:40,w:17.2,z:16.5,dir:-1,levels:5,wall:concrete,trim:rail,groundNames:['BUREAUX','ACCUEIL','CAFÉ','SERVICES','BOUTIQUE'],tall:true,balconies:false});
building({x:40,w:15,z:-.1,dir:1,levels:3,wall:salmon,trim:concrete,groundNames:['ATELIER','CAFÉ','RESTAURANT','BOUTIQUE','MARCHÉ']});
building({x:-15,w:12,z:15.9,dir:-1,levels:3,wall:salmon,trim:concrete,groundNames:['BOUTIQUE','HÔTEL','RESTAURANT','DÉPÔT']});
// At the ends, the street continues visually behind the limited test area.
box(62,5,22,12,10,12,plaster);for(let i=0;i<5;i++)for(let k=0;k<3;k++)box(55.93,2.3+k*2.7,16.5+i*2.45,.06,1.5,1.4,duskyGlass);
flush('Immeubles contextuels et devantures');
// Distant city continuation, low-complexity solids with real window and roof geometry.
const farGlass=glass.clone();farGlass.color.set(0x527f89);farGlass.roughness=.29;
const distantSpecs=[
 [-29,13,-.1,1,3,salmon,false],[-43,14,-.2,1,5,shade,false],[-58,15,-.3,1,6,concrete,true],[-74,15,-.1,1,4,plaster,false],[-90,16,-.1,1,3,salmon,false],
 [-28,13,16,-1,3,plaster,false],[-42,14,16,-1,4,shade,false],[-57,14,16,-1,7,concrete,true],[-72,14,16,-1,4,salmon,false],[-88,16,16,-1,3,shade,false],
 [54,12,-.15,1,3,shade,false],[68,14,-.1,1,5,concrete,true],[83,15,-.15,1,4,salmon,false],[98,14,-.15,1,3,plaster,false],
 [55,12,16,-1,4,plaster,false],[69,14,16,-1,5,salmon,false],[84,15,16,-1,6,concrete,true],[99,14,16,-1,3,shade,false]
];
for(const [x,w,z,dir,levels,wall,office] of distantSpecs){
 const h=3.4+3.0*levels,bays=Math.max(2,Math.floor(w/3.2)),bw=w/bays,front=z+.025*dir;
 box(x,h/2,z-dir*3.1,w,h,6.2,wall);box(x,h+.12,z-dir*3.1,w+.3,.24,6.5,concrete);
 for(let k=0;k<=levels;k++){const y=1.65+k*3.0;
   for(let j=0;j<bays;j++){const bx=x-w/2+bw*(j+.5);box(bx,y,front,office?bw-.22:bw*.60,office?2.45:1.55,.09,office?farGlass:duskyGlass);if(!office)box(bx,y-.86,front+dir*.10,bw*.66,.10,.27,concrete);}
   if(k>0)box(x,y-1.42,front+dir*.04,w+.16,.15,.25,concrete);
 }
}
for(const [x,w] of [[-69,68],[77,58]]){box(x,-.077,8,w,.14,9.74,roadMat||asphalt,0,1.6);box(x,.07,1.52,w,.14,3.04,paving,0,.54);box(x,.075,14.4,w,.15,3.04,paving,0,.54);}
for(let x=-100;x<-20;x+=5)box(x,.008,8.24,2.65,.016,.105,white);for(let x=48;x<104;x+=5)box(x,.008,8.24,2.65,.016,.105,white);
flush('Continuité urbaine éloignée');metrics.distantBuildings=distantSpecs.length;

// Pavement joins original gallery: worn slab joints, curbs, drainage and street markings.
for(const [x,w] of [[-13,20],[31.5,30]])box(x,.067,1.5,w,.135,3.03,paving,0,.54);
box(13,.075,14.4,68,.15,3.05,paving,0,.54);box(13,.077,12.86,68,.18,.22,concrete,0,.69);
for(let x=-20;x<47;x+=.55){box(x,.17,12.86,.525,.025,.225,Math.floor((x+20)/.55)%5===0?red:white);if(x<-2.15||x>16.9)box(x,.17,3.05,.525,.025,.225,concrete,0,.65);}
for(let x=-18;x<44;x+=5){box(x,.011,8.24,2.80,.022,.11,white);}
// Painted crosswalk, deliberately faded, near the end of the short route.
for(let j=0;j<13;j++){const z=3.72+j*.69;box(16.0,.008,z,1.64,.013,.39,white);}
// Raised central planted median away from the test crosswalk.
for(const [x,w] of [[-11,13],[29,14]]){box(x,.105,8.25,w,.2,.9,concrete,0,.8);box(x,.23,8.25,w-.24,.08,.68,green);for(let i=0;i<Math.floor(w/.42);i++)box(x-w/2+.20+i*.42,.23,7.80,.40,.08,.11,i%2?red:white);}
// Low drainage grates on the opposite sidewalk.
for(let x=-10;x<40;x+=8){box(x,.012,12.55,.70,.026,.32,dark);for(let j=0;j<8;j++)box(x-.30+j*.085,.027,12.55,.032,.015,.32,rail);}
flush('Voirie contextuelle');
// Solar street lamps: poles, inclined panel with cells, lamp head on actual curved arm.
function streetlamp(x,z,dir){rod([x,.11,z],[x,5.95,z],.085,rail,10,.045);box(x,.24,z,.34,.32,.34,concrete);rod([x,5.25,z],[x,5.64,z+dir*.82],.036,rail);rod([x,5.64,z+dir*.82],[x,5.57,z+dir*1.36],.035,rail);box(x,5.49,z+dir*1.36,.25,.11,.52,lamp);const a=5.86;quad([x-.57,a,z-.30],[x+.57,a,z-.30],[x+.57,a+.38,z+.38],[x-.57,a+.38,z+.38],blue);for(let j=0;j<5;j++)rod([x-.55+j*.275,a+.006,z-.30],[x-.55+j*.275,a+.386,z+.38],.008,chrome,5);if(x>-7&&x<25)obstacle('lampadaire',x,z,.35,.35);}
for(const [x,z,d] of [[-10,3,-1],[6.4,12.98,-1],[14.5,3.1,1],[25,12.98,-1],[37,3.1,1]])streetlamp(x,z,d);
// Reuse only tree meshes, not the gallery: actual CC0 trunk, branches and leaves from the far LOD.
const treeParts=[];const treePartsFar=[];far.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.material?.name?.startsWith('Burkea'))treePartsFar.push(o);});near.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.material?.name?.startsWith('Burkea')){treeParts.push(o);}});metrics.treeParts=treeParts.length;
for(const [x,z,s] of [[18.1,2.20,.88],[5.8,3.54,.9],[-13.0,2.15,.84]]){
 const group=new T.Group();const spread=x===5.8?1.34:1,high=x===5.8?.83:1;group.position.set(x+s*2.85*spread,.13*(1-s*high),z-s*2.14*spread);group.scale.set(s*spread,s*high,s*spread);for(const o of (x===5.8?treeParts:treePartsFar)){const mesh=new T.Mesh(o.geometry,o.material);mesh.matrix.copy(o.matrixWorld);mesh.matrixAutoUpdate=false;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);}scene.add(group);if(x===5.8){box(x,.105,z,.82,.22,.82,concrete);box(x,.224,z,.68,.018,.68,wood);}if(x>-7&&x<25)obstacle('arbre',x,z,.82,.82);}
// Tropical palms: curved trunks and individually tapered frond leaflets.
function palm(x,z,height){const bark=paint(0x71664d),ring=paint(0x554b34),leafA=paint(0x4c6d2d),leafB=paint(0x628134);leafA.side=leafB.side=T.DoubleSide;const rad=.19;for(let i=0;i<24;i++){let f=i/24,f2=(i+1)/24;rod([x+.28*f*f,.14+height*f,z],[x+.28*f2*f2,.14+height*f2,z],rad*(1-.37*f),i%4===0?ring:bark,10,rad*(1-.37*f2));}const c=new T.Vector3(x+.28,height+.14,z);for(let n=0;n<12;n++){const a=n*Math.PI/6,dir=new T.Vector3(Math.cos(a),0,Math.sin(a)),perp=new T.Vector3(-Math.sin(a),0,Math.cos(a));const len=2.2+(n%3)*.28;function pt(t){return c.clone().addScaledVector(dir,len*t).add(new T.Vector3(0,1.24*Math.sin(t*Math.PI*.82)-.81*t*t,0));}for(let j=0;j<10;j++){let t=j/10;rod(pt(t).toArray(),pt(t+.1).toArray(),.018*(1-t)+.003,leafA,5);}for(let j=1;j<24;j++){const f=j/25,p=pt(f),w=.54*Math.sin(Math.PI*f)**.65;for(let sign of [-1,1]){const tip=p.clone().addScaledVector(perp,sign*w).addScaledVector(dir,.23+.08*f).add(new T.Vector3(0,-.20-.16*f,0));const a=p.clone().addScaledVector(dir,-.07),b=p.clone().addScaledVector(dir,.06),mid=p.clone().lerp(tip,.42).add(new T.Vector3(0,.045,0));quad(a.toArray(),mid.toArray(),tip.toArray(),b.toArray(),j%2?leafA:leafB);}}}obstacle("palmier",x,z,.56,.56);}
palm(8.0,14.28,5.75);palm(28.0,14.25,6.35);palm(34.5,14.26,5.35);
// Low median shrubs, irregular leaf volumes with original geometry.
const rng=(()=>{let s=817;return()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);})();
for(const [x0,w] of [[-11,13],[29,14]])for(let i=0;i<w*2.3;i++){const x=x0-w/2+.3+i*.42,z=8.25+(rng()-.5)*.4;const g=new T.IcosahedronGeometry(.27+rng()*.09,1);g.scale(1,.75+rng()*.5,1);addGeo(g,green,x,.42,z);}
// Street-side water stall: real cloth panels, cooler, stool and visible crates.
const stallX=12.8,stallZ=1.24;const umbrellaBlue=paint(0x244d80),umbrellaCream=paint(0xe3d3a8);umbrellaBlue.side=umbrellaCream.side=T.DoubleSide;rod([stallX,.16,stallZ],[stallX,2.63,stallZ],.028,rail,12);for(let k=0;k<12;k++){const a=k*Math.PI/6,b=(k+1)*Math.PI/6;let tip1=[stallX+1.05*Math.cos(a),2.08,stallZ+1.05*Math.sin(a)],tip2=[stallX+1.05*Math.cos(b),2.08,stallZ+1.05*Math.sin(b)],mid1=[stallX+.53*Math.cos(a),2.47,stallZ+.53*Math.sin(a)],mid2=[stallX+.53*Math.cos(b),2.47,stallZ+.53*Math.sin(b)];quad([stallX,2.64,stallZ],mid1,tip1,tip2,k%2?umbrellaCream:umbrellaBlue);quad([stallX,2.64,stallZ],tip2,mid2,mid1,k%2?umbrellaCream:umbrellaBlue);rod([stallX,2.60,stallZ],tip1,.013,rail,6);}rod([stallX,.25,stallZ+.07],[stallX,.77,stallZ+.07],.29,blue,24,.29);rod([stallX,.77,stallZ+.07],[stallX,.85,stallZ+.07],.31,white,24);rod([stallX,.18,stallZ+.07],[stallX,.25,stallZ+.07],.28,dark,24);for(const dx of [-.24,.24])for(const dz of [-.21,.21])rod([stallX+dx,.16,stallZ+dz],[stallX+dx*.7,.28,stallZ+dz*.7],.032,wood,8);sign('EAU GLACÉE',stallX,1.18,stallZ+.28,.67,.23,'#f8f2d6','#254d79');for(let i=0;i<2;i++){const xx=stallX-.62+i*1.24;box(xx,.28,stallZ,.42,.26,.43,green);for(let j=0;j<5;j++)box(xx-.16+j*.08,.31,stallZ+.224,.03,.18,.018,dark);}obstacle('glacière et caisse',stallX,stallZ,.70,.70);
flush('Mobilier et terre-pleins');
// Two licensed CC0 textured vehicles; static models, not yet driveable.
const [taxiDoc,vanDoc]=await Promise.all([loadLossless(loader,"./assets/taxi-mint.glb"),loadLossless(loader,"./assets/van-mint.glb")]);const shadeCan=document.createElement('canvas');shadeCan.width=shadeCan.height=128;const ctx=shadeCan.getContext('2d');const grad=ctx.createRadialGradient(64,64,12,64,64,63);grad.addColorStop(0,'rgba(22,20,16,.68)');grad.addColorStop(.52,'rgba(22,20,16,.44)');grad.addColorStop(1,'rgba(22,20,16,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);const shTex=new T.CanvasTexture(shadeCan);const contactMat=new T.MeshBasicMaterial({map:shTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});function parked(doc,x,z,length,dir,name,dynamic=false){const g=doc.scene.clone(true);g.updateMatrixWorld(true);const b=new T.Box3().setFromObject(g),sz=b.getSize(new T.Vector3()),ctr=b.getCenter(new T.Vector3());g.position.sub(new T.Vector3(ctr.x,b.min.y,ctr.z));const wrap=new T.Group();wrap.add(g);wrap.scale.setScalar(length/sz.z);wrap.rotation.y=dir*Math.PI/2;wrap.position.set(x,-.012,z);wrap.traverse(o=>{if(o.isMesh){o.castShadow=!dynamic;o.receiveShadow=true;}});scene.add(wrap);wrap.updateMatrixWorld(true);const bb=new T.Box3().setFromObject(wrap),s=bb.getSize(new T.Vector3());const shadow=new T.Mesh(new T.PlaneGeometry(s.x*1.14,s.z*1.26),contactMat);shadow.rotation.x=-Math.PI/2;shadow.position.set(x,.009,z);scene.add(shadow);const collider=obstacle(name,x,z,s.x,s.z);return {id:name,kind:name.startsWith('taxi')?'taximan':'vehicle',x,z,dir,wrap,shadow,collider,w:s.x,d:s.z,height:s.y,speed:0,desired:dynamic?4.8:0,dynamic,holdPlayer:false,stopTime:0,travel:0,stops:0,wraps:0};}const parkedVehicles=[parked(taxiDoc,10.9,4.63,4.35,-1,'taxi'),parked(vanDoc,2.7,11.91,5.0,1,'fourgonnette'),parked(taxiDoc,24.8,11.94,4.35,1,'taxi stationné 2')];const traffic=[parked(taxiDoc,18.5,6.75,4.35,-1,'taxi en circulation',true),parked(vanDoc,-10,9.77,4.6,1,'fourgonnette en circulation',true),parked(taxiDoc,32,9.77,4.35,1,'taxi en circulation 2',true)];traffic[0].desired=4.8;traffic[1].desired=4.3;traffic[2].desired=5.1;metrics.vehicles=[...parkedVehicles,...traffic].map(v=>({id:v.id,box:[v.w,v.height,v.d],dynamic:v.dynamic}));const audio=new StreetAudio();
const people=[];const [residentDoc,poloDoc,backpackDoc,bikerDoc,merchantDoc,heroDoc]=await Promise.all(['habitante','man-in-polo-shirt','man-with-backpack','benskineur','commercante','hero-three-compact'].map(n=>loadLossless(loader,'./assets/'+n+'.glb')));const personDocs=[residentDoc,poloDoc,backpackDoc];const specs=[{id:'passante',x:10.7,z:14.81,min:8.8,max:13.6,dir:-1,speed:1.05},{id:'passant polo',x:7.7,z:1.46,min:6.5,max:11.5,dir:1,speed:1.08},{id:'passant sac',x:20.9,z:14.82,min:18.3,max:22.3,dir:-1,speed:1.13}];
for(let i=0;i<personDocs.length;i++){const doc=personDocs[i],v=specs[i],root=new T.Group(),model=cloneSkeleton(doc.scene);root.add(model);root.position.set(v.x,.16,v.z);root.rotation.y=v.dir*Math.PI/2;model.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});scene.add(root);const mix=new T.AnimationMixer(model),walk=mix.clipAction(T.AnimationClip.findByName(doc.animations,'Walk')),idle=mix.clipAction(T.AnimationClip.findByName(doc.animations,'Idle'));walk.play();const gait=[1.21,1.85,1.8][i];walk.setEffectiveTimeScale(v.speed/gait);walk.time=i*.32;const col=obstacle(v.id,v.x,v.z,.52,.52);const shadow=new T.Mesh(new T.PlaneGeometry(.72,.58),contactMat);shadow.rotation.x=-Math.PI/2;shadow.position.set(v.x,.169,v.z);scene.add(shadow);people.push({...v,gait,root,mix,walk,idle,shadow,collider:col,travel:0,stops:0,waiting:false,walkTime:0});}metrics.people=people.map((v,i)=>({name:v.id,clips:personDocs[i].animations.map(a=>a.name),provisional:true}));
// Physical shadow map originates from scene geometry. Extra transparent receiving surfaces strengthen natural occlusion on the street without texturing the objects.
const shadowOverlay=new T.ShadowMaterial({opacity:.34,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});for(const [x,z,w,d,y] of [[6.5,1.52,19.5,3.02,.164],[12,14.4,35,3.05,.157]]){const g=new T.PlaneGeometry(w,d);g.rotateX(-Math.PI/2);const m=new T.Mesh(g,shadowOverlay);m.position.set(x,y,z);m.receiveShadow=true;scene.add(m);}
// AABB collision around every accessible modeled solid, stage bounds and sidewalks.
obstacle('façades galerie / vitrines / mobilier intérieur',12,-.85,66,3.50); // extends up to .90m in front
obstacle('façades opposées',12,16.75,66,2.45);obstacle('tronc de la galerie',-2.85,2.14,1.03,1.03);obstacle('poteau galerie',-1.18,2.48,.29,.29);
for(const [x,z,r] of [[-13,2.15,1],[-10,3,.34],[25,12.98,.34],[37,3.1,.34],[28,14.25,.42],[34.5,14.26,.42]])obstacle('mobilier avenue '+x,x,z,r,r);
obstacle('terre-plein ouest',-11,8.25,13,.92);obstacle('terre-plein est',29,8.25,14,.92);
// Physics sweep and axis slide; circle radius around the player; no teleport entry point.
const player={x:-.65,z:2.22,yaw:0,pitch:-.025,stage:0,cash:0,distance:0,walkPhase:0,hits:{},running:false};const bounds={minX:-20,maxX:44.5,minZ:1.12,maxZ:15.32};const radius=.235;
function blocks(x,z){if(x<bounds.minX||x>bounds.maxX||z<bounds.minZ||z>bounds.maxZ)return 'limite du quartier';for(const c of colliders){if(c.id==='moto-joueur'&&bridge?.readBike()?.riding)continue;const nx=T.MathUtils.clamp(x,c.minX,c.maxX),nz=T.MathUtils.clamp(z,c.minZ,c.maxZ);if((x-nx)**2+(z-nz)**2<radius*radius)return c.id;}return null;}
function move(dx,dz){const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.075));for(let i=0;i<steps;i++){const oldX=player.x,oldZ=player.z;let a=blocks(player.x+dx/steps,player.z),b;if(!a)player.x+=dx/steps;else player.hits[a]=(player.hits[a]||0)+1;b=blocks(player.x,player.z+dz/steps);if(!b)player.z+=dz/steps;else player.hits[b]=(player.hits[b]||0)+1;player.distance+=Math.hypot(player.x-oldX,player.z-oldZ);}}
const sim={time:0,minPlayerGap:Infinity,vehicleYields:0,peopleYields:0,overlaps:0};function circleGap(x,z,c){const nx=T.MathUtils.clamp(x,c.minX,c.maxX),nz=T.MathUtils.clamp(z,c.minZ,c.maxZ);return Math.hypot(x-nx,z-nz);}function collideRects(c,o){return c.minX<o.maxX&&c.maxX>o.minX&&c.minZ<o.maxZ&&c.maxZ>o.minZ;}function trafficTick(dt){sim.time+=dt;for(const v of traffic){const own=v.collider;const proposed=v.x+v.dir*Math.min(v.desired,v.speed+dt*2.4)*dt;const stopping=Math.max(.65,v.speed*.72);const ahead={minX:Math.min(v.x,proposed)-v.w/2-(v.dir<0?stopping:0),maxX:Math.max(v.x,proposed)+v.w/2+(v.dir>0?stopping:0),minZ:v.z-v.d/2-.06,maxZ:v.z+v.d/2+.06};const along=(player.x-v.x)*v.dir;const swept={minX:Math.min(v.x,proposed)-v.w/2,maxX:Math.max(v.x,proposed)+v.w/2,minZ:v.z-v.d/2,maxZ:v.z+v.d/2};const physical=circleGap(player.x,player.z,swept)<radius-.001;const heldUntilClear=v.holdPlayer&&along>v.w/2-.16&&along<v.w/2+5.25&&Math.abs(player.z-v.z)<v.d/2+radius+.23;const playerAhead=heldUntilClear||(along>v.w/2-.16&&circleGap(player.x,player.z,ahead)<radius+.22)||physical||!!(bridge?.readBike()?.riding&&bikeCollider&&collideRects(ahead,bikeCollider));const blocked=colliders.some(c=>c!==own&&!c.id.startsWith('façades')&&!c.id.startsWith('limite')&&collideRects(ahead,c));const hold=playerAhead||blocked;if(hold){if(!v.holdPlayer&&playerAhead){sim.vehicleYields++;v.stops++;if(['benskineur','taximan'].includes(v.kind)&&v.speed>.6&&bridge){const severe=physical&&v.speed>2;const clip=bridge.roadIncident({id:v.id+'-brake-'+v.stops,actorId:v.id,actorKind:v.kind,type:severe?'near-miss':'emergency-brake',confirmed:severe,severe,causedByPlayer:true},sim.time);if(clip)audio.speak(clip,{x:v.x,y:1.55,z:v.z});}}v.speed=0;v.stopTime+=dt;}else{v.speed=Math.min(v.desired,v.speed+dt*2.4);v.x+=v.dir*v.speed*dt;v.travel+=v.speed*dt;v.stopTime=0;}v.holdPlayer=playerAhead;if(v.x<-32||v.x>47){const candidate=v.dir>0?-32:47;const c={minX:candidate-v.w/2,maxX:candidate+v.w/2,minZ:v.z-v.d/2,maxZ:v.z+v.d/2};if(!colliders.some(o=>o!==own&&collideRects(c,o))){v.x=candidate;v.wraps++;}}updateBox(own,v.x,v.z,v.w,v.d);v.wrap.position.x=v.x;v.shadow.position.x=v.x;if(v.rig){rotLocal(v.rig.front,v.rig.frontRest,new T.Vector3(0,0,-1),v.travel/.3005);rotLocal(v.rig.rear,v.rig.rearRest,new T.Vector3(0,0,-1),v.travel/.3005);}const gap=circleGap(player.x,player.z,own);sim.minPlayerGap=Math.min(sim.minPlayerGap,gap);if(gap<radius-.002)sim.overlaps++;}}
function peopleTick(dt){for(const v of people){let next=v.x+v.dir*v.speed*dt;const c={minX:next-.26,maxX:next+.26,minZ:v.z-.26,maxZ:v.z+.26};const stop=circleGap(player.x,player.z,c)<radius+.18||colliders.some(o=>o!==v.collider&&collideRects(c,o));if(stop&&!v.waiting){v.walk.stop();v.idle.reset().play();v.pendingAnimation=0;v.waiting=true;v.stops++;sim.peopleYields++;}else if(!stop&&v.waiting){v.idle.stop();v.walk.reset().play();v.walk.setEffectiveTimeScale(v.speed/v.gait);v.pendingAnimation=0;v.waiting=false;}if(!stop){v.x=next;v.travel+=v.speed*dt;v.walkTime+=dt;if(v.x<v.min||v.x>v.max){v.x=T.MathUtils.clamp(v.x,v.min,v.max);v.dir*=-1;}}v.root.position.x=v.x;v.shadow.position.x=v.x;v.root.rotation.y=v.dir*Math.PI/2;updateBox(v.collider,v.x,v.z,.52,.52);tickActor(v,dt);if(circleGap(player.x,player.z,v.collider)<radius-.002)sim.overlaps++;}}
// Now and then a standing character looks around, shifts or breathes deeper instead of repeating one loop.
function idleLife(mix,doc,base,first){const extra=['IdleLook','IdleFidget','IdleBreathe'].map(n=>T.AnimationClip.findByName(doc.animations,n)).filter(Boolean).map(c=>mix.clipAction(c).setLoop(T.LoopOnce,1));for(const a of extra)a.clampWhenFinished=true;let wait=first,current=null,blend=0;
 return(dt,weight)=>{if(weight<1)wait=Math.max(wait,4);if(!current&&extra.length&&weight===1&&(wait-=dt)<=0){current=extra[Math.floor(Math.random()*extra.length)];current.reset().play();blend=0;}
  if(current){const left=current.getClip().duration-current.time;blend=Math.max(0,Math.min(1,left>.6?blend+dt/.6:left/.6));if(left<.02||weight<.5){current.stop();current=null;blend=0;wait=8+Math.random()*8;}}
  base.setEffectiveWeight(weight*(1-blend));current?.setEffectiveWeight(weight*blend);};}
// Four story characters, mixing the existing CC BY models and new CC0 candidates; provisional art.
const storyPeople=[];const roleSpec=[{name:'Alain',role:'ÉPICIER',doc:1,x:2.55,z:1.28,angle:0},{name:'Junior',role:'PASSAGER',doc:2,x:11.05,z:3.37,angle:Math.PI},{name:'Jeanne',role:'VENDEUSE D’EAU',doc:0,x:13.74,z:1.84,angle:0},{name:'Célestin',role:'POINT RELAIS',doc:1,x:16.19,z:14.97,angle:Math.PI,uniform:0x5c698f}];
for(const v of roleSpec){const doc=v.name==='Jeanne'?merchantDoc:v.name==='Junior'?residentDoc:personDocs[v.doc],model=cloneSkeleton(doc.scene),root=new T.Group();root.add(model);const ground=v.z<3.12||v.z>12.85?.16:.012;root.position.set(v.x,ground,v.z);root.rotation.y=v.angle;model.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;if(v.uniform&&o.material?.name==='Polo_Green'){o.material=o.material.clone();o.material.color.set(v.uniform);}}});scene.add(root);const mix=new T.AnimationMixer(model),idle=mix.clipAction(T.AnimationClip.findByName(doc.animations,'Idle'));idle.play();idle.time=.28*storyPeople.length;const shadow=new T.Mesh(new T.PlaneGeometry(.72,.58),contactMat);shadow.rotation.x=-Math.PI/2;shadow.position.set(v.x,ground+.009,v.z);scene.add(shadow);const collider=obstacle('personnage '+v.name,v.x,v.z,.48,.48);storyPeople.push({...v,root,model,mix,idle,life:idleLife(mix,doc,idle,4+storyPeople.length*3),shadow,collider});}metrics.storyPeople=storyPeople.map(v=>({name:v.name,role:v.role,source:v.name==='Jeanne'?'Commerçante (CharacterCreator)':v.name==='Junior'?'Habitante (CharacterCreator)':'Man in Polo Shirt',position:[v.x,v.z],licensed:['Jeanne','Junior'].includes(v.name)?'CC0-1.0, CharacterCreator / MakeHuman':'CC BY 4.0, vinish.dev',provisional:true}));
// Distinguish the existing walking characters from the speaking cast without changing their anatomy.
for(const v of people){v.root.traverse(o=>{if(!o.isMesh||Array.isArray(o.material))return;const colors={'Polo_Green':0xa86946,'Dress_Floral':0xa1b8cf,'Backpack_Orange':0x5c4232,'Cloth_shirt':0xc6d4c7};const c=colors[o.material?.name];if(c){o.material=o.material.clone();o.material.color.set(c);}});}
// A real small stock tray on the storefront edge. The pack modal references these visible products.
const trayItems={eau:[],savon:[],biscuit:[],jus:[]};const tray=new T.Group();tray.position.set(4.0,.16,1.22);const trayWood=new T.Mesh(new T.BoxGeometry(.83,.045,.36),wood);trayWood.position.y=.83;tray.add(trayWood);const legGeo=new T.BoxGeometry(.045,.83,.045);for(const x of [-.36,.36])for(const z of [-.145,.145]){const l=new T.Mesh(legGeo,wood);l.position.set(x,.415,z);tray.add(l);}const clearWater=new T.MeshStandardMaterial({color:0xb6d8e6,roughness:.27,opacity:.78,transparent:true}),capMat=paint(0x28588b),juiceMat=paint(0x9b572f);function bottle(m,x,z,k){const g=new T.Group();const b=new T.Mesh(new T.CylinderGeometry(.036,.038,.16,12),m);b.position.y=.08;g.add(b);const neck=new T.Mesh(new T.CylinderGeometry(.017,.027,.035,12),m);neck.position.y=.175;g.add(neck);const cap=new T.Mesh(new T.CylinderGeometry(.020,.020,.023,12),capMat);cap.position.y=.203;g.add(cap);g.position.set(x,.852,z);tray.add(g);trayItems[k].push(g);}bottle(clearWater,-.30,-.04,'eau');bottle(clearWater,-.20,-.04,'eau');bottle(juiceMat,.23,-.04,'jus');bottle(juiceMat,.32,-.04,'jus');for(const [x,z,c,k] of [[-.015,-.06,0x68a5ba,'savon'],[.09,-.06,0xc49b54,'biscuit'],[.02,.08,0xe5bd66,'biscuit']]){const b=new T.Mesh(new T.BoxGeometry(.09,.035,.12),paint(c));b.position.set(x,.87,z);tray.add(b);trayItems[k].push(b);}tray.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});scene.add(tray);obstacle('table de préparation',4.0,1.22,.84,.38);
// The parent React application owns the only game state and persistence.
let bridge=null,day=null,started=false,introPlaying=false,introTime=0,conversationTarget=null;
let damagePending=0,damageSince=0,lastPosition=null,audioRequested=false;
const modal={open:false};
const checkpointPositions=[[-.65,2.22,0],[2.30,2.45,0],[4.05,2.40,0],[11.0,2.30,0],[12.35,2.50,Math.PI],[11.0,2.30,0],[16.18,13.50,Math.PI/2],[2.3,2.45,-1.05]];
function checkpoint(){const state=bridge?.readBike();const start=state?.career&&state.access!=="rented"&&!state.riding?[20.77,3.08,0]:checkpointPositions[day.stage];[player.x,player.z,player.yaw]=start;player.pitch=-.025;player.walkPhase=0;}
const actors=Object.fromEntries(storyPeople.map(v=>[v.name,v]));
const objectives=[{x:2.55,z:1.28,actor:'Alain',label:'ALAIN · ÉPICERIE',name:'Retrouve Alain',desc:'Sous les arcades, demande à Alain le travail du jour.',action:'Parler à Alain'},{x:4,z:1.22,label:'TABLE · COMMANDE',name:'Préparer la commande',desc:'Mémorise le bon et prépare exactement les articles demandés sur la petite table.',action:'Assembler les articles'},{x:11.05,z:3.37,actor:'Junior',label:'JUNIOR · TAXI',name:'Un passager te fait signe',desc:'Junior attend son taxi, près du trottoir. Écoute ce qu’elle demande.',action:'Parler à Junior'},{x:13.74,z:1.84,actor:'Jeanne',label:'JEANNE · EAU GLACÉE',name:'Prendre une eau',desc:'Le kiosque bleu et crème est juste plus loin. Achète l’eau promise à Junior.',action:'Acheter une bouteille'},{x:11.05,z:3.37,actor:'Junior',label:'JUNIOR · TAXI',name:'Remettre l’eau à Junior',desc:'Retourne vers le taxi. Il te donnera sa participation.',action:'Donner l’eau'},{x:16.19,z:14.97,actor:'Célestin',label:'CÉLESTIN · POINT RELAIS',name:'Livrer la commande',desc:'Traverse par le passage piéton au bout de l’avenue. Évite les voitures.',action:'Remettre le colis'},{x:2.55,z:1.28,actor:'Alain',label:'ALAIN · ÉPICERIE',name:'Retourner chez Alain',desc:'Présente le reçu à Alain pour toucher ta rémunération.',action:'Présenter le reçu'}];
const dist=o=>Math.hypot(player.x-o.x,player.z-o.z);const keys=new Set();let touchMove={x:0,y:0},touchRun=false,gamepadPrev=[];
let trafficLodEnabled=false,trafficLodReady=false,trafficLodError=null;
let moto=null,loadingMoto=false,motoError=null,bikeCollider=null,visuals=null,waiting=null,waitingSecond=null,waitingCollider=null,playerBikeShadow=null,throttleTouch=false,brakeTouch=false,previousBike=null,riderLook=0;
const rotLocal=(node,rest,axis,angle)=>node.quaternion.copy(rest).multiply(new T.Quaternion().setFromAxisAngle(axis,angle));
function aimBone(bone,child,target){
 const origin=bone.getWorldPosition(new T.Vector3()),v=target.clone().sub(origin).normalize();
 const parent=bone.parent.getWorldQuaternion(new T.Quaternion()).invert();v.applyQuaternion(parent);
 bone.quaternion.setFromUnitVectors(child.position.clone().normalize(),v);bone.updateMatrixWorld(true);
}
function ik(model,upperName,lowerName,endName,target,bend){
 const upper=model.getObjectByName(upperName),lower=model.getObjectByName(lowerName),end=model.getObjectByName(endName);
 if(!upper||!lower||!end)return;
 const origin=upper.getWorldPosition(new T.Vector3()),d=target.clone().sub(origin),length=d.length();
 if(length<.0001)return;d.divideScalar(length);
 const l1=lower.position.length(),l2=end.position.length(),clamped=Math.min(length,l1+l2-.001);
 const a=(l1*l1-l2*l2+clamped*clamped)/(2*clamped),h=Math.sqrt(Math.max(0,l1*l1-a*a));
 const side=bend.clone().addScaledVector(d,-bend.dot(d)).normalize();
 const knee=origin.clone().addScaledVector(d,a).addScaledVector(side,h);
 aimBone(upper,lower,knee);aimBone(lower,end,target);
}
function aimHero(bone,child,point){
 const origin=bone.getWorldPosition(new T.Vector3()),cur=child.getWorldPosition(new T.Vector3()).sub(origin).normalize(),want=point.clone().sub(origin).normalize();
 const q=new T.Quaternion().setFromUnitVectors(cur,want),world=bone.getWorldQuaternion(new T.Quaternion());
 bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q.multiply(world)));bone.updateMatrixWorld(true);
}
function heroIK(model,upper,lower,end,target,bend){const a=model.getObjectByName(upper),b=model.getObjectByName(lower),c=model.getObjectByName(end);const origin=a.getWorldPosition(new T.Vector3()),l1=origin.distanceTo(b.getWorldPosition(new T.Vector3())),l2=b.getWorldPosition(new T.Vector3()).distanceTo(c.getWorldPosition(new T.Vector3()));const d=target.clone().sub(origin),len=d.length();if(len<.001)return;d.normalize();const z=T.MathUtils.clamp(len,Math.abs(l1-l2)+.001,l1+l2-.001),k=(l1*l1-l2*l2+z*z)/(2*z),h=Math.sqrt(Math.max(0,l1*l1-k*k)),side=bend.clone().addScaledVector(d,-bend.dot(d)).normalize();aimHero(a,b,origin.clone().addScaledVector(d,k).addScaledVector(side,h));aimHero(b,c,target);}
// Keep each hand and foot in the motorcycle frame, not at a fixed world yaw.
function bikeVector(root,x,y,z){return new T.Vector3(x,y,z).applyQuaternion(root.getWorldQuaternion(new T.Quaternion()));}
function seatAt(model,root,seatName,offset){
 const hips=model.getObjectByName('pelvis');model.rotation.y=Math.PI/2;model.position.set(0,0,0);root.updateMatrixWorld(true);
 const target=root.getObjectByName(seatName).getWorldPosition(new T.Vector3()).add(bikeVector(root,...offset));
 const localHip=root.worldToLocal(hips.getWorldPosition(new T.Vector3())),goal=root.worldToLocal(target);
 model.position.copy(goal).sub(localHip);root.updateMatrixWorld(true);
}
function bikeFeet(model,root,role){
 for(const [side,n] of [['L','l'],['R','r']]){
  const peg=root.getObjectByName('footpeg_'+role+'_'+side).getWorldPosition(new T.Vector3());
  const foot=model.getObjectByName('foot_'+n),toe=model.getObjectByName('ball_'+n);
  const length=foot.getWorldPosition(new T.Vector3()).distanceTo(toe.getWorldPosition(new T.Vector3()));
  // The actual ball of the foot rests above the peg; its ankle must sit behind it.
  const forward=bikeVector(root,1,-.12,0).normalize(),ball=peg.clone().add(bikeVector(root,.025,.048,0));
  heroIK(model,'thigh_'+n,'calf_'+n,'foot_'+n,ball.clone().addScaledVector(forward,-length),bikeVector(root,1,0,n==='l'?-.35:.35));
  aimHero(foot,toe,foot.getWorldPosition(new T.Vector3()).add(forward));
 }
}
function handFrame(hand,mid,index,pinky,forward,spread){
 const localY=mid.position.clone().normalize(),localX=index.position.clone().sub(pinky.position);
 localX.addScaledVector(localY,-localX.dot(localY)).normalize();
 const localZ=new T.Vector3().crossVectors(localX,localY).normalize(),worldZ=new T.Vector3().crossVectors(spread,forward).normalize();
 const world=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(spread,forward,worldZ));
 const local=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(localX,localY,localZ));
 return world.multiply(local.invert());
}
function gripHand(model,n,grip,axis,up,forward,bend){
 const hand=model.getObjectByName('hand_'+n),mid=model.getObjectByName('middle_01_'+n),index=model.getObjectByName('index_01_'+n),pinky=model.getObjectByName('pinky_01_'+n);
 const across=axis.clone().multiplyScalar(n==='l'?1:-1),orientation=handFrame(hand,mid,index,pinky,forward,across);
 const knuckle=grip.clone().addScaledVector(up,.025).addScaledVector(forward,.021);
 const offset=mid.position.clone().multiply(hand.getWorldScale(new T.Vector3())).applyQuaternion(orientation);
 heroIK(model,'upperarm_'+n,'lowerarm_'+n,'hand_'+n,knuckle.clone().sub(offset),bend);
 hand.quaternion.copy(hand.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(orientation));hand.updateMatrixWorld(true);
 // Index through little finger curl around the cylinder. Preserve each finger's lateral spacing.
 for(const digit of ['index','middle','ring','pinky']){
  const a=model.getObjectByName(digit+'_01_'+n),b=model.getObjectByName(digit+'_02_'+n),c=model.getObjectByName(digit+'_03_'+n);
  const center=grip.clone().addScaledVector(axis,a.getWorldPosition(new T.Vector3()).sub(grip).dot(axis));
  aimHero(a,b,center.clone().addScaledVector(forward,.031).addScaledVector(up,-.011));
  aimHero(b,c,center.clone().addScaledVector(forward,.012).addScaledVector(up,-.033));
 }
 const thumb=model.getObjectByName('thumb_01_'+n),joint=model.getObjectByName('thumb_02_'+n),tip=model.getObjectByName('thumb_03_'+n);
 const tc=grip.clone().addScaledVector(axis,thumb.getWorldPosition(new T.Vector3()).sub(grip).dot(axis));
 aimHero(thumb,joint,tc.clone().addScaledVector(forward,-.025).addScaledVector(up,-.016));
 aimHero(joint,tip,tc.clone().addScaledVector(forward,-.008).addScaledVector(up,-.03));
}
function seatNewHero(model,root){
 for(const [bone,q] of seatedPoses.get(model))bone.quaternion.copy(q);
 seatAt(model,root,'seat_driver',[.13,.105,0]);bikeFeet(model,root,'driver');
 const left=root.getObjectByName('handle_grip_L').getWorldPosition(new T.Vector3()),right=root.getObjectByName('handle_grip_R').getWorldPosition(new T.Vector3());
 const axis=right.clone().sub(left).normalize(),up=bikeVector(root,0,1,0);up.addScaledVector(axis,-up.dot(axis)).normalize();
 const forward=new T.Vector3().crossVectors(up,axis).normalize();
 for(const [n,grip] of [['l',left],['r',right]])gripHand(model,n,grip,axis,up,forward,bikeVector(root,0,-1,n==='l'?-.6:.6));
}
const seatedPoses=new WeakMap(),passengerFitted=new WeakSet();
function rememberPose(doc,model,clipName){const m=new T.AnimationMixer(model),clip=T.AnimationClip.findByName(doc.animations,clipName);if(!clip)throw Error('Animation manquante : '+clipName);m.clipAction(clip).play();m.update(.42);const pose=[];model.traverse(o=>{if(o.isBone)pose.push([o,o.quaternion.clone()]);});seatedPoses.set(model,pose);}
function clonePerson(doc,tint=null){const model=cloneSkeleton(doc.scene);model.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;if(tint&&o.material?.name==='Polo_Green'){o.material=o.material.clone();o.material.color.set(tint);}}});return model;}
function waitingPerson(doc,tint=null){const model=clonePerson(doc,tint),mix=new T.AnimationMixer(model);mix.clipAction(T.AnimationClip.findByName(doc.animations,'Idle')).play();mix.update(.42);model.visible=false;return {model,mix};}
function seatedPassenger(doc,tint=null){const model=clonePerson(doc,tint);rememberPose(doc,model,'Idle');model.visible=false;return model;}
// A passenger keeps the same clothes and identity when waiting, aboard, or dropped off.
function firstPassenger(contract){if(contract.client==='Alain')return {key:'Alain',doc:poloDoc,tint:null};if(contract.client==='Célestin')return {key:'Célestin',doc:poloDoc,tint:0x5c698f};return {key:'Junior',doc:residentDoc,tint:null};}
function selectFirstPassenger(contract){const v=visuals,next=firstPassenger(contract);if(v.clientKey===next.key)return;
 const old=v.passenger,oldWaiting=waiting;moto.remove(old);scene.remove(oldWaiting);
 v.passenger=seatedPassenger(next.doc,next.tint);moto.add(v.passenger);const w=waitingPerson(next.doc,next.tint);waiting=w.model;v.waitingMix=w.mix;scene.add(waiting);v.clientKey=next.key;
 for(const actor of [old,oldWaiting]){const skeletons=new Set();actor.traverse(o=>{if(o.isSkinnedMesh)skeletons.add(o.skeleton);if(o.isMesh&&o.material?.name==='Polo_Green'&&v.clientTint)o.material.dispose();});for(const sk of skeletons)sk.dispose();}v.clientTint=next.tint;
}
function updateStoryPresence(contract,second){const active=second?'Moussa':contract?firstPassenger(contract).key:null;for(const v of storyPeople){const show=v.name!==active;if(v.root.visible!==show){v.root.visible=show;v.shadow.visible=show;updateBox(v.collider,show?v.x:1e6,show?v.z:1e6,.48,.48);renderToken++;}}}

function seatNewPassenger(model,root){
 for(const [bone,q] of seatedPoses.get(model)||[])bone.quaternion.copy(q);
 seatAt(model,root,'seat_passenger',[.025,.105,0]);bikeFeet(model,root,'passenger');
 // Secure seated posture: hold the two rear sides of the seat, clear of the driver's bag.
 const seat=root.getObjectByName('seat_passenger');
 for(const n of ['l','r']){
  const sign=n==='l'?-1:1,grip=seat.getWorldPosition(new T.Vector3()).add(bikeVector(root,-.11,.012,sign*.17));
  const axis=bikeVector(root,1,0,0),up=bikeVector(root,0,.6,-sign*.8),forward=bikeVector(root,0,-.8,-sign*.6);
  gripHand(model,n,grip,axis,up,forward,bikeVector(root,-.7,-.4,sign*.6));
 }
}
function seatModel(model,seatName,passenger,root=moto){if(passenger&&model.getObjectByName('pelvis')){seatNewPassenger(model,root);return;}

 if(!passenger&&seatedPoses.has(model)){seatNewHero(model,root);return;}

 const seat=root.getObjectByName(seatName);if(!seat)return;
 const hips=model.getObjectByName('Hips');if(!hips)return;
 for(const [bone,q] of seatedPoses.get(model)||[])bone.quaternion.copy(q);
 model.rotation.y=Math.PI/2;model.position.copy(seat.position).add(new T.Vector3(0,.13-hips.position.y,0));
 model.updateMatrixWorld(true);
 const forward=new T.Vector3(Math.cos(-root.rotation.y),0,Math.sin(-root.rotation.y));
 for(const side of ['L','R']){
   const peg=root.getObjectByName('footpeg_'+(passenger?'passenger':'driver')+'_'+side);
   if(peg)ik(model,'UpperLeg_'+side,'LowerLeg_'+side,'Foot_'+side,peg.getWorldPosition(new T.Vector3()),forward);
   if(!passenger){const grip=root.getObjectByName('handle_grip_'+side);if(grip)ik(model,'UpperArm_'+side,'LowerArm_'+side,'Hand_'+side,grip.getWorldPosition(new T.Vector3()),new T.Vector3(0,-1,0));}
   else{const sign=side==='L'?-1:1,grip=seat.getWorldPosition(new T.Vector3()).add(bikeVector(root,-.11,.047,sign*.17));ik(model,'UpperArm_'+side,'LowerArm_'+side,'Hand_'+side,grip,bikeVector(root,-.7,-.4,sign*.6));}
 }
}
function addPassengerGrips(root){
 const mat=new T.MeshStandardMaterial({color:0x303235,roughness:.48,metalness:.65});
 for(const sign of [-1,1]){
  const points=[[-.677,.747,sign*.101],[-.67,.832,sign*.165],[-.73,.850488,sign*.17],[-.80,.850488,sign*.17],[-.868,.777,sign*.11]].map(p=>new T.Vector3(...p));
  const rail=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),16,.012,6,false),mat);
  rail.name=sign<0?'passenger_grab_rail_l':'passenger_grab_rail_r';root.add(rail);
 }
}
async function loadMoto(){
 if(loadingMoto||moto||motoError)return;loadingMoto=true;
 try{
  const doc=await loadLossless(loader,'./assets/moto-125.glb');moto=doc.scene;addPassengerGrips(moto);const template=moto.clone(true);scene.add(moto);
  const steering=moto.getObjectByName('steering_pivot'),front=moto.getObjectByName('wheel_front_pivot'),rear=moto.getObjectByName('wheel_rear_pivot');
  if(!steering||!front||!rear)throw Error('Articulation moto absente');
  const driver=clonePerson(heroDoc),passenger=seatedPassenger(residentDoc),passengerSecond=seatedPassenger(poloDoc,0xa94d2b);
  rememberPose(heroDoc,driver,'SitMoto');
  driver.name='pilote';passenger.name='passager';moto.add(driver,passenger,passengerSecond);
  // Exclude the provisional actors from static shadows; they are genuine skinned meshes.
  for(const a of [driver,passenger,passengerSecond]){a.visible=false;a.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});}
  moto.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});
  visuals={steering,front,rear,steeringRest:steering.quaternion.clone(),frontRest:front.quaternion.clone(),rearRest:rear.quaternion.clone(),driver,passenger,passengerSecond,clientKey:'Junior',clientTint:null};
  const w=waitingPerson(residentDoc),w2=waitingPerson(poloDoc,0xa94d2b);waiting=w.model;waitingSecond=w2.model;visuals.waitingMix=w.mix;visuals.waitingSecondMix=w2.mix;scene.add(waiting,waitingSecond);
  waitingCollider=obstacle('passager-akwa-course',1e6,1e6,.42,.42);
  playerBikeShadow=new T.Mesh(new T.PlaneGeometry(2.2,.9),contactMat);playerBikeShadow.rotation.x=-Math.PI/2;playerBikeShadow.visible=false;scene.add(playerBikeShadow);
  bikeCollider={id:'moto-joueur',minX:1e6,maxX:1e6,minZ:1e6,maxZ:1e6};colliders.push(bikeCollider);
  // Two real articulated street motorcycles; both use the same tested traffic collision/yield model.
  for(const [id,x,z,dir,desired,person] of [['benskineur-01',38,6.75,-1,4.2,0],['benskineur-02',-25,9.77,1,4.8,2]]){
    const wrap=template.clone(true),highMeshes=[];wrap.traverse(o=>{if(o.isMesh)highMeshes.push(o);});wrap.position.set(x,-.012,z);wrap.rotation.y=dir>0?0:Math.PI;scene.add(wrap);
    const rider=clonePerson(bikerDoc);rememberPose(bikerDoc,rider,'SitMoto');wrap.add(rider);if(person===2){rider.traverse(o=>{if(o.isMesh&&o.material?.name==='Cloth_jacket'){o.material=o.material.clone();o.material.color.set('#454b35');}});}rider.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});
    wrap.updateMatrixWorld(true);seatModel(rider,'seat_driver',false,wrap);
    const front=wrap.getObjectByName('wheel_front_pivot'),rear=wrap.getObjectByName('wheel_rear_pivot');
    const shadow=new T.Mesh(new T.PlaneGeometry(2.2,.9),contactMat);shadow.rotation.x=-Math.PI/2;shadow.position.set(x,.009,z);scene.add(shadow);
    const collider=obstacle(id,x,z,2.006,.719);
    traffic.push({id,kind:'benskineur',x,z,dir,wrap,shadow,collider,highMeshes,w:2.006,d:.719,height:1.75,speed:0,desired,dynamic:true,holdPlayer:false,stopTime:0,travel:0,stops:0,wraps:0,rig:{front,rear,frontRest:front.quaternion.clone(),rearRest:rear.quaternion.clone()}});
  }
  renderToken++;if(trafficLodEnabled)loadTrafficLod().catch(e=>{trafficLodError=String(e);});
 }catch(e){motoError=String(e?.message||e);bridge?.error(motoError);}finally{loadingMoto=false;}
}
// Keep the full-detail player bike and switch distant traffic only. No collider changes.
async function loadTrafficLod(){
 if(trafficLodReady)return;
 const doc=await loadLossless(loader,'./assets/moto-125-loin.glb');
 for(const v of traffic.filter(v=>v.kind==='benskineur')){
   const low=doc.scene.clone(true);low.name=v.id+'-LOD';low.visible=false;low.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});
   const front=low.getObjectByName('wheel_front_pivot'),rear=low.getObjectByName('wheel_rear_pivot');
   if(!front||!rear)throw Error('LOD rig incomplete');
   v.wrap.add(low);v.low=low;v.lowRig={front,rear,frontRest:front.quaternion.clone(),rearRest:rear.quaternion.clone()};v.lowActive=false;
 }
 trafficLodReady=true;renderToken++;
}
function updateTrafficLod(){
 let n=0,f=0;
 for(const v of traffic.filter(v=>v.low)){
   const d=Math.hypot(v.x-camera.position.x,v.z-camera.position.z),next=trafficLodEnabled&&(v.lowActive?d>14:d>=18);
   if(next!==v.lowActive){v.lowActive=next;v.low.visible=next;v.highMeshes.forEach(o=>o.visible=!next);renderToken++;}
   if(next){f++;const r=v.lowRig;rotLocal(r.front,r.frontRest,new T.Vector3(0,0,-1),v.travel/.3005);rotLocal(r.rear,r.rearRest,new T.Vector3(0,0,-1),v.travel/.3005);}else n++;
 }
 metrics.trafficLod={enabled:trafficLodEnabled,ready:trafficLodReady,near:n,far:f,error:trafficLodError};
}
let roadHoles=[],roadHolesReady=false;
function buildRoadHoles(list){
 if(roadHolesReady||!roadMat||!list?.length)return;
 roadHoles=list;roadHolesReady=true;
 const cut=list.map(h=>`{vec2 q=(vRoadWorld.xz-vec2(${h.x.toFixed(5)},${h.z.toFixed(5)}))/vec2(${h.rx.toFixed(5)},${h.rz.toFixed(5)});float a=atan(q.y,q.x);float r=1.0+0.055*sin(5.0*a+0.2)+0.04*cos(9.0*a);if(length(q)<r)discard;}`).join('\n');
 const pit=roadMat.clone();pit.name='Asphalte intérieur des nids-de-poule';pit.vertexColors=true;pit.side=T.DoubleSide;pit.roughness=1;
 roadMat.onBeforeCompile=shader=>{shader.vertexShader='varying vec3 vRoadWorld;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','vRoadWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');shader.fragmentShader='varying vec3 vRoadWorld;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+cut);};
 roadMat.customProgramCacheKey=()=> 'akwa-road-holes-v1';roadMat.needsUpdate=true;
 let seed=641;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const stoneGeo=new T.IcosahedronGeometry(1,0),stoneMat=new T.MeshStandardMaterial({color:0x5c5b54,roughness:1});const stones=new T.InstancedMesh(stoneGeo,stoneMat,list.length*22);let stoneId=0;const tmpMat=new T.Matrix4(),q=new T.Quaternion(),sc=new T.Vector3(),v=new T.Vector3();
 for(const h of list){const N=72,P=[],UV=[],C=[],idx=[],radii=[0.01,.31,.62,.85,.98,1.016],heights=[-.145,-.138,-.10,-.045,-.012,-.003],shades=[.30,.38,.48,.62,.86,1];
  for(let j=0;j<radii.length;j++)for(let i=0;i<N;i++){const a=i/N*2*Math.PI,shape=1+.055*Math.sin(5*a+.2)+.04*Math.cos(9*a),r=radii[j]*shape,x=h.x+Math.cos(a)*h.rx*r,z=h.z+Math.sin(a)*h.rz*r,y=heights[j]+(j<5?(Math.sin(7*a+j)*.005):0);P.push(x,y,z);UV.push(x/1.6,z/1.6);const shade=shades[j]*(.91+.09*Math.sin(8*a+.7));C.push(shade,shade,shade);}
  for(let j=0;j<radii.length-1;j++)for(let i=0;i<N;i++){const a=j*N+i,b=j*N+(i+1)%N,c=(j+1)*N+i,d=(j+1)*N+(i+1)%N;idx.push(a,d,c,a,b,d);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(UV,2));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(idx);g.computeVertexNormals();const obj=new T.Mesh(g,pit);obj.name=h.id;obj.receiveShadow=true;scene.add(obj);
  for(let i=0;i<22;i++){let a=rand()*2*Math.PI,r=.50+rand()*.45,vx=h.x+Math.cos(a)*h.rx*r,vz=h.z+Math.sin(a)*h.rz*r;v.set(vx,-.115+.07*r*r,vz);q.setFromAxisAngle(new T.Vector3(0,1,0),rand()*6.28);sc.set(.025+rand()*.046,.016+rand()*.025,.020+rand()*.055);tmpMat.compose(v,q,sc);stones.setMatrixAt(stoneId++,tmpMat);}
 }
 scene.add(stones);stones.instanceMatrix.needsUpdate=true;metrics.potholes=roadHoles.map(h=>({...h,depth:.145}));
}
function actualTerrain(){return {colliders,potholes:roadHoles,canStand:p=>!blocks(p.x,p.z)};}
function setWalker(p){if(blocks(p.x,p.z))return false;player.x=p.x;player.z=p.z;player.walkPhase=0;renderToken++;return true;}
function updateBike(){
 const state=bridge?.readBike();if(!state){updateStoryPresence(null,false);if((player.running||introPlaying)&&!moto)loadMoto();if(moto)moto.visible=false;if(waiting){waiting.visible=false;waitingSecond.visible=false;updateBox(waitingCollider,1e6,1e6,.42,.42);}if(playerBikeShadow)playerBikeShadow.visible=false;if(bikeCollider){bikeCollider.minX=bikeCollider.minZ=1e6;bikeCollider.maxX=bikeCollider.maxZ=1e6;}previousBike=null;return;}
 if(!moto||!visuals){loadMoto();return;}
 moto.visible=true;if(previousBike===state)return;const p=state.bike;moto.position.set(p.x,-.012,p.z);moto.rotation.y=-p.yaw;
 playerBikeShadow.visible=true;playerBikeShadow.position.set(p.x,.009,p.z);playerBikeShadow.rotation.z=p.yaw;
 const contract=bridge.courseBike(state);const second=state.career?.results.length===1;const ended=state.recoveredOwned===true||state.career?.closed===true||state.rentUsed&&state.access==='none';if(!second)selectFirstPassenger(contract);updateStoryPresence(ended||state.course==='cancelled'?null:contract,ended||state.course==='cancelled'?false:second);const onCurb=!ended&&(state.course==='available'||state.course==='accepted'||state.course==='completed');waiting.visible=onCurb&&!second;waitingSecond.visible=onCurb&&second;const endpoint=state.course==='completed'?contract.drop:contract.pickup;const east=endpoint.x>10,wx=endpoint.x>30?endpoint.x+.3:endpoint.x<0?endpoint.x-.3:east?19.25:1.5,wz=east?2.55:2.95;waiting.position.set(wx,.16,wz);waitingSecond.position.set(wx,.16,wz);updateBox(waitingCollider,onCurb?wx:1e6,onCurb?wz:1e6,.42,.42);
 const v=visuals;rotLocal(v.steering,v.steeringRest,new T.Vector3(0,1,0),-p.steer);
 rotLocal(v.front,v.frontRest,new T.Vector3(0,0,-1),p.wheelAngle);rotLocal(v.rear,v.rearRest,new T.Vector3(0,0,-1),p.wheelAngle);
 const dx=Math.cos(p.yaw)*.61,dz=Math.sin(p.yaw)*.61,r=.35;
 Object.assign(bikeCollider,{minX:p.x-Math.abs(dx)-r,maxX:p.x+Math.abs(dx)+r,minZ:p.z-Math.abs(dz)-r,maxZ:p.z+Math.abs(dz)+r});
 v.driver.visible=state.riding;v.passenger.visible=state.riding&&state.course==='aboard'&&!second;v.passengerSecond.visible=state.riding&&state.course==='aboard'&&second;
 moto.updateMatrixWorld(true);
 // Poses are relative to the motorcycle. Translation/rotation of the bike moves them already.
 // Only the moving handlebars need a new arm solve; passenger pegs remain fixed in local space.
 if(v.driver.visible&&v.lastSteer!==p.steer){seatModel(v.driver,'seat_driver',false);v.lastSteer=p.steer;}
 for(const actor of [v.passenger,v.passengerSecond])if(actor.visible&&!passengerFitted.has(actor)){seatModel(actor,'seat_passenger',true);passengerFitted.add(actor);}

 if(state.riding){player.x=p.x;player.z=p.z;player.yaw=p.yaw;}
 if(previousBike!==state){renderToken++;previousBike=state;}
}
function currentTarget(){const b=bridge?.readBike();if(b){const q=bridge.targetBike(b);return q?{...q}:null;}return objectives[day.stage]||null;}
function clearInputs(){keys.clear();touchMove={x:0,y:0};touchRun=false;throttleTouch=false;brakeTouch=false;}
function carry(){return day&&day.stage>=2&&day.stage<=5;}
function refreshTray(){for(const [k,items] of Object.entries(trayItems))items.forEach((v,i)=>{v.visible=i>=day.packed[k];});}
function syncDay(){if(!bridge)return;const next=bridge.read();if(next!==day){day=next;renderToken++;refreshTray();player.stage=day.stage;player.cash=day.cash;}}
function flushDamage(){if(!damagePending)return;const amount=damagePending;damagePending=0;damageSince=performance.now();if(!bridge.damage(amount)){player.running=false;bridge.error('Sauvegarde de la condition du colis refusée.');}syncDay();}
function accumulateDamage(amount){if(!damagePending)damageSince=performance.now();damagePending+=amount;if(performance.now()-damageSince>240)flushDamage();}
function gesture(){if(!bridge)return;if(!audioRequested){audioRequested=true;audio.start(traffic).then(()=>{if(!player.running)audio.ctx?.suspend().catch(()=>{});});}else if(audio.ctx?.state==='suspended')audio.ctx.resume().catch(()=>{});}
function keyboard(key,down){if(!down){keys.delete(key);return;}if(!player.running)return;if(['w','a','s','d','z','q','arrowleft','arrowright','arrowup','arrowdown','shift',' '].includes(key)){keys.add(key);gesture();}}
window.addEventListener('keydown',e=>{if(e.ctrlKey||e.altKey||e.metaKey)return;const k=e.key.toLowerCase();if(!e.repeat&&bridge?.key(k)){e.preventDefault();return;}keyboard(k,true);if(keys.has(k))e.preventDefault();});
window.addEventListener('keyup',e=>keyboard(e.key.toLowerCase(),false));window.addEventListener('blur',clearInputs);
renderer.domElement.addEventListener('click',()=>{gesture();if(player.running&&!matchMedia('(pointer:coarse)').matches)renderer.domElement.requestPointerLock?.();});
let drag=null;
renderer.domElement.addEventListener('pointerdown',e=>{if(!player.running)return;gesture();if(e.pointerType==='touch'){drag={id:e.pointerId,x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture(e.pointerId);}});
renderer.domElement.addEventListener('pointermove',e=>{if(!player.running||drag?.id!==e.pointerId)return;player.yaw+=(e.clientX-drag.x)*.006;player.pitch=T.MathUtils.clamp(player.pitch-(e.clientY-drag.y)*.005,-.52,.62);drag.x=e.clientX;drag.y=e.clientY;});
renderer.domElement.addEventListener('lostpointercapture',()=>drag=null);
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===renderer.domElement&&player.running){player.yaw+=e.movementX*.00235;player.pitch=T.MathUtils.clamp(player.pitch-e.movementY*.0019,-.52,.62);}});
function padInput(dt){const p=Array.from(navigator.getGamepads?.()||[]).find(Boolean);if(!p||!player.running)return [0,0,false];const dead=n=>Math.abs(n||0)>.16?n:0;if((p.axes.some(a=>Math.abs(a)>.16)||p.buttons.some(b=>b.pressed||b.value>.16))&&(!audioRequested||audio.ctx?.state==="suspended"))gesture();player.yaw+=dead(p.axes[2])*dt*2;player.pitch=T.MathUtils.clamp(player.pitch-dead(p.axes[3])*dt*1.1,-.52,.62);return [dead(p.axes[0]),-dead(p.axes[1]),!!p.buttons[4]?.pressed];}
// Visible carry prop is actual 3D geometry attached to the hero, not an image overlay.
scene.add(camera);const parcel=new T.Group();const parcelBody=new T.Mesh(new T.BoxGeometry(.30,.20,.25),cardboard);const parcelTape=new T.Mesh(new T.BoxGeometry(.045,.204,.254),tape);const parcelLabel=new T.Mesh(new T.BoxGeometry(.11,.002,.07),parcelWhite);parcelLabel.position.set(.085,.102,.018);parcel.add(parcelBody,parcelTape,parcelLabel);const fragileCanvas=document.createElement('canvas');fragileCanvas.width=256;fragileCanvas.height=128;const fragileCtx=fragileCanvas.getContext('2d');fragileCtx.fillStyle='#efe4c9';fragileCtx.fillRect(0,0,256,128);fragileCtx.strokeStyle='#8c311c';fragileCtx.lineWidth=8;fragileCtx.strokeRect(4,4,248,120);fragileCtx.fillStyle='#8c311c';fragileCtx.font='bold 44px sans-serif';fragileCtx.textAlign='center';fragileCtx.textBaseline='middle';fragileCtx.fillText('FRAGILE',128,61);const fragileTex=new T.CanvasTexture(fragileCanvas);fragileTex.colorSpace=T.SRGBColorSpace;const fragileLabel=new T.Mesh(new T.PlaneGeometry(.135,.0675),new T.MeshStandardMaterial({map:fragileTex,roughness:.88}));fragileLabel.rotation.x=-Math.PI/2;fragileLabel.position.set(.069,.103,.015);parcel.add(fragileLabel);parcel.visible=false;
const hero=clonePerson(heroDoc);hero.name='hero-pieton-three';scene.add(hero);hero.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});hero.visible=false;
// Natural ground speed (m/s) and length of each locomotion clip, measured on the feet: matching them stops sliding.
const STRIDE={walk:{speed:1.38,dur:1},run:{speed:3.07,dur:.72,offset:.95}};
const heroMixer=new T.AnimationMixer(hero),heroClip=n=>heroMixer.clipAction(T.AnimationClip.findByName(heroDoc.animations,n)),heroIdle=heroClip('Idle'),heroWalk=heroClip('Walk'),heroRun=heroClip('Run');for(const a of [heroIdle,heroWalk,heroRun])a.play();heroWalk.timeScale=heroRun.timeScale=0;heroWalk.setEffectiveWeight(0);heroRun.setEffectiveWeight(0);
const heroLife=idleLife(heroMixer,heroDoc,heroIdle,6);let heroMode='Idle',heroPace=0,heroMove=0,heroPhase=0,heroHeading=Math.PI/2-player.yaw,heroYaw=player.yaw;
const worldParcel=parcel;worldParcel.position.set(0,1.055,.33);worldParcel.rotation.set(0,0,0);worldParcel.scale.setScalar(1);worldParcel.visible=false;hero.add(worldParcel);
// Physical order slip for Alain’s recovery job: a tiny folded document, not another box or HUD icon.
const emergencySlip=new T.Group();const folder=new T.Mesh(new T.BoxGeometry(.222,.018,.158),cardboard),paper=new T.Mesh(new T.BoxGeometry(.207,.005,.144),parcelWhite);paper.position.y=.0115;emergencySlip.add(folder,paper);
const ink=paint(0x5b625e),heading=paint(0x9b622f);for(const [width,x,z,mat] of [[.155,0,-.045,heading],[.142,-.006,-.015,ink],[.158,.002,.006,ink],[.095,-.031,.029,ink]]){const line=new T.Mesh(new T.BoxGeometry(width,.001,.005),mat);line.position.set(x,.0147,z);emergencySlip.add(line);}
emergencySlip.position.set(0,1.055,.30);emergencySlip.visible=false;hero.add(emergencySlip);
const heroShadow=new T.Mesh(new T.PlaneGeometry(.7,.57),contactMat);heroShadow.rotation.x=-Math.PI/2;scene.add(heroShadow);heroShadow.visible=false;
function updateHero(dt,dx,dz){
 // The player remains in the world while a panel or pause is open; only the animation clock stops.
 const visible=started&&!introPlaying&&!bridge?.readBike()?.riding;hero.visible=visible;heroShadow.visible=visible;
 const slip=visible&&bridge?.readBike()?.emergencyJob==='carrying',carrying=visible&&carry()&&!slip,carryChanged=worldParcel.visible!==carrying||emergencySlip.visible!==slip;worldParcel.visible=carrying;emergencySlip.visible=slip;if(!visible)return;
 const ground=player.z<3.12||player.z>12.85?.16:0;hero.position.set(player.x,ground,player.z);const step=Math.hypot(dx,dz);
 // Standing still, the hero follows the view; moving, they turn towards where they actually go.
 if(player.yaw!==heroYaw){heroYaw=player.yaw;if(step<.0005)heroHeading=Math.PI/2-player.yaw;}
 if(dt>0&&step>.0005){const turn=Math.atan2(dx,dz)-heroHeading;heroHeading+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*12);}
 hero.rotation.y=heroHeading;hero.updateMatrixWorld(true);heroShadow.position.set(player.x,ground+.009,player.z);
 if(dt>0){const speed=step/dt,ease=Math.min(1,dt*14);
  // Actual movement (keyboard, touch, or pad), not pressed keys, drives the walk/run mix.
  heroMove+=((speed>.05?1:0)-heroMove)*ease;if(speed>.05)heroPace+=(speed-heroPace)*ease;if(heroMove<.001)heroMove=0;if(heroMove>.999)heroMove=1;
  const run=T.MathUtils.clamp((heroPace-STRIDE.walk.speed)/(STRIDE.run.speed-STRIDE.walk.speed),0,1),cycle=T.MathUtils.lerp(STRIDE.walk.speed*STRIDE.walk.dur,STRIDE.run.speed*STRIDE.run.dur,run);
  if(speed>.05)heroPhase=(heroPhase+speed*dt/cycle)%1;else if(!heroMove)heroPhase=0;
  heroWalk.time=heroPhase*STRIDE.walk.dur;heroRun.time=((heroPhase+STRIDE.run.offset)%1)*STRIDE.run.dur;heroWalk.setEffectiveWeight(heroMove*(1-run));heroRun.setEffectiveWeight(heroMove*run);heroLife(dt,1-heroMove);
  heroMode=speed<=.05?'Idle':speed>2.65?'Run':'Walk';heroMixer.update(dt);
 }else if(carryChanged)heroMixer.update(0);else return;
 hero.updateMatrixWorld(true);
 if(carrying||slip){fragileLabel.visible=day.order==='fragile';parcelLabel.visible=day.order!=='fragile';const prop=slip?emergencySlip:worldParcel;
  for(const n of ['l','r']){const hand=hero.getObjectByName('hand_'+n),mid=hero.getObjectByName('middle_01_'+n),sign=n==='l'?1:-1;const target=prop.localToWorld(new T.Vector3(sign*(slip ? .11 : .16),slip ? -.006 : -.01,-.015)),wrist=prop.localToWorld(new T.Vector3(sign*(slip ? .17 : .23),-.025,slip ? -.065 : -.09));if(slip){const handLength=mid.getWorldPosition(new T.Vector3()).distanceTo(hand.getWorldPosition(new T.Vector3()));wrist.copy(target.clone().add(wrist.clone().sub(target).normalize().multiplyScalar(handLength)));}heroIK(hero,'upperarm_'+n,'lowerarm_'+n,'hand_'+n,wrist,new T.Vector3(sign*.6,-1,-.4).applyQuaternion(hero.quaternion));aimHero(hand,mid,target);}}

}

const culling={parts:0,triangles:0,objects:0};
function partitionMesh(obj,cell=6){
 const g=obj.geometry;const idx=g.index;const pos=g.attributes.position;
 if(!idx||!pos||idx.count<30000||obj.isInstancedMesh||obj.isSkinnedMesh||Array.isArray(obj.material)||!obj.parent)return;
 if(obj.material?.transparent||obj.material?.transmission>0||obj.material?.name?.startsWith('Burkea'))return;
 const blocks=new Map(),tmp=new T.Vector3(),world=new T.Vector3(),c=new T.Vector3();
 for(let i=0;i<idx.count;i+=3){const ia=idx.getX(i),ib=idx.getX(i+1),ic=idx.getX(i+2);c.set(0,0,0);for(const n of [ia,ib,ic]){tmp.fromBufferAttribute(pos,n);c.add(tmp);}c.multiplyScalar(1/3);world.copy(c).applyMatrix4(obj.matrixWorld);const key=Math.floor(world.x/cell)+','+Math.floor(world.z/cell);let b=blocks.get(key);if(!b)blocks.set(key,b={indices:[],bounds:new T.Box3()});b.indices.push(ia,ib,ic);for(const n of [ia,ib,ic])b.bounds.expandByPoint(tmp.fromBufferAttribute(pos,n));}
 if(blocks.size<2)return;const parent=obj.parent,old=obj.geometry;for(const b of blocks.values()){const q=new T.BufferGeometry();for(const [k,a] of Object.entries(old.attributes))q.setAttribute(k,a);q.setIndex(new T.BufferAttribute(new idx.array.constructor(b.indices),1));q.boundingBox=b.bounds;q.boundingSphere=b.bounds.getBoundingSphere(new T.Sphere());const m=new T.Mesh(q,obj.material);m.name=obj.name;m.position.copy(obj.position);m.quaternion.copy(obj.quaternion);m.scale.copy(obj.scale);m.castShadow=obj.castShadow;m.receiveShadow=obj.receiveShadow;m.matrixAutoUpdate=false;m.updateMatrix();parent.add(m);culling.parts++;}parent.remove(obj);culling.objects++;culling.triangles+=idx.count/3;
}
if(optimized&&params.has('spatial-cull')){scene.updateMatrixWorld(true);for(const root of [near,far]){const toSplit=[];root.traverse(o=>{if(o.isMesh)toSplit.push(o);});for(const o of toSplit)partitionMesh(o);}scene.updateMatrixWorld(true);}
// Diagnostic tree-only spatial clusters. Exact shared vertex attributes and original triangle indices.
// Transparent leaves remain untouched: splitting alpha BLEND geometry changes sort order.
metrics.treeCluster={enabled:params.has('tree-cluster'),meshes:0,parts:0,uniqueGeometries:0,triangles:0};
if(metrics.treeCluster.enabled){const cache=new Map(),targets=[];scene.updateMatrixWorld(true);scene.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&!o.isSkinnedMesh&&!o.material?.transparent&&!Array.isArray(o.material)&&o.material?.name?.startsWith('Burkea')&&o.geometry.index&&o.geometry.index.count>9000)targets.push(o);});for(const o of targets){const g=o.geometry,idx=g.index,pos=g.attributes.position;let parts=cache.get(g);if(!parts){const buckets=new Map(),p=new T.Vector3(),v=new T.Vector3();for(let i=0;i<idx.count;i+=3){const ia=idx.getX(i),ib=idx.getX(i+1),ic=idx.getX(i+2);p.set(0,0,0);for(const n of [ia,ib,ic])p.add(v.fromBufferAttribute(pos,n));p.multiplyScalar(1/3);const key=[p.x,p.y,p.z].map(q=>Math.floor(q/3.25)).join(',');let bucket=buckets.get(key);if(!bucket)buckets.set(key,bucket={indices:[],bounds:new T.Box3()});bucket.indices.push(ia,ib,ic);for(const n of [ia,ib,ic])bucket.bounds.expandByPoint(v.fromBufferAttribute(pos,n));}parts=[];for(const b of buckets.values()){const q=new T.BufferGeometry();for(const [k,a] of Object.entries(g.attributes))q.setAttribute(k,a);q.setIndex(new T.BufferAttribute(new idx.array.constructor(b.indices),1));q.boundingBox=b.bounds;q.boundingSphere=b.bounds.getBoundingSphere(new T.Sphere());parts.push(q);}if(parts.reduce((a,b)=>a+b.index.count,0)!==idx.count)throw Error('tree cluster geometry loss');cache.set(g,parts);metrics.treeCluster.uniqueGeometries++;}if(parts.length<2)continue;const parent=o.parent;for(const [i,q] of parts.entries()){const m=new T.Mesh(q,o.material);m.name=o.name+' cluster '+i;m.matrix.copy(o.matrix);m.matrixAutoUpdate=false;m.castShadow=o.castShadow;m.receiveShadow=o.receiveShadow;m.visible=o.visible;parent.add(m);}parent.remove(o);metrics.treeCluster.parts+=parts.length;metrics.treeCluster.meshes++;metrics.treeCluster.triangles+=idx.count/3;}scene.updateMatrixWorld(true);}
metrics.culling=culling;const texSet=new Set();scene.traverse(o=>{if(o.isMesh){for(const m of Array.isArray(o.material)?o.material:[o.material])for(const v of Object.values(m))if(v?.isTexture)texSet.add(v);}});let compressed=0,uncompressed=0;for(const t of texSet){if(t.isCompressedTexture){compressed+=t.mipmaps.reduce((s,m)=>s+(m.data?.byteLength||0),0);}else if(t.image?.width&&t.image?.height){uncompressed+=Math.ceil(t.image.width*t.image.height*4*(t.generateMipmaps?4/3:1));}}metrics.materialTextureBytes={compressed,uncompressedEstimated:uncompressed,unique:texSet.size};

function applyPerfMode(mode){perfMode=mode;metrics.perfMode=mode;scene.updateMatrix();scene.updateMatrixWorld(true);scene.matrixAutoUpdate=mode!=='candidate';for(const v of storyPeople){const visible=mode!=='hide-story';v.root.visible=visible;v.shadow.visible=visible;}}
function tickActor(v,dt){const t=performance.now();const due=perfMode!=='candidate'||!perfFrustumValid||Math.hypot(v.root.position.x-camera.position.x,v.root.position.z-camera.position.z)<6;perfSphere.center.set(v.root.position.x,v.root.position.y+.9,v.root.position.z);if(due||perfFrustum.intersectsSphere(perfSphere)){v.life?.(dt+(v.pendingAnimation||0),1);v.mix.update(dt+(v.pendingAnimation||0));v.pendingAnimation=0;actorFrame.active++;}else{v.pendingAnimation=(v.pendingAnimation||0)+dt;actorFrame.skipped++;}actorFrame.ms+=performance.now()-t;}
function updatePerfFrustum(){camera.updateMatrixWorld();perfMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);perfFrustum.setFromProjectionMatrix(perfMatrix);perfFrustumValid=true;}
const transmissionItems=[];for(const root of [near,far])root.traverse(o=>{if(o.isMesh&&!Array.isArray(o.material)&&o.material.transmission>0.001){const original=o.material,fast=original.clone();fast.transmission=0;fast.thickness=0;fast.roughness=Math.max(.31,original.roughness);fast.name=original.name+' • transmission LOD';transmissionItems.push({o,original,fast});}});metrics.transmissionMeshes=transmissionItems.length;let optical='full';function opticalLOD(){const dx=2.65-player.x,dz=1.55-player.z,d=Math.hypot(dx,dz);const facing=(dx*Math.cos(player.yaw)+dz*Math.sin(player.yaw))/Math.max(.001,d);const next=d<2.1&&facing>.35?'full':'fast';if(optical===next)return;optical=next;for(const item of transmissionItems)item.o.material=next==='full'?item.original:item.fast;}
if(optimized){const moving=new Set([hero,heroShadow,...traffic.map(v=>v.wrap),...traffic.map(v=>v.shadow),...people.map(v=>v.root),...people.map(v=>v.shadow),...storyPeople.map(v=>v.root),...storyPeople.map(v=>v.shadow)]);function freeze(o){if(moving.has(o)||o.isLight||o.isCamera)return;if(o.matrixAutoUpdate)o.updateMatrix();o.matrixAutoUpdate=false;for(const c of o.children)freeze(c);}for(const o of scene.children)freeze(o);}
applyPerfMode(perfMode);let lod='near',last=0,measuring=null,queries=[],latest={};let firstRenderAt=0;const tmp=new T.Vector3();function poll(){if(!timer)return;const dis=gl.getParameter(timer.GPU_DISJOINT_EXT);for(let i=queries.length-1;i>=0;i--){const a=queries[i];if(gl.getQueryParameter(a.q,gl.QUERY_RESULT_AVAILABLE)){if(!dis&&a.m)a.m.gpu.push(gl.getQueryParameter(a.q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(a.q);queries.splice(i,1);}}}
function hudText(el,value,html=false){const key=html?'innerHTML':'textContent';if(perfMode==='candidate'&&el.dataset.hudValue===value)return;el[key]=value;el.dataset.hudValue=value;metrics.hudWrites++;}
// The actual scenery is filmed in-engine. The player's physical position stays at the saved start.
const shots=[
 {start:0,end:5.8,a:[34,8.5,12],b:[27,5.9,10.8],ta:[12,1.8,5.7],tb:[8,1.65,5.4]},
 {start:5.8,end:11.5,a:[13.8,3.8,10.1],b:[7.4,2.7,9.5],ta:[1,1.6,4.7],tb:[-1,1.55,4.9]},
 {start:11.5,end:17.2,a:[6.5,2.3,4.8],b:[3.8,1.85,3.1],ta:[2.55,1.25,1.28],tb:[2.55,1.4,1.28]},
 {start:17.2,end:23.1,a:[13.8,2.9,9.5],b:[17.2,2.45,8.6],ta:[20.5,1.35,6.75],tb:[25,1.4,6.75]},
 {start:23.1,end:29.5,a:[1.15,3.4,3.7],b:[-.65,1.85,2.22],ta:[2.55,1.35,1.28],tb:[1.8,1.79,2.22]}
];
function cinematicCamera(){const shot=shots.find(x=>introTime<x.end)||shots.at(-1),q=T.MathUtils.clamp((introTime-shot.start)/(shot.end-shot.start),0,1),u=q*q*(3-2*q);const lerp=(a,b)=>new T.Vector3(...a).lerp(new T.Vector3(...b),u);camera.position.copy(lerp(shot.a,shot.b));const look=lerp(shot.ta,shot.tb);camera.lookAt(look);metrics.introShot=shots.indexOf(shot)+1;metrics.introTime=introTime;}
function cameraUpdate(){
 if(introPlaying){cinematicCamera();return;}
 const bikeState=bridge?.readBike(),riding=!!bikeState?.riding,p=riding?bikeState.bike:player;
 const ground=riding?0:(p.z<3.12||p.z>12.85?.16:0),dir=new T.Vector3(Math.cos(p.yaw),0,Math.sin(p.yaw)),right=new T.Vector3(-dir.z,0,dir.x);
 const aboard=riding&&bikeState.course==='aboard',start={x:p.x,y:ground+(riding?1.55:1.42),z:p.z},back=riding?4.2:2.8;
 const follow=new T.Vector3(p.x,ground+(riding?2.8:2.35+.024*Math.sin(player.walkPhase)),p.z).addScaledVector(dir,-back).addScaledVector(right,riding?(aboard?1.05:.75):.45);
 const alternatives=[1,-1].map(side=>new T.Vector3(p.x,follow.y,p.z).addScaledVector(dir,-back*.32).addScaledVector(right,side*back*.82));
 const cam=cameraPlacement(start,follow,colliders,bounds,{ignoreId:riding?'moto-joueur':null,minArm:riding?1.1:.78,elevatedY:ground+(riding?2.9:2.58),alternates:alternatives});
 camera.position.set(cam.x,cam.y,cam.z);
 if(riding){camera.lookAt(p.x+dir.x*(aboard?1.8:2.15),1.12,p.z+dir.z*(aboard?1.8:2.15));return;}
 // In a conversation, frame the interlocutor and keep the hero in view instead of jumping to first-person.
 if(modal.open&&conversationTarget){const v=conversationTarget;camera.lookAt((p.x+v.x)*.5,ground+1.36,(p.z+v.z)*.5);return;}
 camera.lookAt(p.x+dir.x*1.6,ground+1.45+player.pitch*2,p.z+dir.z*1.6);
}
function loop(t){requestAnimationFrame(loop);if(!bridge)return;syncDay();updateBike();poll();const real=last?t-last:16.7,dt=Math.min(.10,real/1000);last=t;const frameStart=performance.now();actorFrame={active:0,skipped:0,ms:0};if(perfPath){const f=Math.min(1,(t-perfPath.start)/perfPath.duration);player.x=-.65+f*10.65;player.z=2.55;player.yaw=0;player.pitch=-.025;if(f>=1)perfPath=null;}const movedFrom=player.distance,heroFromX=player.x,heroFromZ=player.z;const pad=padInput(dt);if(player.running){if(bridge.readBike()?.riding){
  const prev=bridge.readBike();const gp=Array.from(navigator.getGamepads?.()||[]).find(Boolean)||null;const next=bridge.drive([...keys],{steer:touchMove.x,throttle:Math.max(Number(throttleTouch),touchMove.y),brake:Math.max(Number(brakeTouch),-touchMove.y)},gp,dt,actualTerrain());if(next){player.distance+=Math.max(0,next.bike.distance-prev.bike.distance);if(next.bike.contacts>prev.bike.contacts&&(next.bike.collision?.startsWith('benskineur-')||next.bike.collision?.startsWith('taxi'))){const clip=bridge.roadIncident({id:'player-hit-'+next.bike.contacts,actorId:next.bike.collision,actorKind:next.bike.collision.startsWith('taxi')?'taximan':'benskineur',type:'collision',impact:true},sim.time);const v=traffic.find(t=>t.id===next.bike.collision);if(clip&&v)audio.speak(clip,{x:v.x,y:1.55,z:v.z});}updateBike();}
 }else{if(keys.has('arrowleft'))player.yaw-=dt*1.85;if(keys.has('arrowright'))player.yaw+=dt*1.85;if(keys.has('arrowup'))player.pitch=Math.min(.4,player.pitch+dt*.75);if(keys.has('arrowdown'))player.pitch=Math.max(-.5,player.pitch-dt*.75);let f=(keys.has('w')||keys.has('z')?1:0)-(keys.has('s')?1:0)+touchMove.y+pad[1],s=(keys.has('d')?1:0)-(keys.has('a')||keys.has('q')?1:0)+touchMove.x+pad[0];const l=Math.hypot(f,s);if(l){f/=Math.max(1,l);s/=Math.max(1,l);const run=keys.has('shift')||touchRun||pad[2];let speed=run?3.5:2.35;const pothole=roadHoles.some(h=>Math.hypot((player.x-h.x)/h.rx,(player.z-h.z)/h.rz)<1);if(pothole)speed*=.55;move((f*Math.cos(player.yaw)-s*Math.sin(player.yaw))*speed*dt,(f*Math.sin(player.yaw)+s*Math.cos(player.yaw))*speed*dt);const moved=player.distance-movedFrom;player.walkPhase+=moved*4.5;if(carry()&&day.order==='fragile'&&day.condition>0&&moved>0&&(run||pothole)){accumulateDamage(moved*(pothole?21:8));}}}trafficTick(dt);peopleTick(dt);}else if(introPlaying){trafficTick(dt);peopleTick(dt);}if(player.running&&visuals){if(waiting?.visible)visuals.waitingMix?.update(dt);if(waitingSecond?.visible)visuals.waitingSecondMix?.update(dt);}if(conversationTarget&&modal.open){const v=conversationTarget,desired=Math.atan2(v.z-player.z,v.x-player.x),d= Math.atan2(Math.sin(desired-player.yaw),Math.cos(desired-player.yaw));player.yaw+=d*Math.min(1,dt*8);const pitch=Math.atan2((v.y??1.32)-(1.85),Math.max(.35,Math.hypot(v.x-player.x,v.z-player.z)));player.pitch+=(pitch-player.pitch)*Math.min(1,dt*8);}if(player.running||modal.open&&conversationTarget||introPlaying){for(const v of storyPeople){if(!v.root.visible)continue;tickActor(v,dt);if(modal.open&&conversationTarget===v){const desired=Math.atan2(player.x-v.x,player.z-v.z),d=Math.atan2(Math.sin(desired-v.root.rotation.y),Math.cos(desired-v.root.rotation.y));v.root.rotation.y+=d*Math.min(1,dt*6);}}}if(perfAnimate){for(const v of people)tickActor(v,dt);for(const v of storyPeople)tickActor(v,dt);}updateHero(player.running?dt:0,player.x-heroFromX,player.z-heroFromZ);cameraUpdate();updateTrafficLod();updatePerfFrustum();opticalLOD();if(player.running||introPlaying){const b=bridge.readBike();audio.update(player,traffic,b?.riding?0:player.distance-movedFrom,camera);audio.updateBike?.(b?.riding===true,b?.bike.speed||0);}
 const d=introPlaying?Math.hypot(camera.position.x-6.7,camera.position.z):Math.hypot(player.x-6.7,player.z);if(lod==='near'&&(d>=22||(player.x>11.8 && Math.cos(player.yaw)>.6))){lod='far';near.visible=false;far.visible=true;renderer.shadowMap.needsUpdate=true;}else if(lod==='far'&&d<=18&&!(player.x>10.9&&Math.cos(player.yaw)>.4)){lod='near';near.visible=true;far.visible=false;renderer.shadowMap.needsUpdate=true;}
 const o=currentTarget();const el=$('#marker');el.hidden=true;
 if(player.running&&o){tmp.set(o.x,2.18,o.z);tmp.project(camera);if(tmp.z>=-1&&tmp.z<=1&&Math.abs(tmp.x)<.96&&Math.abs(tmp.y)<.9){el.hidden=false;el.style.left=(tmp.x*.5+.5)*innerWidth+'px';el.style.top=(-tmp.y*.5+.5)*innerHeight+'px';hudText(el,Math.ceil(dist(o))+' m');}}
 const staticOverlay=!player.running&&!introPlaying&&!conversationTarget&&!perfAnimate&&!perfPath;if(perfMode==='candidate'&&!perfProfiling&&staticOverlay&&!measuring&&firstRenderAt&&lastRenderToken===renderToken&&!renderer.shadowMap.needsUpdate){metrics.idleSkipped++;return;}let q;if(measuring&&timer&&queries.length<18){q=gl.createQuery();gl.beginQuery(timer.TIME_ELAPSED_EXT,q);}const renderStart=performance.now();renderer.render(scene,camera);metrics.renderedFrames++;lastRenderToken=renderToken;if(!firstRenderAt){firstRenderAt=performance.now();metrics.firstRenderMs=firstRenderAt-moduleStart;}if(metrics.firstFrames.length<100)metrics.firstFrames.push({frameMs:+real.toFixed(2),cpuMs:+(performance.now()-frameStart).toFixed(2),submitMs:+(performance.now()-renderStart).toFixed(2),calls:renderer.info.render.calls,tris:renderer.info.render.triangles});if(q){gl.endQuery(timer.TIME_ELAPSED_EXT);queries.push({q,m:measuring});}
 latest={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textures:renderer.info.memory.textures};if(measuring){measuring.times.push(real);measuring.calls.push(latest.calls);measuring.tris.push(latest.triangles);measuring.distance+=player.distance-movedFrom;measuring.cpu.push(performance.now()-frameStart);measuring.submit.push(performance.now()-renderStart);measuring.actorMs.push(actorFrame.ms);measuring.actorActive.push(actorFrame.active);measuring.actorSkipped.push(actorFrame.skipped);}
}
function summary(a){if(!a.length)return null;const v=[...a].sort((a,b)=>a-b);return {n:a.length,mean:+(a.reduce((s,n)=>s+n,0)/a.length).toFixed(2),median:+v[Math.floor(v.length/2)].toFixed(2),p95:+v[Math.floor((v.length-1)*.95)].toFixed(2)};}
function beginMeasure(){measuring={start:performance.now(),times:[],gpu:[],calls:[],tris:[],cpu:[],submit:[],actorMs:[],actorActive:[],actorSkipped:[],distance:0};}function endMeasure(){const m=measuring;measuring=null;return {fps:+(m.times.length/((performance.now()-m.start)/1000)).toFixed(2),frameMs:summary(m.times),gpuMs:summary(m.gpu),cpuMs:summary(m.cpu),submitMs:summary(m.submit),calls:summary(m.calls),triangles:summary(m.tris),actorMs:summary(m.actorMs),actorActive:summary(m.actorActive),actorSkipped:summary(m.actorSkipped),gaps:{gt33:m.times.filter(v=>v>33.34).length,gt50:m.times.filter(v=>v>50).length,gt100:m.times.filter(v=>v>100).length,max:Math.max(...m.times)},distanceM:+m.distance.toFixed(3),renderer:metrics.gpu.renderer};}
// Read-only test inspection; test runs normal keyboard input and pointerless arrows.
window.akwaScene={
 configure(callbacks){bridge=callbacks;buildRoadHoles(bridge.roadHoles?.());syncDay();checkpoint();if(bridge.readBike()){if(!bridge.resumeBike(actualTerrain()))bridge.error('Le point de reprise moto est occupé.');updateBike();}cameraUpdate();started=true;renderToken++;},
 active(running,muted,volume,night,voiceVolume=90,musicVolume=70){
   const exposure=night?.48:1.09;if(renderer.toneMappingExposure!==exposure){renderer.toneMappingExposure=exposure;sun.intensity=night?.18:3.55;hemi.intensity=night?.34:.58;scene.backgroundIntensity=night?.22:.9;renderToken++;renderer.shadowMap.needsUpdate=true;}
   if(player.running&&!running){flushDamage();clearInputs();if(document.pointerLockElement)document.exitPointerLock();audio.ctx?.suspend().catch(()=>{});}
   if(!player.running&&running){renderToken++;conversationTarget=null;modal.open=false;}
   player.running=running;audio.levels(muted,volume,voiceVolume,musicVolume,night);
 },
 reset(){damagePending=0;conversationTarget=null;modal.open=false;syncDay();checkpoint();updateBike();player.distance=0;player.hits={};clearInputs();renderToken++;},
 diagnosticTrafficLod(enabled){trafficLodEnabled=!!enabled;if(enabled&&!trafficLodReady&&moto)loadTrafficLod().catch(e=>{trafficLodError=String(e);});updateTrafficLod();renderToken++;},sampleStart:beginMeasure,sampleEnd:endMeasure,
 intro(value){introPlaying=Number.isFinite(value);introTime=introPlaying?value:0;renderToken++;if(!introPlaying)cameraUpdate();}, key:keyboard,gesture,terrain:actualTerrain,setWalker,throttle(pressed){throttleTouch=pressed;if(pressed)gesture();},brake(pressed){brakeTouch=pressed;},
 stick(x,y){if(player.running){touchMove={x,y:-y};gesture();}},
 canInteract(){syncDay();flushDamage();const o=objectives[day.stage];return !!(player.running&&o&&dist(o)<=2.05);},
 focus(){const o=objectives[day.stage];if(!o)return;conversationTarget=o.actor?actors[o.actor]:o;modal.open=true;renderToken++;},
 position(){const o=day&&currentTarget();return {motoReady:!!(moto&&visuals),x:player.x,z:player.z,yaw:player.yaw,distance:o?dist(o):0,target:o?{x:o.x,z:o.z}:null,stage:day?.stage??0,moved:player.distance,hits:{...player.hits},blocked:blocks(player.x,player.z),running:player.running};},
 evidence(){const bikeState=bridge?.readBike(),riding=!!bikeState?.riding,p=riding?bikeState.bike:player,ground=riding?0:(p.z<3.12||p.z>12.85?.16:0),cameraStart={x:p.x,y:ground+(riding?1.55:1.42),z:p.z};const prop=emergencySlip.visible?emergencySlip:worldParcel.visible?worldParcel:null;const carryHands=prop?Object.fromEntries(['l','r'].map(n=>{const sign=n==='l'?1:-1,target=prop.localToWorld(new T.Vector3(sign*(emergencySlip.visible?.11:.16),emergencySlip.visible?-.006:-.01,-.015)),mid=hero.getObjectByName('middle_01_'+n);return [n,mid.getWorldPosition(new T.Vector3()).distanceTo(target)];})):null;const gripHands=visuals&&visuals.driver.visible?Object.fromEntries([['L','l'],['R','r']].map(([side,n])=>[n,visuals.driver.getObjectByName('middle_01_'+n).getWorldPosition(new T.Vector3()).distanceTo(moto.getObjectByName('handle_grip_'+side).getWorldPosition(new T.Vector3()))])):null;const thigh=hero.getObjectByName('thigh_l');const characters={hero:{visible:hero.visible,mode:heroMode,colis:worldParcel.visible,bon:emergencySlip.visible,carryHands,thigh:thigh?.quaternion.toArray()},pilotGrips:gripHands,client:visuals?.clientKey??null,camera:{position:camera.position.toArray(),arm:Math.hypot(camera.position.x-p.x,camera.position.z-p.z),horizontalClearance:cameraFraction(cameraStart,camera.position,colliders,bounds,{ignoreId:riding?'moto-joueur':null}),riding}};return {characters,metrics,latest,gpu:metrics.gpu,audio:audio.state(),cinematic:{active:introPlaying,time:introTime,shot:metrics.introShot,camera:camera.position.toArray()},errors,colliders:colliders.length,labels:labelCount,bike:bridge?.readBike(),traffic:traffic.map(v=>({id:v.id,kind:v.kind,x:v.x,z:v.z,speed:v.speed,stops:v.stops,hold:v.holdPlayer,lod:v.lowActive?'far':'near'})),rig:visuals?{steering:visuals.steering.quaternion.toArray(),front:visuals.front.quaternion.toArray(),rear:visuals.rear.quaternion.toArray(),driver:visuals.driver.visible,passenger:visuals.passenger.visible||visuals.passengerSecond.visible,passengerSecond:visuals.passengerSecond.visible}:null};}
};
window.addEventListener('resize',()=>{renderToken++;renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();});
metrics.labels=labelCount;metrics.colliders=colliders.length;metrics.readyMs=performance.now()-moduleStart;renderer.shadowMap.needsUpdate=true;requestAnimationFrame(loop);
}catch(e){errors.push(String(e?.stack||e));console.error(e);window.akwaSceneError=String(e?.message||e);}
