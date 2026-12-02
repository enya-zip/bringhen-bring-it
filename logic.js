export const meta={game:"BRING IT!",minPlayers:1,maxPlayers:1};
const DT=1/60;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function setup(players){return {players:[players[0]||"local"],x:180,y:492,vx:0,vy:0,angle:0,time:90,elapsed:0,score:0,delivered:0,combo:0,cargo:[],cooldowns:[0,0,0,0,0,0],immune:0,level:1,training:false,event:null,eventId:0};}
export function validateAction(s,id,a){
 if(!s.players.includes(id))return {ok:false,error:"unknown player"};
 if(!a||typeof a!=="object")return {ok:false,error:"invalid action"};
 if(a.type==="practice"&&s.elapsed===0)return {ok:true};
 if(a.type!=="step"||!Number.isFinite(a.dx)||!Number.isFinite(a.dy)||Math.abs(a.dx)>1||Math.abs(a.dy)>1)return {ok:false,error:"invalid direction"};
 if(isGameOver(s).over)return {ok:false,error:"round finished"};
 return {ok:true};
}
export function applyAction(s,id,a){
 if(!validateAction(s,id,a).ok)return s;
 if(a.type==="practice")return {...s,training:true,x:180,y:240};
 const n={...s,cargo:[...s.cargo],cooldowns:s.cooldowns.map(t=>Math.max(0,t-DT)),event:null};
 n.elapsed+=DT;n.time=Math.max(0,s.time-(s.training?0:DT));n.immune=Math.max(0,s.immune-DT);n.level=1+Math.min(3,Math.floor(n.elapsed/20));
 const len=Math.hypot(a.dx,a.dy),dx=len>1?a.dx/len:a.dx,dy=len>1?a.dy/len:a.dy;
 const speed=148-n.cargo.length*13;
 n.vx+=(dx*speed-n.vx)*.22;n.vy+=(dy*speed-n.vy)*.22;
 const xx=clamp(n.x+n.vx*DT,24,336),yy=clamp(n.y+n.vy*DT,105,522);
 let blocked=false;
 for(let i=0;i<6;i++){
 const sy=194+Math.floor(i/2)*125,sx=i%2?310:14;
 if(xx>sx-12&&xx<sx+36+12&&yy>sy-35&&yy<sy+35)blocked=true;
 }
 if(!blocked){n.x=xx;n.y=yy;}
 if(Math.hypot(n.vx,n.vy)>8)n.angle=Math.atan2(n.vx,-n.vy);
 let crash=blocked&&Math.hypot(n.vx,n.vy)>45;
 if(!n.training&&n.level>1){
 for(let k=0;k<Math.min(2,n.level-1);k++){
 const hx=180+Math.sin(n.elapsed*(.72+k*.22)+k*2)*105,hy=260+k*125;
 if(Math.abs(n.x-hx)<34&&Math.abs(n.y-hy)<24)crash=true;
 }}
 if(crash&&n.immune===0){n.immune=1.4;n.time=Math.max(0,n.time-(n.training?0:3));n.combo=0;if(n.cargo.length)n.cargo.pop();n.vx*=-.35;n.vy*=-.35;n.event={type:"bump",x:n.x,y:n.y};n.eventId++;}
 for(let i=0;i<6;i++){
 const px=i%2?278:82,py=194+Math.floor(i/2)*125,type=Math.floor(i/2);
 if(n.cooldowns[i]===0&&Math.hypot(n.x-px,n.y-py)<24&&n.cargo.length<3){
 n.cargo.push(type);n.cooldowns[i]=7;n.event={type:"pickup",product:type,x:px,y:py};n.eventId++;break;
 }}
 for(let k=0;k<3;k++){
 const xx=66+k*114;
 if(Math.hypot(n.x-xx,n.y-112)<33){
 const count=n.cargo.filter(t=>t===k).length;
 if(count){
 n.cargo=n.cargo.filter(t=>t!==k);n.combo++;const points=count*100+Math.max(0,count-1)*75+Math.min(n.combo-1,9)*20;
 n.score+=points;n.delivered+=count;n.time=Math.min(90,n.time+count*2);
 n.event={type:"delivery",points,count,x:xx,y:112};n.eventId++;
 }
 }}
 return n;
}
export function isGameOver(s){return {over:s.training?s.delivered>=1:s.time<=0||s.elapsed>=180,winner:s.time<=0?s.players[0]:null};}
export function viewFor(s,id){return s.players.includes(id)?{...s,players:[...s.players],cargo:[...s.cargo],cooldowns:[...s.cooldowns]}:null;}
