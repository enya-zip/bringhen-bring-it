// Keep touch gestures inside the game, including drags that start over its HUD.
const root=document.documentElement;
function fit(){
  const h=window.visualViewport?.height||window.innerHeight;
  root.style.setProperty('--app-height',Math.round(h)+'px');
}
fit();window.addEventListener('resize',fit,{passive:true});
window.visualViewport?.addEventListener('resize',fit,{passive:true});
let lastY=0,scrollPanel=null;
document.addEventListener('touchstart',e=>{
  const target=e.target instanceof Element?e.target:null;
  scrollPanel=target?.closest('.panel')||null;
  lastY=e.touches[0]?.clientY||0;
  e.stopPropagation();
},{passive:true});
document.addEventListener('touchmove',e=>{
  const y=e.touches[0]?.clientY??lastY,delta=y-lastY;lastY=y;
  const panel=scrollPanel;
  const canScroll=panel&&panel.scrollHeight>panel.clientHeight+1;
  const inside=canScroll&&((delta<0&&panel.scrollTop+panel.clientHeight<panel.scrollHeight-1)||(delta>0&&panel.scrollTop>0));
  if(!inside&&e.cancelable)e.preventDefault();
  e.stopPropagation();
},{passive:false});
document.addEventListener('touchend',()=>{scrollPanel=null;},{passive:true});
document.addEventListener('touchcancel',()=>{scrollPanel=null;},{passive:true});
document.addEventListener('wheel',e=>{
  const panel=e.target instanceof Element?e.target.closest('.panel'):null;
  if(!panel||panel.scrollHeight<=panel.clientHeight+1||(e.deltaY<0&&panel.scrollTop<=0)||(e.deltaY>0&&panel.scrollTop+panel.clientHeight>=panel.scrollHeight-1))e.preventDefault();
  e.stopPropagation();
},{passive:false});
document.addEventListener('contextmenu',e=>e.preventDefault());
