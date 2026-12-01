// Original 96-bar warehouse funk score. No network, samples or autoplay.
const BPM=118,STEP=60/BPM/4;
const hz=n=>440*2**((n-69)/12);
const CHORDS=[[48,51,55,58],[44,48,51,55],[46,50,53,56],[43,47,50,53]];
const BASS=[[0,-1,0,12,-1,7,10,-1,0,-1,12,-1,7,10,-1,7],[0,-1,7,-1,10,12,-1,7,0,-1,0,12,-1,10,7,-1],[0,0,-1,12,-1,7,-1,10,0,-1,7,12,-1,10,-1,7],[0,-1,0,-1,7,-1,10,12,0,-1,7,-1,10,7,12,-1]];
export class GameAudio{
  constructor(){this.ctx=null;this.enabled={music:true,effects:true,active:false,playing:false};this.step=0;this.next=0;this.timer=null;this.events=0;}
  unlock(){
    try{
      if(!this.ctx){
        this.ctx=new (window.AudioContext||window.webkitAudioContext)();const c=this.ctx;
        this.master=c.createGain();this.master.gain.value=.45;
        this.limiter=c.createDynamicsCompressor();this.limiter.threshold.value=-13;this.limiter.knee.value=15;this.limiter.ratio.value=8;this.limiter.attack.value=.003;this.limiter.release.value=.15;
        this.music=c.createGain();this.effects=c.createGain();this.effects.gain.value=.65;
        this.music.connect(this.limiter);this.effects.connect(this.limiter);this.limiter.connect(this.master);this.master.connect(c.destination);
        this.echo=c.createDelay(.5);this.echo.delayTime.value=60/BPM*.75;this.echoGain=c.createGain();this.echoGain.gain.value=.13;this.echo.connect(this.echoGain);this.echoGain.connect(this.music);
        this.noise=c.createBuffer(1,c.sampleRate,c.sampleRate);const data=this.noise.getChannelData(0);let seed=107;for(let i=0;i<data.length;i++){seed=(seed*16807)%2147483647;data[i]=(seed/2147483647)*2-1;}
        c.addEventListener('statechange',()=>{if(c.state==='running')this.refresh();});
      }
      this.ctx.resume().then(()=>this.refresh()).catch(()=>{});
    }catch{}
  }
  setState(next){this.enabled={...this.enabled,...next};this.refresh();}
  refresh(){
    const c=this.ctx;if(!c)return;const e=this.enabled,now=c.currentTime;
    this.music.gain.cancelScheduledValues(now);this.music.gain.setTargetAtTime(e.active&&e.music?(e.playing?.58:.32):0,now,.035);
    this.effects.gain.setTargetAtTime(e.effects?.65:0,now,.02);
    if(e.active&&e.music&&c.state==='running'){
      if(!this.timer){this.next=now+.035;this.timer=setInterval(()=>this.pump(),25);this.pump();}
    }else if(this.timer){clearInterval(this.timer);this.timer=null;}
  }
  envelope(t,len,vol,bus){const g=this.ctx.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+len);g.connect(bus);return g;}
  oscillator(freq,t,len,vol,type='sine',bus=this.music,cutoff=0,detune=0){
    const c=this.ctx,o=c.createOscillator(),g=this.envelope(t,len,vol,bus);o.type=type;o.frequency.value=freq;o.detune.value=detune;
    if(cutoff){const f=c.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(cutoff,t);f.frequency.exponentialRampToValueAtTime(Math.max(110,cutoff*.28),t+len);f.Q.value=.8;o.connect(f);f.connect(g);}else o.connect(g);
    o.start(t);o.stop(t+len+.02);o.onended=()=>{o.disconnect();g.disconnect();};this.events++;return o;
  }
  hiss(t,len,vol,frequency,bus=this.music){const c=this.ctx,s=c.createBufferSource(),f=c.createBiquadFilter(),g=this.envelope(t,len,vol,bus);s.buffer=this.noise;f.type='highpass';f.frequency.value=frequency;s.connect(f);f.connect(g);s.start(t);s.stop(t+len);s.onended=()=>{s.disconnect();f.disconnect();g.disconnect();};this.events++;}
  kick(t,v=1){const o=this.oscillator(125,t,.28,.62*v);o.frequency.exponentialRampToValueAtTime(43,t+.15);this.hiss(t,.018,.05*v,1500);}
  snare(t,v=1){this.hiss(t,.15,.24*v,1200);this.oscillator(178,t,.09,.18*v,'triangle');this.hiss(t+.011,.065,.09*v,2300);}
  bass(n,t,len,v=1){this.oscillator(hz(n),t,len,.29*v,'triangle');this.oscillator(hz(n),t,len,.075*v,'sawtooth',this.music,650);}
  keys(notes,t,len,v=1){for(const n of notes){this.oscillator(hz(n),t,len,.055*v,'sine');this.oscillator(hz(n)*2,t,len*.4,.019*v,'sine');}}
  clav(n,t,v=1){this.oscillator(hz(n),t,.115,.075*v,'sawtooth',this.music,2500);this.oscillator(hz(n+12),t,.08,.025*v,'triangle');}
  horn(notes,t,v=1){for(const n of notes){this.oscillator(hz(n),t,.24,.035*v,'sawtooth',this.music,1700,-5);this.oscillator(hz(n),t,.25,.029*v,'sawtooth',this.music,1450,5);}}
  pump(){const now=this.ctx.currentTime;if(this.next<now-.2)this.next=now+.025;while(this.next<now+.13){this.note(this.step,this.next);this.step=(this.step+1)%(96*16);this.next+=STEP;}}
  note(index,t){
    const bar=Math.floor(index/16),s=index%16,section=Math.floor(bar/16),chord=CHORDS[Math.floor(bar/2)%4],root=chord[0]-12;
    const swung=t+(s%2?STEP*.12:0),fill=bar%8===7,breakdown=section===3&&bar%16<8,intro=section===0&&bar<4;
    if([0,6,10].includes(s)||(bar%2&&s===14))this.kick(t,breakdown?.7:1);
    if(s===4||s===12)this.snare(t,breakdown?.65:1);
    if((s===11&&bar%2===1)||(fill&&[13,15].includes(s)))this.snare(swung,.22);
    if(s%2===0||(!intro&&!breakdown&&[3,7,15].includes(s)))this.hiss(swung,s===14&&bar%2?.13:.045,s%4===0?.095:.055,6500);
    if(!intro&&s%2===1)this.hiss(swung,.025,.035,4400);
    const pattern=BASS[(bar+section)%BASS.length],offset=pattern[s];
    if(offset>=0&&(!breakdown||s%4===0))this.bass(root+offset,swung,STEP*(s%4===0?1.7:.85),s%4===0?1:.85);
    if([2,7,10,15].includes(s)&&!intro)this.clav(chord[(bar+s)%4]+12,swung,breakdown?.45:1);
    if(s===0||s===9)this.keys(chord.map(n=>n+12),t,s===0?.65:.3,breakdown?1.2:.8);
    if(!intro&&!breakdown&&[1,2,4,5].includes(section)&&((bar%4===0&&s===6)||(bar%4===2&&s===14)))this.horn(chord.map(n=>n+12),swung,.85);
    if(section===2||section===5){const riff=[0,3,7,10,12,10,7,3];if([3,6,11,14].includes(s)){const n=60+riff[(Math.floor(s/2)+bar)%8];this.oscillator(hz(n),swung,.16,.07,'triangle');this.oscillator(hz(n),swung+.19,.13,.018,'sine');}}
    if(fill&&s>=12&&!breakdown){this.oscillator(150-(s-12)*22,swung,.12,.12,'sine');}
  }
  fx(type){if(!this.ctx||!this.enabled.effects||this.ctx.state!=='running')return;const t=this.ctx.currentTime,b=this.effects;
    if(type==='pickup'){this.hiss(t,.04,.13,1700,b);this.oscillator(310,t,.055,.18,'triangle',b);this.oscillator(620,t+.045,.09,.09,'sine',b);}
    else if(type==='delivery'){[60,64,67,72].forEach((n,i)=>this.oscillator(hz(n),t+i*.045,.25,.12,'triangle',b));this.hiss(t,.08,.055,3000,b);}
    else if(type==='bump'){const o=this.oscillator(100,t,.18,.3,'sine',b);o.frequency.exponentialRampToValueAtTime(42,t+.16);this.hiss(t,.09,.13,650,b);}
    else this.oscillator(510,t,.035,.08,'sine',b);
  }
  status(){return {state:this.ctx?.state||'locked',running:!!this.timer,bar:Math.floor(this.step/16),events:this.events,music:this.enabled.music,effects:this.enabled.effects};}
}
