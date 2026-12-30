import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, Mesh, BoxGeometry, MeshStandardMaterial } from 'three';
import { HERO_BUILDINGS, replaceHeroBuildings } from '../game/heroStreet.ts';
const glb=(path)=>{
  const bytes=readFileSync(new URL(path,import.meta.url));
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  return {bytes,json:JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString())};
};
function bounds(d,m){
  const p=m.primitives.map(p=>d.accessors[p.attributes.POSITION]);
  return [0,1,2].flatMap(i=>[Math.min(...p.map(a=>a.min[i])),Math.max(...p.map(a=>a.max[i]))]);
}
test('les neuf bâtiments gardent leur empreinte et hauteur à 3cm près',()=>{
  const a=glb('../../blender/exports/AKWA_PREVIEW.glb').json;
  const {bytes,json:b}=glb('../public/art/hero-street.glb');
  assert.deepEqual(b.meshes.map(m=>m.name).sort(),[...HERO_BUILDINGS].sort());
  const old=new Map(a.meshes.map(m=>[m.name,m]));
  let triangles=0;
  for(const m of b.meshes){
    const from=bounds(a,old.get(m.name)),to=bounds(b,m);
    from.forEach((v,i)=>assert.ok(Math.abs(v-to[i])<.03,m.name+' bounds'));
    const n0=a.nodes.find(o=>o.name===m.name), n1=b.nodes.find(o=>o.name===m.name);
    for(const key of ['osm_id','levels','height_m','footprint_provenance'])assert.equal(n0.extras[key],n1.extras[key]);
    triangles+=m.primitives.reduce((n,p)=>n+b.accessors[p.indices].count/3,0);
  }
  assert.ok(triangles<125000);assert.ok(bytes.length<1.6*1024*1024);
  assert.ok(b.images.length===1);
});
test('les trois personnages spécifiques gardent les trois animations et un squelette; budget de 2 Mo',()=>{
  let total=0;
  for(const [role,attachment] of [['joueur','sac_dos'],['eau','tablier_eau'],['plantain','tablier_plantain']]){
    const {bytes,json}=glb('../public/art/char-street-'+role+'.glb');total+=bytes.length;
    assert.deepEqual(json.animations.map(a=>a.name).sort(),['idle','run','walk']);
    assert.ok(json.skins.length===1);
    assert.ok(json.meshes.some(m=>m.name===attachment));
  }
  assert.ok(total<2*1024*1024);
});
test('le remplacement est atomique, conserve les autres objets et partage les matériaux compatibles',()=>{
  const root=new Group(),alternate=new Group(),mat=new MeshStandardMaterial();mat.name='MAT_wall';
  for(const name of HERO_BUILDINGS){const obj=new Group();obj.name=name;obj.add(new Mesh(new BoxGeometry(),mat));root.add(obj);}
  const rest=new Group();rest.name='CHR_original';root.add(rest);
  const oldChildren=[...root.children];
  assert.equal(replaceHeroBuildings(root,{scene:alternate}),false);assert.deepEqual(root.children,oldChildren);
  for(const name of HERO_BUILDINGS){const obj=new Group();obj.name=name;const copy=mat.clone();obj.add(new Mesh(new BoxGeometry(),copy));alternate.add(obj);}
  assert.equal(replaceHeroBuildings(root,{scene:alternate}),true);
  assert.ok(root.children.includes(rest));assert.equal(root.children.length,10);
  for(const name of HERO_BUILDINGS)assert.equal(root.getObjectByName(name).children[0].material,mat);
});
