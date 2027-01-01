const dead=(v=0,d=.16)=>Math.abs(v)<=d?0:Math.sign(v)*(Math.abs(v)-d)/(1-d);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Combine control sources: strongest independent command wins, brake overrides acceleration in physics.
export function controls({keys=new Set(),gamepad,touch={},paused=false}={}){const down=(...k)=>k.some(x=>keys.has(x));const axis=gamepad?.axes||[],buttons=gamepad?.buttons||[],press=i=>clamp(Number(buttons[i]?.value)||0,0,1);const keyboard=Number(down('d','arrowright'))-Number(down('q','a','arrowleft'));const candidates=[keyboard,dead(axis[0]),clamp(Number(touch.steer)||0,-1,1)];const steer=candidates.reduce((a,b)=>Math.abs(b)>Math.abs(a)?b:a,0);return {steer,throttle:Math.max(+down('z','w','arrowup'),press(7),clamp(Number(touch.throttle)||0,0,1)),brake:Math.max(+down('s','arrowdown',' '),press(6),clamp(Number(touch.brake)||0,0,1)),paused};}
// Edges are deliberately separate from continuous input. Call once per frame after pointer/keyboard events.
export function actionEdges(current,previous={}){return Object.fromEntries(['interact','pause','mute'].map(k=>[k,!!current[k]&&!previous[k]]));}
