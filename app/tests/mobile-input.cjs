const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium,webkit}=require('/usr/local/lib/node_modules/playwright');
const root=path.resolve(__dirname,'../public');
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/wrapper'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;height:200vh}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style><iframe src="/?debug"></iframe>');}
 const p=path.join(root,u.pathname==='/'?'index.html':u.pathname);try{const b=fs.readFileSync(p);res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'}[path.extname(p)]||'application/octet-stream'));res.end(b);}catch{res.writeHead(404);res.end();}
});
(async()=>{await new Promise(r=>server.listen(8056,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
 for(const [width,height] of [[320,568],[390,844],[430,932]]){
 const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:8056/?debug');
 const cdp=await context.newCDPSession(page);
 const swipe=async(x,y,dy)=>{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=10;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+dy*i/10}]});await page.waitForTimeout(18);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});};
 const rect=()=>page.locator('#app').boundingBox();const original=await rect();
 await swipe(width/2,100,180);assert.deepEqual(await rect(),original);assert.equal(await page.evaluate(()=>scrollY),0);
 await page.locator('#enter').tap();await page.locator('#menu.active').waitFor();await swipe(width/2,150,180);assert.deepEqual(await rect(),original);
 assert(!/[→↗↻↑↓▶⚙▦≋⌒]/u.test(await page.locator('body').innerText()));
 await page.getByRole('button',{name:'Einstellungen',exact:true}).tap();await page.getByRole('switch',{name:'Musik',exact:true}).uncheck();await page.getByRole('switch',{name:'Musik',exact:true}).check();await page.getByRole('switch',{name:'Grössere Schrift',exact:true}).check();await page.getByRole('button',{name:'Schliessen',exact:true}).tap();
 await page.getByRole('button',{name:'SO SPIELST DU',exact:true}).tap();
 const panel=page.locator('.panel');await panel.evaluate(el=>el.scrollTop=0);const pb=await panel.boundingBox();await swipe(pb.x+pb.width/2,pb.y+pb.height*.75,-pb.height*.4);const panelState=await panel.evaluate(el=>({top:el.scrollTop,needsScroll:el.scrollHeight>el.clientHeight+1}));if(panelState.needsScroll)assert(panelState.top>0,'overflowing instructions must remain scrollable');assert.equal(await page.evaluate(()=>scrollY),0);await page.getByRole('button',{name:'Schliessen',exact:true}).tap();
 await page.locator('#practice').tap();await page.waitForTimeout(500);const initial=await page.evaluate(()=>bringItDebug);assert(initial.audio.running);assert(initial.audio.events>10);let st=await page.locator('#stage').boundingBox();
 await swipe(st.x+st.width/2,st.y+st.height*.65,-80);await page.waitForTimeout(100);const moved=await page.evaluate(()=>bringItDebug.state.y);assert(moved<initial.state.y-10,'finger must steer');await swipe(st.x+st.width/2,st.y+st.height*.3,80);await page.waitForTimeout(100);assert((await page.evaluate(()=>bringItDebug.state.y))>moved+10);assert.deepEqual(await rect(),original);assert.equal(await page.evaluate(()=>scrollY),0);
 // HUD and bottom-bar gestures must also be contained.
 await swipe(width/2,35,100);await swipe(width/2,height-100,70);assert.deepEqual(await rect(),original);
 const guarded=await page.evaluate(()=>{const ev=new Event('touchmove',{bubbles:true,cancelable:true});Object.defineProperty(ev,'touches',{value:[{clientY:300}]});document.querySelector('#stage').dispatchEvent(ev);return ev.defaultPrevented;});assert(guarded);
 await page.locator('#pause').tap();await page.waitForTimeout(250);const paused=await page.evaluate(()=>bringItDebug.state.elapsed);await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>bringItDebug.state.elapsed),paused);await page.locator('#resume').tap();await page.waitForTimeout(150);assert((await page.evaluate(()=>bringItDebug.state.elapsed))>paused);
 await page.screenshot({path:'/tmp/bringit-v2-play-'+width+'.jpg',quality:75});await page.locator('#pause').tap();await page.locator('#quit').tap();await page.screenshot({path:'/tmp/bringit-v2-menu-'+width+'.jpg',quality:75});
 // A same-origin embedded game must not pass scrolling into its host page.
 await page.goto('http://127.0.0.1:8056/wrapper');await page.waitForTimeout(100);await swipe(width/2,150,200);assert.equal(await page.evaluate(()=>scrollY),0);
 assert.deepEqual(errors,[]);console.log('PASS mobile '+width+'x'+height+': down/up swipe, HUD/bottom gesture, scrollable help, viewport, audio start, pause/resume, iframe containment, no JS errors');await context.close();
 }
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),page=await ctx.newPage();await page.goto('http://127.0.0.1:8056/');await page.locator('#enter').click();await page.locator('#practice').click();await page.screenshot({path:'/tmp/bringit-v2-desktop.jpg',quality:70});assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight>innerHeight),false);
 // Render sections of the actual score offline to verify audio output and headroom.
 const audio=await page.evaluate(async()=>{
 const {GameAudio}=await import('/audio.js');const result=[];
 for(const bar of [0,20,40,56,72,88]){
 const c=new OfflineAudioContext(1,48000*2,48000),a=new GameAudio();a.ctx=c;a.music=c.createGain();a.music.gain.value=.2;a.music.connect(c.destination);a.noise=c.createBuffer(1,48000,48000);const d=a.noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.sin(i*591.67)*Math.cos(i*41.7);for(let s=0;s<12;s++)a.note(bar*16+s,.02+s*60/118/4);const out=(await c.startRendering()).getChannelData(0);let peak=0,sum=0;for(const x of out){peak=Math.max(peak,Math.abs(x));sum+=x*x;}result.push({bar,peak,rms:Math.sqrt(sum/out.length)});}
 return result;});assert(audio.every(a=>a.peak<.71&&a.rms>.005));console.log('PASS six score sections '+JSON.stringify(audio));
 await ctx.close();
 try{const wk=await webkit.launch({headless:true});await wk.close();console.log('WebKit available');}catch(e){console.log('WebKit not provisioned; no native iOS test claimed.');}
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
