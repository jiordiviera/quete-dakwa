// Optional static sidecars: no geometry, texture, animation or material changes.
// Original files remain available for unsupported clients or corrupt/missing sidecars.
export async function makeLosslessLoader(baseUrl,metrics){
 const base=new URL('./assets/',baseUrl),pack=new URL('transport/',base),report=metrics.transport={enabled:false,rows:[]};let records=new Map();
 if(typeof DecompressionStream==='function'&&globalThis.crypto?.subtle){
   try{const capabilities=await fetch(new URL('./media-availability.json',baseUrl));if(!capabilities.ok||!(await capabilities.json()).transport)return (loader,rel)=>loader.loadAsync(rel);const r=await fetch(new URL('manifest.json',pack));if(!r.ok)throw Error('missing manifest');const json=await r.json();if(!Array.isArray(json.rows))throw Error('bad manifest');for(const row of json.rows){const key=row.file.split('/').pop();if(!/^[a-zA-Z0-9._-]+$/.test(key)||!/^[-a-zA-Z0-9._]+\.gz$/.test(row.gzName)||!/^[a-f0-9]{64}$/.test(row.originalSha256)||!Number.isSafeInteger(row.originalBytes)||row.originalBytes<=0||row.originalBytes>25*1024*1024||!Number.isSafeInteger(row.gzipBytes)||row.gzipBytes<=0||row.gzipBytes>=row.originalBytes)throw Error('invalid manifest row');if(records.has(key)||row.file!=='/street-preview/assets/'+key||row.gzName!==key+'.'+row.originalSha256.slice(0,12)+'.gz')throw Error('invalid fingerprint');records.set(key,row);}report.enabled=true;}
   catch(e){records.clear();report.error=String(e);}
 }
 return async function load(loader,rel){
   const url=new URL(rel,baseUrl),key=url.pathname.split('/').pop(),row=records.get(key);
   if(!row)return loader.loadAsync(rel);
   try{
     const r=await fetch(new URL(row.gzName,pack));if(!r.ok||!r.body)throw Error('missing packed asset');
     const reader=r.body.pipeThrough(new DecompressionStream('gzip')).getReader(),b=new Uint8Array(row.originalBytes);let offset=0;
     try{while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.length>b.length)throw Error('decoded size exceeded');b.set(value,offset);offset+=value.length;}}finally{await reader.cancel().catch(()=>{});}
     if(offset!==b.length)throw Error('decoded size mismatch');
     const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');if(digest!==row.originalSha256)throw Error('decoded hash mismatch');
     let result;
     if(key.endsWith('.glb'))result=await loader.parseAsync(b.buffer,base.href);
     else{const blob=URL.createObjectURL(new Blob([b],{type:'application/octet-stream'}));try{result=await loader.loadAsync(blob);}finally{URL.revokeObjectURL(blob);}}
     report.rows.push({name:key,mode:'gzip',bytes:b.length,sha256:digest,gzipBytes:row.gzipBytes});return result;
   }catch(e){report.rows.push({name:key,mode:'raw-fallback',reason:String(e)});return loader.loadAsync(rel);}
 };
}
