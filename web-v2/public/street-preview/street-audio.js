// Real CC0 field recordings, no music and no claimed Douala-specific recording.
export class StreetAudio {
 constructor(){this.ctx=null;this.ready=false;this.muted=false;this.buffers={};this.nodes=[];this.engines=new Map();this.footDistance=0;this.nextStep=0;this.lastHorn=-100;this.counts={steps:0,horns:0,musicStarts:0,radioStarts:0};this.radio=null;this.radioNear=0;this.activeSpeech=new Set();this.errors=[];}
 async start(vehicles){if(this.ctx)return;this.radioVehicle=vehicles.find(v=>v.kind==='taximan')||null;try{const ctx=this.ctx=new AudioContext({latencyHint:'interactive'});await ctx.resume();const master=this.master=ctx.createGain(),comp=ctx.createDynamicsCompressor();comp.threshold.value=-16;comp.knee.value=16;comp.ratio.value=3;master.gain.value=this.muted?0:.78;this.ambience=ctx.createGain();this.voiceBus=ctx.createGain();this.musicBus=ctx.createGain();this.musicBus.gain.value=this.musicVolume??.7;this.musicBus.connect(master);this.ambience.gain.value=this.ambienceVolume??.8;this.voiceBus.gain.value=this.voiceVolume??.9;this.ambience.connect(master);this.voiceBus.connect(master);this.analyser=ctx.createAnalyser();this.analyser.fftSize=2048;this.stream=ctx.createMediaStreamDestination();master.connect(comp);comp.connect(this.analyser);this.analyser.connect(ctx.destination);this.analyser.connect(this.stream);
 const mediaRequest=fetch('./media-availability.json',{cache:'no-store'}).then(async r=>r.ok?await r.json():null).catch(()=>null);
 const names=['traffic','crowd','engine-idle','engine-low','horn','moto-idle','moto-rev',...Array.from({length:6},(_,i)=>'pas-'+(i+1))];await Promise.all(names.map(async n=>{const r=await fetch('./assets/audio/'+n+'.ogg');if(!r.ok)throw Error(n+' '+r.status);this.buffers[n]=await ctx.decodeAudioData(await r.arrayBuffer());}));
 this.loop('traffic',.36);this.loop('crowd',.25,{x:2.4,y:1.55,z:.5,max:20});this.loop('crowd',.13,{x:16.5,y:1.55,z:15.5,max:16},6.7);for(const v of vehicles){if(v.kind==='benskineur')continue;const a=this.loop('engine-idle',.20,{x:v.x,y:.6,z:v.z,max:25},Math.random()*1.8);const b=this.loop('engine-low',.10,{x:v.x,y:.6,z:v.z,max:28},Math.random());this.engines.set(v.id,{a,b});}this.media=await mediaRequest;this.ready=true;if(this.media?.music===true)this.startMusic().catch(e=>{this.errors.push('music '+String(e));});}
 catch(e){this.errors.push(String(e));console.error('audio',e);}}
 async startMusic(){
   if(this.dayMusic||!this.ctx)return;
   for(const name of ['makossa-original','mbole-original']){
    const r=await fetch('./assets/audio/'+name+'.ogg');if(!r.ok)throw Error(name+' '+r.status);this.buffers[name]=await this.ctx.decodeAudioData(await r.arrayBuffer());
   }
   this.dayMusic=this.loop('makossa-original',0,null,0,this.musicBus);
   this.barMusic=this.loop('mbole-original',0,{x:40,y:1.55,z:.7,max:22},0,this.musicBus);
   this.counts.musicStarts+=2;this.startRadio();this.updateMusic();
 }
 startRadio(){
   if(this.radio||!this.radioVehicle||!this.buffers['mbole-original'])return;
   const ctx=this.ctx,v=this.radioVehicle,source=ctx.createBufferSource(),high=ctx.createBiquadFilter(),low=ctx.createBiquadFilter(),g=ctx.createGain(),pan=this.panner({x:v.x,y:1.15,z:v.z,max:18});
   source.buffer=this.buffers['mbole-original'];source.loop=true;high.type='highpass';high.frequency.value=185;low.type='lowpass';low.frequency.value=3700;g.gain.value=0;source.connect(high);high.connect(low);low.connect(g);g.connect(pan);pan.connect(this.musicBus);source.start(0,7%source.buffer.duration);
   this.radio={s:source,p:pan,g,high,low,id:v.id};this.counts.radioStarts++;
 }
 updateRadio(vehicles,camera){if(!this.radio)return;const v=vehicles.find(v=>v.id===this.radio.id);if(!v)return;const ctx=this.ctx,t=ctx.currentTime,p=this.radio.p,dist=Math.hypot(camera.position.x-v.x,camera.position.z-v.z);p.positionX.value=v.x;p.positionZ.value=v.z;
   const near=Math.max(0,Math.min(1,(15-dist)/9)),barDist=Math.hypot(camera.position.x-40,camera.position.z-.7),barMask=this.night?Math.max(0,Math.min(1,(barDist-6)/12)):1;
   this.radioNear=near*barMask;this.radio.g.gain.setTargetAtTime(.42*this.radioNear,t,.18);this.dayMusic?.g.gain.setTargetAtTime(this.night?0:.22*(1-.76*this.radioNear),t,.18);
 }
 updateMusic(){if(!this.dayMusic||!this.ctx)return;const t=this.ctx.currentTime;this.dayMusic.g.gain.setTargetAtTime(this.night?0:.22*(1-.76*this.radioNear),t,.25);this.barMusic.g.gain.setTargetAtTime(this.night?.56:0,t,.25);this.musicBus.gain.setTargetAtTime((this.musicVolume??.7)*(this.speechActive?.32:1),t,.08);}
 panner(pos){const p=this.ctx.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=2.2;p.maxDistance=pos.max||25;p.rolloffFactor=1.35;p.positionX.value=pos.x;p.positionY.value=pos.y;p.positionZ.value=pos.z;return p;}
 loop(name,vol,pos=null,offset=0,bus=null){const s=this.ctx.createBufferSource(),g=this.ctx.createGain();s.buffer=this.buffers[name];s.loop=true;g.gain.value=vol;s.connect(g);let p=null;if(pos){p=this.panner(pos);g.connect(p);p.connect(bus||this.ambience||this.master);}else g.connect(bus||this.ambience||this.master);s.start(0,offset%s.buffer.duration);const node={s,g,p};this.nodes.push(node);return node;}
 one(name,vol,pos=null){if(!this.ready||this.muted)return;const s=this.ctx.createBufferSource(),g=this.ctx.createGain();s.buffer=this.buffers[name];s.playbackRate.value=.97+Math.random()*.06;g.gain.value=vol;s.connect(g);let p;if(pos){p=this.panner(pos);g.connect(p);p.connect(this.ambience||this.master);}else g.connect(this.ambience||this.master);s.start();s.onended=()=>{s.disconnect();g.disconnect();p?.disconnect();};}
 update(player,vehicles,moved,camera){if(!this.ready)return;const ctx=this.ctx,t=ctx.currentTime,l=ctx.listener;l.positionX.value=camera.position.x;l.positionY.value=camera.position.y;l.positionZ.value=camera.position.z;const forward=camera.getWorldDirection(camera.position.clone());l.forwardX.value=forward.x;l.forwardY.value=forward.y;l.forwardZ.value=forward.z;l.upX.value=0;l.upY.value=1;l.upZ.value=0;this.updateRadio(vehicles,camera);
 this.footDistance+=moved;while(this.footDistance>=.74){this.footDistance-=.74;this.one('pas-'+(this.nextStep%6+1),.40);this.nextStep++;this.counts.steps++;}
 for(const v of vehicles){let eg=this.engines.get(v.id);if(!eg&&v.kind==='benskineur'&&this.buffers['moto-idle']){eg={a:this.loop('moto-idle',.20,{x:v.x,y:.6,z:v.z,max:22}),b:this.loop('moto-rev',.10,{x:v.x,y:.6,z:v.z,max:24}),bike:true};this.engines.set(v.id,eg);}if(!eg)continue;for(const n of [eg.a,eg.b]){n.p.positionX.value=v.x;n.p.positionZ.value=v.z;}const blend=Math.min(1,v.speed/5);eg.a.g.gain.setTargetAtTime(.26*(1-blend)+.035,t,.12);eg.b.g.gain.setTargetAtTime(.22*blend+.02,t,.12);eg.b.s.playbackRate.setTargetAtTime(.88+.25*blend,t,.12);if(v.holdPlayer&&v.stopTime>.7&&t-this.lastHorn>7&&Math.hypot(v.x-player.x,v.z-player.z)<8){this.one('horn',.42,{x:v.x,y:.65,z:v.z,max:32});this.lastHorn=t;this.counts.horns++;}}
 }
 levels(muted,ambience,voice,music=70,night=false){this.night=night;this.musicVolume=Math.max(0,Math.min(1,music/100));this.muted=muted;this.ambienceVolume=Math.max(0,Math.min(1,ambience/100));this.voiceVolume=Math.max(0,Math.min(1,voice/100));
  if(this.master&&this.ctx){const t=this.ctx.currentTime;this.master.gain.setTargetAtTime(muted?0:.78,t,.018);this.ambience.gain.setTargetAtTime(this.ambienceVolume,t,.018);this.voiceBus.gain.setTargetAtTime(this.voiceVolume,t,.018);this.updateMusic();}}
 async speak(asset,pos){
  if(!asset||!asset.startsWith('./assets/voices-local/')||!Array.isArray(this.media?.voicePaths)||!this.media.voicePaths.includes(asset)||this.muted||!this.ready||this.ctx?.state!=='running')return;
  try{
   this.voiceClips??={};let buf=this.voiceClips[asset];
   if(!buf){const r=await fetch(asset);if(!r.ok)throw Error('voice '+r.status);buf=await this.ctx.decodeAudioData(await r.arrayBuffer());this.voiceClips[asset]=buf;}
   if(this.muted||this.ctx.state!=='running')return;
   const source=this.ctx.createBufferSource(),g=this.ctx.createGain(),pan=this.panner({...pos,max:22});
   source.buffer=buf;g.gain.value=.95;source.connect(g);g.connect(pan);pan.connect(this.voiceBus||this.master);this.activeSpeech.add(source);this.speechActive=true;this.updateMusic();
   source.onended=()=>{this.activeSpeech.delete(source);this.speechActive=this.activeSpeech.size>0;this.updateMusic();source.disconnect();g.disconnect();pan.disconnect();};
   try{source.start();}catch(e){source.onended();throw e;}
   this.counts.voices=(this.counts.voices||0)+1;
  }catch(e){this.errors.push(String(e));}
 }
 updateBike(riding,speed){if(!this.ready||!this.buffers['moto-idle'])return;
 if(!this.bikeLoops&&riding)this.bikeLoops={idle:this.loop('moto-idle',0),rev:this.loop('moto-rev',0)};
 if(!this.bikeLoops)return;const t=this.ctx.currentTime,v=Math.max(0,Math.min(1,speed/9.72)),a=this.bikeLoops.idle,b=this.bikeLoops.rev;
 a.g.gain.setTargetAtTime(riding?.42*(1-v)+.06:0,t,.08);b.g.gain.setTargetAtTime(riding?.50*v:0,t,.08);
 a.s.playbackRate.setTargetAtTime(1+v*.45,t,.07);b.s.playbackRate.setTargetAtTime(.78+v*.52,t,.07);}
 narrate(){if(!this.ready||this.muted||!this.buffers.narration)return;this.stopNarration();const src=this.ctx.createBufferSource(),g=this.ctx.createGain();src.buffer=this.buffers.narration;g.gain.value=1.30;src.connect(g);g.connect(this.master);this.voice=src;this.duck=this.nodes.map(n=>[n.g,n.g.gain.value]);for(const [a,v] of this.duck)a.gain.setTargetAtTime(v*.35,this.ctx.currentTime,.12);src.onended=()=>{if(this.voice===src)this.stopNarration();src.disconnect();g.disconnect();};src.start();return src.buffer.duration;}
 stopNarration(){const src=this.voice;this.voice=null;if(src)try{src.stop();}catch{}if(this.duck){for(const [g,v] of this.duck)g.gain.setTargetAtTime(v,this.ctx.currentTime,.10);this.duck=null;}}
 toggle(){this.muted=!this.muted;if(this.ctx)this.master.gain.setTargetAtTime(this.muted?0:.78,this.ctx.currentTime,.018);return this.muted;}
 rms(){if(!this.analyser)return 0;const a=new Float32Array(this.analyser.fftSize);this.analyser.getFloatTimeDomainData(a);return Math.sqrt(a.reduce((s,v)=>s+v*v,0)/a.length);}
 state(){return {ready:this.ready,muted:this.muted,context:this.ctx?.state||'not started',rms:this.rms(),buffers:Object.fromEntries(Object.entries(this.buffers).map(([k,b])=>[k,{duration:b.duration,channels:b.numberOfChannels,sampleRate:b.sampleRate}])),counts:{...this.counts},music:{day:this.dayMusic?.g.gain.value??0,bar:this.barMusic?.g.gain.value??0,volume:this.musicBus?.gain.value??0,night:!!this.night,radio:this.radio?{vehicle:this.radio.id,gain:this.radio.g.gain.value,x:this.radio.p.positionX.value,z:this.radio.p.positionZ.value,near:this.radioNear}:null},errors:[...this.errors]};}
 record(){if(!this.stream)throw Error('audio not ready');this.parts=[];this.rec=new MediaRecorder(this.stream.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:128000});this.rec.ondataavailable=e=>{if(e.data.size)this.parts.push(e.data);};this.rec.start(250);return true;}
 finishRecord(){return new Promise(resolve=>{if(!this.rec||this.rec.state==='inactive'){resolve([]);return;}this.rec.onstop=async()=>{const blob=new Blob(this.parts,{type:'audio/webm'});resolve(Array.from(new Uint8Array(await blob.arrayBuffer())));};this.rec.stop();});}
}
