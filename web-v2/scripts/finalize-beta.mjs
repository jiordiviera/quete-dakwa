import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { verifyAudioRelease } from "./verify-audio-release.mjs";
import { generateLosslessTransport } from "./generate-lossless-transport.mjs";
import { cleanPreviewOutput } from "./prepare-preview.mjs";
const root=path.resolve(import.meta.dirname,"../out"),street=path.join(root,"street-preview"),asset=path.join(street,"assets");
const manifest=JSON.parse(await fs.readFile(path.join(asset,"block-materials.parts.json"),"utf8"));
const hash=crypto.createHash("sha256");let size=0;
for(const p of manifest.parts){const bytes=await fs.readFile(path.join(asset,p.file));if(bytes.length!==p.bytes)throw Error("bad part length");size+=bytes.length;hash.update(bytes);}
if(size!==manifest.bytes||hash.digest("hex")!==manifest.sha256)throw Error("broken block");
for(const rel of ["assets/block-materials.glb","assets/audio/narration.ogg","assets/audio/engine-mid.ogg","CREDITS-STORY.md","living-street-CREDITS-AUDIO-PASSANTS.md"])await fs.rm(path.join(street,rel),{force:true});
const clean=process.argv.includes("--clean-preview"),local=process.argv.includes("--local-preview");
if(clean&&local)throw Error("Conflicting preview modes");
const previewManifest=JSON.parse(await fs.readFile(path.join(import.meta.dirname,"preview-asset-manifest.json"),"utf8"));
// Generated transport is output-only; remove stale sidecars before validating a repeated finalization.
await fs.rm(path.join(asset,"transport"),{recursive:true,force:true});
const audioManifestPath=path.resolve(import.meta.dirname,"audio-release-manifest.json");
if(!local){
 const audioManifest=JSON.parse(await fs.readFile(audioManifestPath,"utf8"));
 // The default path remains strictly production-gated: pending/missing audio cannot be hidden by cleaning.
 if(!clean)await verifyAudioRelease(root,audioManifestPath);
 await cleanPreviewOutput(root,previewManifest,audioManifest,clean?"preview":"release");
}
const transport=await generateLosslessTransport(root,previewManifest);
const mediaPath=path.join(street,"media-availability.json");
const media=JSON.parse(await fs.readFile(mediaPath,"utf8"));await fs.writeFile(mediaPath,JSON.stringify({...media,transport:transport.count>0},null,2)+"\n");
let files=0,bytes=0;
async function walk(dir){for(const e of await fs.readdir(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())await walk(f);else if(e.name==="provenance.json"){await fs.rm(f); }else{const s=await fs.stat(f);if(s.size>25*1024*1024)throw Error("asset too large "+f);files++;bytes+=s.size;}}}
await walk(root);
if(clean)console.warn("SAFE PREVIEW ONLY: audio outside repository redistribution allowlist removed from export; no production deployment.");
else if(local)console.warn("LOCAL PREVIEW ONLY: unreleased audio may be present; do not deploy.");
console.log(JSON.stringify({files,bytes,geometrySha256:manifest.sha256,transport:{sidecars:transport.count,originalBytes:transport.raw,gzipBytes:transport.gzip}}));
