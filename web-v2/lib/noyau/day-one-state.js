// Versioned private study. No account or network persistence.
export const SAVE_KEY='akwa-v2-day-one-story-v1';
export const MOTO_TARGET=180000;
export const PRODUCTS={eau:'Eau',savon:'Savon',biscuit:'Biscuits',jus:'Jus en verre'};
export const STOCK={eau:2,savon:1,biscuit:2,jus:2};
export const OFFERS={safe:{label:'Colis ordinaire',pay:350,deposit:0,recipe:{eau:2,savon:1,biscuit:1,jus:0}},fragile:{label:'Commande fragile',pay:650,deposit:100,recipe:{eau:1,savon:0,biscuit:1,jus:2}}};
export const fresh=()=>({version:1,stage:0,cash:200,savings:0,reputation:0,order:null,condition:100,deposit:0,receipt:false,water:0,earned:0,spent:0,deliveryEarned:0,passengerContribution:0,help:null,allocation:null,packed:{eau:0,savon:0,biscuit:0,jus:0},introSeen:false});
export const correct=s=>!!s.order&&Object.keys(PRODUCTS).every(k=>s.packed[k]===OFFERS[s.order].recipe[k]);
export const accounting=s=>200+s.earned-s.spent-s.deposit===s.cash+s.savings;
export function valid(s){return !!s&&s.version===1&&Number.isInteger(s.stage)&&s.stage>=0&&s.stage<=7&&['cash','savings','reputation','condition','deposit','water','earned','spent','deliveryEarned','passengerContribution'].every(k=>Number.isFinite(s[k]))&&s.cash>=0&&s.savings>=0&&s.condition>=0&&s.condition<=100&&[null,'safe','fragile'].includes(s.order)&&[null,'decline','accepted','done'].includes(s.help)&&[null,'save','keep'].includes(s.allocation)&&typeof s.receipt==='boolean'&&typeof s.introSeen==='boolean'&&s.packed&&Object.keys(PRODUCTS).every(k=>Number.isInteger(s.packed[k])&&s.packed[k]>=0&&s.packed[k]<=STOCK[k])&&accounting(s)&&(s.stage===0?s.order===null:!!s.order)&&(s.stage>=2?correct(s):true)&&(s.stage>=6?s.receipt===true:s.receipt===false)&&(s.stage===7?!!s.allocation:s.allocation===null);}
export function load(storage){try{let raw=storage.getItem(SAVE_KEY);if(!raw)return {state:fresh(),saved:false};const s=JSON.parse(raw);if(!valid(s))return {state:fresh(),saved:false,notice:'Sauvegarde incompatible. Une nouvelle journée est disponible.'};return {state:s,saved:true};}catch{return {state:fresh(),saved:false,notice:'Sauvegarde locale indisponible.'};}}
export function persist(storage,state){try{storage.setItem(SAVE_KEY,JSON.stringify(state));return true;}catch{return false;}}
export function transition(s,event){const n={...s,packed:{...s.packed}},type=event.type;
 if(type==='intro'&&!s.introSeen){n.introSeen=true;return n;}
 if(type==='offer'&&s.stage===0&&OFFERS[event.order]){const o=OFFERS[event.order];if(s.cash<o.deposit)return null;n.order=event.order;n.deposit=o.deposit;n.cash-=o.deposit;n.stage=1;return n;}
 if(type==='pack-item'&&s.stage===1&&Object.hasOwn(PRODUCTS,event.product)&&[-1,1].includes(event.delta)){const x=n.packed[event.product]+event.delta;if(x<0||x>STOCK[event.product]||Object.values(n.packed).reduce((a,b)=>a+b,0)+event.delta>5)return null;n.packed[event.product]=x;return n;}
 if(type==='pack-confirm'&&s.stage===1&&correct(s)){n.stage=2;return n;}
 if(type==='damage'&&s.stage>=2&&s.stage<=5&&s.order==='fragile'&&event.amount>0){n.condition=Math.max(0,s.condition-event.amount);return n;}
 if(type==='help-choice'&&s.stage===2){if(event.help){if(s.cash<100)return null;n.help='accepted';n.stage=3;}else{n.help='decline';n.stage=5;}return n;}
 if(type==='water-buy'&&s.stage===3&&s.help==='accepted'&&s.cash>=100){n.cash-=100;n.water=1;n.spent+=100;n.stage=4;return n;}
 if(type==='water-give'&&s.stage===4&&s.help==='accepted'&&s.water===1){n.water=0;n.cash+=50;n.earned+=50;n.passengerContribution=50;n.reputation+=1;n.help='done';n.stage=5;return n;}
 if(type==='deliver'&&s.stage===5){n.stage=6;n.receipt=true;return n;}
 if(type==='settle'&&s.stage===6&&s.receipt){const intact=s.order==='safe'||s.condition>=60;n.deliveryEarned=s.order==='safe'?350:intact?650:150;n.earned+=n.deliveryEarned;n.reputation+=intact?1:-1;const refund=intact?s.deposit:0;n.spent+=s.deposit-refund;n.cash+=n.deliveryEarned+refund;n.deposit=0;const reserve=event.save?Math.min(300,n.cash):0;n.savings+=reserve;n.cash-=reserve;n.allocation=event.save?'save':'keep';n.stage=7;return n;}
 return null;
}
