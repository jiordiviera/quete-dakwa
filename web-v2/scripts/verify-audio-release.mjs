import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
const audioExtensions = new Set(['.ogg','.mp3','.wav','.flac','.m4a','.opus','.aac','.aiff','.aif','.mid','.midi','.sf2','.sf3']);
const textOK = v => typeof v === 'string' && v.trim().length > 0;
export async function verifyAudioRelease(outRoot,manifestPath) {
  const root=path.resolve(outRoot), manifest=JSON.parse(await fs.readFile(manifestPath,'utf8'));
  if(manifest.version!==1||!Array.isArray(manifest.assets))throw Error('Missing/invalid audio release manifest');
  const entries=new Map();const issues=[];
  for(const entry of manifest.assets){
    const rel=entry.path;
    if(typeof rel!=='string'||path.isAbsolute(rel)||rel.includes('\\')||path.posix.normalize(rel)!==rel||rel.startsWith('../')||!audioExtensions.has(path.extname(rel).toLowerCase())||entries.has(rel))throw Error('Invalid/duplicate audio manifest path: '+rel);
    entries.set(rel,entry);
  }
  async function walk(dir){
    for(const entry of await fs.readdir(dir,{withFileTypes:true})){
      const p=path.join(dir,entry.name),rel=path.relative(root,p).split(path.sep).join('/');
      if(entry.isSymbolicLink()){issues.push('symlink not permitted: '+rel);continue;}
      if(entry.isDirectory()){await walk(p);continue;}
      if(!audioExtensions.has(path.extname(rel).toLowerCase()))continue;
      const rec=entries.get(rel);
      if(!rec){issues.push('unlisted audio: '+rel);continue;}
      entries.delete(rel);
      const b=await fs.readFile(p),sha=crypto.createHash('sha256').update(b).digest('hex');
      if(rec.sha256!==sha||rec.bytes!==b.length)issues.push('audio changed since rights review: '+rel);
      if(rec.status!=='approved'||!textOK(rec.license)||!textOK(rec.source)||!textOK(rec.author)||!textOK(rec.review))issues.push('rights not approved: '+rel);
      // All provider-specific rights approvals must include a private evidence pointer.
      if((rec.author.includes('ElevenLabs')||rec.author.includes('TimGM6mb'))&&!textOK(rec.releaseEvidence))issues.push('missing rights clearance reference: '+rel);
    }
  }
  await walk(root);
  for(const rel of entries.keys())issues.push('manifest file absent from export: '+rel);
  if(issues.length)throw Error('AUDIO RELEASE BLOCKED\n'+issues.map(x=>' - '+x).join('\n'));
  return {approved:manifest.assets.length};
}
if(import.meta.url===pathToFileURL(path.resolve(process.argv[1]||'')).href){
  const out=process.argv[2], manifest=process.argv[3]||path.join(path.dirname(fileURLToPath(import.meta.url)),'audio-release-manifest.json');
  if(!out)throw Error('Usage: node verify-audio-release.mjs <export directory> [manifest.json]');
  try {console.log(JSON.stringify(await verifyAudioRelease(out,manifest)));} catch(e) {console.error(e.message);process.exitCode=1;}
}
