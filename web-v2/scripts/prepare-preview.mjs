import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
const config='street-preview/media-availability.json';
const safePath = rel => typeof rel==='string' && !path.isAbsolute(rel) && !rel.includes('\\') && path.posix.normalize(rel)===rel && !rel.startsWith('../') && rel!=='.' && rel!=='..';
const textOK = v => typeof v==='string' && v.trim().length>0;
async function readJson(file){return JSON.parse(await fs.readFile(file,'utf8'));}
async function scan(dir,root=dir){const files=[];for(const e of await fs.readdir(dir,{withFileTypes:true})){const full=path.join(dir,e.name);if(e.isSymbolicLink())throw Error('Symlink forbidden in public: '+path.relative(root,full));if(e.isDirectory())files.push(...await scan(full,root));else if(e.isFile())files.push(path.relative(root,full).split(path.sep).join('/'));else throw Error('Unsupported public file: '+path.relative(root,full));}return files;}
async function verifyFile(root,e){const file=path.join(root,e.path),s=await fs.lstat(file);if(!s.isFile()||s.size!==e.bytes)throw Error('Wrong file size: '+e.path);const h=crypto.createHash('sha256');const b=await fs.readFile(file);h.update(b);if(h.digest('hex')!==e.sha256)throw Error('Wrong file hash: '+e.path);}
function records(manifest,audio){if(manifest.version!==1||audio.version!==1||!Array.isArray(manifest.sourceFiles)||!Array.isArray(manifest.assets)||!Array.isArray(manifest.localOnly)||!Array.isArray(manifest.repositoryAudio)||!Array.isArray(audio.assets))throw Error('Preview manifest invalid');const paths=[...manifest.sourceFiles,...manifest.assets.map(e=>e.path),...manifest.localOnly,...audio.assets.map(e=>e.path),config];if(paths.some(p=>!safePath(p))||new Set(paths).size!==paths.length)throw Error('Unsafe or duplicate manifest path');const repoPaths=manifest.repositoryAudio.map(e=>e.path);if(new Set(repoPaths).size!==repoPaths.length||manifest.repositoryAudio.some(e=>!audio.assets.some(a=>a.path===e.path)||!['CC0-1.0','MIT'].includes(e.redistribution)||!textOK(e.review)))throw Error('Missing/invalid Git redistribution clearance');return new Set(paths);}
const providerApproval=e=>e.status==='approved'&&textOK(e.license)&&textOK(e.source)&&textOK(e.author)&&textOK(e.review)&&(!(/ElevenLabs|TimGM6mb|FluidR3Mono/.test(e.author))||textOK(e.releaseEvidence));
export async function inspectPreview(root,manifest,audio,mode='preview'){
 if(!['preview','local-audition','release'].includes(mode))throw Error('Invalid preview mode');const allowed=records(manifest,audio),found=new Set(await scan(root));
 for(const rel of found)if(!allowed.has(rel))throw Error('Unknown public asset (review before adding): '+rel);
 for(const rel of manifest.sourceFiles)if(!found.has(rel))throw Error('Missing public source: '+rel);
 for(const e of manifest.assets){if(!textOK(e.license)||!textOK(e.source))throw Error('Unreviewed preview asset: '+e.path);if(!found.has(e.path))throw Error('Missing preview asset: '+e.path);await verifyFile(root,e);}
 const enabled=new Set(),pending=[],repoAudio=new Set(manifest.repositoryAudio.map(e=>e.path));
 // In-game release rights do not imply Git redistribution rights. Preview reads only the separate allowlist.
 for(const e of audio.assets){const approved=providerApproval(e),repo=repoAudio.has(e.path);if(!approved)pending.push(e.path);if(repo&&!approved)throw Error('Repository audio lacks in-game approval: '+e.path);
  if(repo||mode==='release'){if(!approved)continue;if(!found.has(e.path))throw Error('Missing approved audio: '+e.path);await verifyFile(root,e);enabled.add(e.path);}
  else if(mode==='local-audition'&&found.has(e.path)){await verifyFile(root,e);enabled.add(e.path);}}

 if(mode==='release'&&pending.length)throw Error('AUDIO RELEASE BLOCKED: rights not approved for '+pending.length+' asset(s).');
 const narration=enabled.has('street-preview/assets/intro-local/narration.ogg');
 const music=['makossa-original','mbole-original'].every(n=>enabled.has('street-preview/assets/audio/'+n+'.ogg'));
 const voicePaths=[...enabled].filter(p=>p.startsWith('street-preview/assets/voices-local/')).map(p=>'./'+p.slice('street-preview/'.length));
 return {version:1,mode,narration,music,voicePaths};
}
export async function cleanPreviewOutput(root,manifest,audio,mode){
 records(manifest,audio);if(!['preview','release'].includes(mode))throw Error('Refusing to clean unrecognized export mode');const media=await readJson(path.join(root,config));if(media.mode!==mode)throw Error('Export mode mismatch: rebuild explicitly');
 for(const rel of manifest.localOnly)await fs.rm(path.join(root,rel),{force:true});
 const repoAudio=new Set(manifest.repositoryAudio.map(e=>e.path)),included=e=>providerApproval(e)&&(mode==='release'||repoAudio.has(e.path));
 const active=new Set(audio.assets.filter(included).map(e=>e.path)),expectedVoices=[...active].filter(p=>p.startsWith('street-preview/assets/voices-local/')).map(p=>'./'+p.slice('street-preview/'.length));
 if(media.narration!==active.has('street-preview/assets/intro-local/narration.ogg')||media.music!==['makossa-original','mbole-original'].every(n=>active.has('street-preview/assets/audio/'+n+'.ogg'))||JSON.stringify(media.voicePaths)!==JSON.stringify(expectedVoices))throw Error('Export media availability does not match approved scope');
 if(mode==='preview')for(const e of audio.assets)if(!included(e))await fs.rm(path.join(root,e.path),{force:true});
 const publicStreet=new Set([...manifest.sourceFiles,...manifest.assets.map(e=>e.path),...audio.assets.filter(included).map(e=>e.path),config].filter(x=>x.startsWith('street-preview/')).map(x=>x.slice('street-preview/'.length)));
 const found=new Set(await scan(path.join(root,'street-preview')));for(const rel of found)if(!publicStreet.has(rel))throw Error('Unexpected published street file: '+rel);for(const rel of publicStreet)if(!found.has(rel))throw Error('Missing published street file: '+rel);
 for(const e of manifest.assets)await verifyFile(root,e);for(const e of audio.assets.filter(included))await verifyFile(root,e);
}
if(import.meta.url===pathToFileURL(path.resolve(process.argv[1]||'')).href){const folder=path.resolve(import.meta.dirname,'..');const root=path.join(folder,'public');const manifest=await readJson(path.join(import.meta.dirname,'preview-asset-manifest.json')),audio=await readJson(path.join(import.meta.dirname,'audio-release-manifest.json'));const mode=process.argv.includes('--release')?'release':process.argv.includes('--include-local')?'local-audition':'preview';try{const media=await inspectPreview(root,manifest,audio,mode);if(!process.argv.includes('--check-only'))await fs.writeFile(path.join(root,config),JSON.stringify(media,null,2)+'\n');console.log(JSON.stringify({mode,narration:media.narration,music:media.music,voiceCount:media.voicePaths.length,verifiedAssets:manifest.assets.length}));if(mode!=='release')console.warn('PREVIEW ONLY — no deployment; audio without repository redistribution clearance excluded from safe export.');}catch(e){console.error(e.message);process.exitCode=1;}}
