import fs from 'node:fs/promises';import path from 'node:path';import crypto from 'node:crypto';import zlib from 'node:zlib';
const max=25*1024*1024,sha=b=>crypto.createHash('sha256').update(b).digest('hex');
// Output-only sidecars, made exclusively from reviewed geometries/environment assets.
// Originals stay intact and are required for fallback. No audio or source work copies.
export async function generateLosslessTransport(outRoot,manifest){
 const root=path.resolve(outRoot),dest=path.join(root,'street-preview','assets','transport'),rows=[],eligible=[];
 for(const a of manifest.assets??[]){
   if(!/^street-preview\/assets\/[a-zA-Z0-9._-]+\.(?:glb|hdr|bin)$/.test(a.path))continue;
   if(!Number.isSafeInteger(a.bytes)||a.bytes<=0||a.bytes>max||!/^[a-f0-9]{64}$/.test(a.sha256))throw Error('Invalid transport source metadata: '+a.path);
   eligible.push(a);
 }
 if(new Set(eligible.map(a=>a.path)).size!==eligible.length)throw Error('Duplicate transport source');
 await fs.mkdir(dest,{recursive:true});
 for(const a of eligible.sort((a,b)=>a.path.localeCompare(b.path))){
   const source=path.join(root,a.path),st=await fs.lstat(source);if(!st.isFile()||st.size!==a.bytes)throw Error('Transport source size changed: '+a.path);
   const b=await fs.readFile(source),hash=sha(b);if(hash!==a.sha256)throw Error('Transport source SHA changed: '+a.path);
   const gz=zlib.gzipSync(b,{level:6});if(gz.length>=b.length*.95)continue;
   const restored=zlib.gunzipSync(gz);if(gz.length>max||!b.equals(restored)||sha(restored)!==hash)throw Error('Lossless transport hash/size mismatch: '+a.path);
   const gzName=path.basename(source)+'.'+hash.slice(0,12)+'.gz';await fs.writeFile(path.join(dest,gzName),gz,{flag:'wx'});
   rows.push({file:'/'+a.path,gzName,originalBytes:b.length,gzipBytes:gz.length,originalSha256:hash,restoredSha256:sha(restored),gzipSha256:sha(gz)});
 }
 const summary={count:rows.length,raw:rows.reduce((s,r)=>s+r.originalBytes,0),gzip:rows.reduce((s,r)=>s+r.gzipBytes,0),rows};
 await fs.writeFile(path.join(dest,'manifest.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx'});
 return summary;
}
