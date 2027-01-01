import {SandWorld,COLS,ROWS,STEP,BALL_LIMIT} from './model.js';
import {AudioEngine} from '../../game/audio/AudioEngine.js';
import {EventGate} from '../../game/audio/EventGate.js';
import {build,noteParts} from '../../game/audio/SoundRecipes.js';
import {noteFreq} from '../../game/audio/Scale.js';

const CSS=`
#sand-table{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;gap:6px;padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box;background:#5a493d;color:#fff7e7;font-family:Arial,sans-serif;overflow:auto;overscroll-behavior:contain}
#sand-table *{box-sizing:border-box}
#sand-table header,#sand-table .sd-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex-shrink:0}
#sand-table h1{font-size:clamp(1.2rem,4vw,2rem);margin:0 auto 0 0}
#sand-table button{font:inherit;min-width:44px;min-height:44px;padding:5px 10px;border:1px solid #d5bfa2;border-radius:12px;background:#82664f;color:white;cursor:pointer;touch-action:manipulation}
#sand-table button[aria-pressed=true]{background:#ffdda3;color:#563822;font-weight:bold}
#sand-table button:disabled{opacity:.45}
#sand-table button:focus-visible,#sand-table .sd-board:focus-visible{outline:3px solid #ffe4a3;outline-offset:2px}
#sand-table .sd-board{position:relative;flex:1;min-height:150px;overflow:hidden;border:5px solid #bd9368;border-radius:19px;box-shadow:inset 0 3px 7px #0005;background:#e6bf88;touch-action:none;user-select:none}
#sand-table canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#sand-table .sd-help{margin:0;text-align:center;font-size:clamp(.76rem,2.3vw,.95rem);flex-shrink:0}
@media(max-height:500px){#sand-table{padding:5px;gap:4px}#sand-table .sd-help{font-size:.72rem}}
`;
const colors=['#d85d55','#4a99d0','#5aa872','#9e7cc7','#e8aa42','#e279a4'];
function button(label,text){const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',label);b.textContent=text;return b;}
export class SandTable{
    constructor(router,configManager){
        this.router=router;this.configManager=configManager;this.world=new SandWorld();this.mode='dig';this.root=null;this.visible=false;this.pointers=new Map();this.raf=null;this.last=0;this.acc=0;this.cursor=null;this.engine=null;this.gate=new EventGate();
        this.resize=()=>this.layout();this.blur=()=>this.cancel();this.visibility=()=>{if(document.hidden){this.cancel();this.stop();this.engine?.stopAll();}else if(this.visible)this.wake();};
        this.frame=now=>{this.raf=null;if(!this.visible||document.hidden)return;this.acc+=this.last?Math.min(.05,(now-this.last)/1000):0;this.last=now;
            while(this.acc>=STEP){const hit=this.world.step();if(hit)this.sound(hit.id,hit.strength);this.acc-=STEP;}
            this.draw();this.raf=requestAnimationFrame(this.frame);
        };
    }
    build(){
        const root=document.createElement('section');root.id='sand-table';root.setAttribute('aria-label','Sand Table');const style=document.createElement('style');style.textContent=CSS;root.append(style);
        const h=document.createElement('header'),title=document.createElement('h1');title.textContent='🏖️ Sand Table';
        const back=button('Back to toy box','← Back');back.onclick=()=>this.router.navigate('/');
        const reset=button('Reset sand table','↻ Reset');reset.onclick=()=>{this.cancel();this.world.reset();this.cursor=null;this.draw();};
        h.append(back,title,reset);root.append(h);
        const tools=document.createElement('div');tools.className='sd-tools';tools.setAttribute('role','group');tools.setAttribute('aria-label','Sand tools');
        this.tools=[];
        for(const [mode,label,text] of [['dig','Draw a trench','〰 Draw'],['pile','Pile up sand','⛰ Pile'],['smooth','Smooth sand','✋ Smooth'],['ball','Place or move ball','🔴 Ball']]){
            const b=button(label,text);b.dataset.mode=mode;b.onclick=()=>this.select(mode);tools.append(b);this.tools.push(b);
        }
        const flat=button('Flatten sand','▱ Flatten');flat.onclick=()=>{this.world.flatten();this.draw();};
        const remove=button('Remove all balls','✕ Balls');remove.onclick=()=>{this.cancel();this.world.balls=[];this.draw();};this.remove=remove;
        tools.append(flat,remove);root.append(tools);
        const board=document.createElement('div');board.className='sd-board';board.tabIndex=0;board.setAttribute('role','group');board.setAttribute('aria-label','Sand playground. Arrow keys move the tool; Space applies it.');
        this.canvas=document.createElement('canvas');this.canvas.setAttribute('aria-hidden','true');board.append(this.canvas);this.ctx=this.canvas.getContext('2d');
        this.terrain=document.createElement('canvas');this.terrain.width=COLS;this.terrain.height=ROWS;this.terrainCtx=this.terrain.getContext('2d');this.pixels=this.terrainCtx.createImageData(COLS,ROWS);
        this.board=board;board.addEventListener('pointerdown',e=>this.down(e));board.addEventListener('pointermove',e=>this.move(e));
        for(const event of ['pointerup','pointercancel','lostpointercapture'])board.addEventListener(event,e=>this.up(e.pointerId));
        board.addEventListener('keydown',e=>this.key(e));board.addEventListener('blur',()=>{this.cursor=null;this.draw();});
        const help=document.createElement('p');help.className='sd-help';help.textContent='Draw valleys, pile hills, smooth the sand or roll balls down your slopes.';
        root.append(board,help);document.body.append(root);this.root=root;this.select('dig');
    }
    select(mode){this.cancel();this.mode=mode;for(const b of this.tools)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));this.draw();}
    pos(e){const r=this.board.getBoundingClientRect();return {x:e.clientX-r.left-this.board.clientLeft,y:e.clientY-r.top-this.board.clientTop};}
    action(p){
        if(this.mode==='ball'){
            const existing=[...this.world.balls].reverse().find(b=>!b.held&&Math.hypot(b.x-p.x,b.y-p.y)<=b.r+12);
            const b=existing||this.world.addBall(p.x,p.y);if(b){b.held=true;this.world.move(b,p.x,p.y);if(!existing)this.sound(b.id,80);}
            return b;
        }
        this.world.brush(p.x,p.y,this.mode);return null;
    }
    down(e){if(e.button!==0&&e.pointerType==='mouse')return;e.preventDefault();this.cursor=null;const p=this.pos(e),b=this.action(p);this.pointers.set(e.pointerId,{p,b,mode:this.mode});this.board.setPointerCapture(e.pointerId);this.draw();}
    move(e){const d=this.pointers.get(e.pointerId);if(!d)return;e.preventDefault();const p=this.pos(e);if(d.b)this.world.move(d.b,p.x,p.y);else if(d.mode!=='ball')this.world.stroke(d.p,p,d.mode);d.p=p;this.draw();}
    up(id){const d=this.pointers.get(id);if(d?.b)d.b.held=false;this.pointers.delete(id);if(this.board?.hasPointerCapture(id))this.board.releasePointerCapture(id);}
    cancel(){for(const id of [...this.pointers.keys()])this.up(id);}
    key(e){
        if(!this.cursor)this.cursor={x:this.world.width/2,y:this.world.height/2};
        const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
        if(dir){e.preventDefault();const next={x:Math.max(0,Math.min(this.world.width,this.cursor.x+dir[0]*16)),y:Math.max(0,Math.min(this.world.height,this.cursor.y+dir[1]*16))};this.cursor=next;}
        else if(e.key===' '||e.key==='Enter'){e.preventDefault();const b=this.action(this.cursor);if(b)b.held=false;}
        else return;this.draw();
    }
    sound(id,strength){if(!this.gate.allow('bounce',id))return;const noteIndex=id%8;this.engine?.play(build('bounce',{kind:'shape',noteIndex,pan:0,priority:1},.12+.12*Math.min(1,strength/180),noteParts('number',noteFreq(noteIndex),{decayScale:.25})));}
    paintTerrain(){
        const a=this.world.heights,out=this.pixels.data;
        for(let j=0;j<ROWS;j++)for(let i=0;i<COLS;i++){
            const k=j*COLS+i,h=a[k],gx=a[j*COLS+Math.min(i+1,COLS-1)]-a[j*COLS+Math.max(0,i-1)],gy=a[Math.min(j+1,ROWS-1)*COLS+i]-a[Math.max(0,j-1)*COLS+i];
            const light=Math.max(-36,Math.min(35,(-gx-gy)*100)),grain=((i*31+j*73+i*j*13)%11)-5,base=h*33+light+grain;
            out[k*4]=226+base;out[k*4+1]=185+base*.95;out[k*4+2]=126+base*.75;out[k*4+3]=255;
        }
        this.terrainCtx.putImageData(this.pixels,0,0);this.world.dirty=false;
    }
    draw(){
        if(!this.ctx)return;if(this.world.dirty)this.paintTerrain();
        const ctx=this.ctx,w=this.world.width,h=this.world.height;ctx.clearRect(0,0,w,h);ctx.imageSmoothingEnabled=true;ctx.drawImage(this.terrain,0,0,w,h);
        for(const b of this.world.balls){
            ctx.beginPath();ctx.ellipse(b.x+4,b.y+5,b.r+2,b.r*.8,0,0,Math.PI*2);ctx.fillStyle='#68492d55';ctx.fill();
            const grad=ctx.createRadialGradient(b.x-b.r*.4,b.y-b.r*.5,1,b.x,b.y,b.r);grad.addColorStop(0,'#fff9e7');grad.addColorStop(.35,colors[b.id%colors.length]);grad.addColorStop(1,'#63443a');
            ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,Math.PI*2);ctx.fillStyle=grad;ctx.fill();
        }
        if(this.cursor){ctx.beginPath();ctx.arc(this.cursor.x,this.cursor.y,18,0,Math.PI*2);ctx.strokeStyle='#44301e';ctx.lineWidth=2;ctx.setLineDash([4,3]);ctx.stroke();ctx.setLineDash([]);}
        this.remove.disabled=!this.world.balls.length;
        this.tools.find(b=>b.dataset.mode==='ball').title=this.world.balls.length>=BALL_LIMIT?'Move existing balls or remove some':'Place or move a ball';
    }
    layout(){const w=this.board.clientWidth,h=this.board.clientHeight;if(!w||!h)return;this.cancel();this.world.resize(w,h);const dpr=Math.min(2,window.devicePixelRatio||1);this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);this.ctx.setTransform(this.canvas.width/w,0,0,this.canvas.height/h,0,0);this.draw();}
    wake(){if(this.raf===null&&this.visible&&!document.hidden){this.last=0;this.acc=0;this.raf=requestAnimationFrame(this.frame);}}
    stop(){if(this.raf!==null)cancelAnimationFrame(this.raf);this.raf=null;this.last=0;this.acc=0;}
    show(){if(!this.root)this.build();if(this.visible)return;this.visible=true;this.root.style.display='flex';this.engine=new AudioEngine({getConfig:()=>this.configManager?.getAudioConfig()||{volume:10,mute:false},gestureTarget:this.root});this.gate.reset();this.layout();this.observer=new ResizeObserver(this.resize);this.observer.observe(this.board);window.addEventListener('blur',this.blur);document.addEventListener('visibilitychange',this.visibility);this.wake();}
    hide(){if(!this.visible)return;this.visible=false;this.cancel();this.stop();this.observer?.disconnect();this.engine?.destroy();this.engine=null;window.removeEventListener('blur',this.blur);document.removeEventListener('visibilitychange',this.visibility);this.root.style.display='none';}
}
