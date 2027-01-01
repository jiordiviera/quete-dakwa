import type { PositionRue } from "@/components/jeu/Decor";
/** Plan local de la zone réellement chargée. Les positions viennent du moteur 3D. */
export default function CarteRue({position,fr}:{position:PositionRue|null;fr:boolean}){
 if(!position)return null;
 const scale=3.0,x=(v:number)=>6+(v+20)*scale,z=(v:number)=>5+v*scale;
 const px=x(position.x),pz=z(position.z),t=position.target;
 const angle=position.yaw*180/Math.PI;
 return <div className="mt-2 overflow-hidden rounded-lg border border-white/15 bg-[#1c2626]" aria-label={fr?"Plan de l’avenue et position réelle":"Street map and actual position"}>
  <svg viewBox="0 0 206 57" role="img" className="block w-[150px] sm:w-[196px] h-auto [@media(max-height:500px)]:w-[128px]" aria-label={fr?"Repère du joueur et destination":"Player and destination"}>
   <rect width="206" height="57" fill="#1c2525"/>
   <rect x={x(-20)} y={z(.4)} width={64.5*scale} height={2.6*scale} rx="1" fill="#626b63"/>
   <rect x={x(-20)} y={z(3.12)} width={64.5*scale} height={9.73*scale} fill="#343d3c"/>
   <rect x={x(-20)} y={z(12.85)} width={64.5*scale} height={2.5*scale} rx="1" fill="#626b63"/>
   <path d={`M ${x(-20)} ${z(8.25)} H ${x(44.5)}`} stroke="#aba99c" strokeDasharray="5 5" strokeWidth=".8"/>
   <rect x={x(-17.5)} y={z(7.79)} width={13*scale} height={.92*scale} rx="1" fill="#8b9b66"/>
   <rect x={x(22)} y={z(7.79)} width={14*scale} height={.92*scale} rx="1" fill="#8b9b66"/>
   {[[-15,8.5],[1.5,9],[18.8,9],[38,11]].map(([v,w])=><rect key={v} x={x(v-w/2)} y={0} width={w*scale} height="5" rx="1" fill="#4a5755"/>)}
   {t&&<g transform={`translate(${x(t.x)} ${z(t.z)})`}><circle r="6" fill="#ffcb58" fillOpacity=".17"/><path d="M0 -4.5 4.5 0 0 4.5 -4.5 0Z" fill="#ffcb58" stroke="#141b1a" strokeWidth="1"/></g>}
   <g transform={`translate(${px} ${pz}) rotate(${angle})`}><circle r="5.6" fill="#10201f" stroke="#fff" strokeWidth=".7"/><path d="M 5 0 -3 3 -1.5 0 -3 -3 Z" fill="#edfef9"/></g>
  </svg>
  <div className="flex justify-between px-1.5 pb-1 text-[9px] text-white/75"><span>{fr?"Dépôt ouest":"West depot"}</span><span>{fr?"Bureaux":"Offices"}</span></div>
 </div>;
}
