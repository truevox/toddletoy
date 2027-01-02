import {WaterWorld,COLS,ROWS,STEP,FLOAT_LIMIT} from './model.js';
import {AudioEngine} from '../../game/audio/AudioEngine.js';
import {EventGate} from '../../game/audio/EventGate.js';
import {build,noteParts} from '../../game/audio/SoundRecipes.js';
import {noteFreq} from '../../game/audio/Scale.js';

const CSS=`
#water-table{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;gap:6px;padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box;background:#284e66;color:#fff7e7;font-family:Arial,sans-serif;overflow:auto;overscroll-behavior:contain}
#water-table *{box-sizing:border-box}
#water-table header,#water-table .wt-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex-shrink:0}
#water-table h1{font-size:clamp(1.2rem,4vw,2rem);margin:0 auto 0 0}
#water-table button{font:inherit;min-width:44px;min-height:44px;padding:5px 10px;border:1px solid #a6cddd;border-radius:12px;background:#386d88;color:white;cursor:pointer;touch-action:manipulation}
#water-table button[aria-pressed=true]{background:#d2f5ff;color:#214459;font-weight:bold}
#water-table button:disabled{opacity:.45}
#water-table button:focus-visible,#water-table .wt-board:focus-visible{outline:3px solid #ffe4a3;outline-offset:2px}
#water-table .wt-board{position:relative;flex:1;min-height:150px;overflow:hidden;border:5px solid #90c7d3;border-radius:19px;box-shadow:inset 0 3px 7px #0005;background:#d5ddcb;touch-action:none;user-select:none}
#water-table canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#water-table .wt-help{margin:0;text-align:center;font-size:clamp(.76rem,2.3vw,.95rem);flex-shrink:0}
@media(max-height:500px){#water-table{padding:5px;gap:4px}#water-table .wt-help{font-size:.72rem}}
`;
function button(label,text){const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',label);b.textContent=text;return b;}
export class WaterTable{
    constructor(router,configManager){
        this.router=router;this.configManager=configManager;this.world=new WaterWorld();this.mode='pour';this.root=null;this.visible=false;this.pointers=new Map();this.raf=null;this.last=0;this.acc=0;this.cursor=null;this.engine=null;this.gate=new EventGate();
        this.resize=()=>this.layout();this.blur=()=>this.cancel();this.visibility=()=>{if(document.hidden){this.cancel();this.stop();this.engine?.stopAll();}else if(this.visible)this.wake();};
        this.frame=now=>{this.raf=null;if(!this.visible||document.hidden)return;this.acc+=this.last?Math.min(.05,(now-this.last)/1000):0;this.last=now;
            while(this.acc>=STEP){for(const d of this.pointers.values())if(d.mode==='pour'||d.mode==='drain')this.world.brush(d.p.x,d.p.y,d.mode,.045);this.world.step();this.acc-=STEP;}
            this.draw();this.raf=requestAnimationFrame(this.frame);
        };
    }
    build(){
        const root=document.createElement('section');root.id='water-table';root.setAttribute('aria-label','Water Table');const style=document.createElement('style');style.textContent=CSS;root.append(style);
        const h=document.createElement('header'),title=document.createElement('h1');title.textContent='🌊 Water Table';
        const back=button('Back to toy box','← Back');back.onclick=()=>this.router.navigate('/');
        const reset=button('Reset water table','↻ Reset');reset.onclick=()=>{this.cancel();this.world.reset();this.cursor=null;this.draw();};
        h.append(back,title,reset);root.append(h);
        const tools=document.createElement('div');tools.className='wt-tools';tools.setAttribute('role','group');tools.setAttribute('aria-label','Water tools');
        this.tools=[];
        for(const [mode,label,text] of [['pour','Pour water','💧 Pour'],['dam','Build dam','▰ Dam'],['channel','Dig channel or erase dam','〰 Channel'],['drain','Drain water','◉ Drain'],['boat','Place or move boat','⛵ Boat'],['duck','Place or move duck','🦆 Duck']]){
            const b=button(label,text);b.dataset.mode=mode;b.onclick=()=>this.select(mode);tools.append(b);this.tools.push(b);
        }
        const flat=button('Empty water','↧ Empty');flat.onclick=()=>{this.cancel();this.world.clearWater();this.draw();};
        const remove=button('Remove floating toys','✕ Toys');remove.onclick=()=>{this.cancel();this.world.floats=[];this.draw();};this.remove=remove;
        tools.append(flat,remove);root.append(tools);
        const board=document.createElement('div');board.className='wt-board';board.tabIndex=0;board.setAttribute('role','group');board.setAttribute('aria-label','Water playground. Arrow keys move the tool; Space applies it.');
        this.canvas=document.createElement('canvas');this.canvas.setAttribute('aria-hidden','true');board.append(this.canvas);this.ctx=this.canvas.getContext('2d');
        this.terrain=document.createElement('canvas');this.terrain.width=COLS;this.terrain.height=ROWS;this.terrainCtx=this.terrain.getContext('2d');this.pixels=this.terrainCtx.createImageData(COLS,ROWS);
        this.board=board;board.addEventListener('pointerdown',e=>this.down(e));board.addEventListener('pointermove',e=>this.move(e));
        for(const event of ['pointerup','pointercancel','lostpointercapture'])board.addEventListener(event,e=>this.up(e.pointerId));
        board.addEventListener('keydown',e=>this.key(e));board.addEventListener('blur',()=>{this.cursor=null;this.draw();});
        const help=document.createElement('p');help.className='wt-help';help.textContent='Build dams on dry ground, dig channels, pour water and float little toys.';
        root.append(board,help);document.body.append(root);this.root=root;this.select('pour');
    }
    select(mode){this.cancel();this.mode=mode;for(const b of this.tools)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));this.draw();}
    pos(e){const r=this.board.getBoundingClientRect();return {x:e.clientX-r.left-this.board.clientLeft,y:e.clientY-r.top-this.board.clientTop};}
    action(p){
        if(this.mode==='boat'||this.mode==='duck'){
            const existing=[...this.world.floats].reverse().find(b=>!b.held&&Math.hypot(b.x-p.x,b.y-p.y)<=23);
            const b=existing||this.world.addFloat(p.x,p.y,this.mode);if(b){b.held=true;this.world.moveFloat(b,p.x,p.y);if(!existing)this.sound(b.id,80);}
            return b;
        }
        this.world.brush(p.x,p.y,this.mode,this.mode==='pour'?.8:.36);
        if(this.mode==='pour')this.sound(0,65);
        return null;
    }
    down(e){if(e.button!==0&&e.pointerType==='mouse')return;e.preventDefault();this.cursor=null;const p=this.pos(e),b=this.action(p);this.pointers.set(e.pointerId,{p,b,mode:this.mode});this.board.setPointerCapture(e.pointerId);this.draw();}
    move(e){const d=this.pointers.get(e.pointerId);if(!d)return;e.preventDefault();const p=this.pos(e);if(d.b)this.world.moveFloat(d.b,p.x,p.y);else if(!['boat','duck'].includes(d.mode))this.world.stroke(d.p,p,d.mode);d.p=p;this.draw();}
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
        const w=this.world,out=this.pixels.data;
        for(let k=0;k<COLS*ROWS;k++){
            const d=w.depth[k],bed=w.bed[k],grain=(k*13%9)-4;
            if(w.wall[k]){out[k*4]=143+grain;out[k*4+1]=110+grain;out[k*4+2]=79+grain;}
            else if(d>.009){
                const t=Math.min(1,d*1.6),flow=Math.min(1,Math.hypot(w.fx[k],w.fy[k])*12);
                out[k*4]=128-84*t+flow*30;out[k*4+1]=204-58*t+flow*22;out[k*4+2]=226-20*t+flow*18;
            }else{out[k*4]=214+bed*45+grain;out[k*4+1]=222+bed*40+grain;out[k*4+2]=194+bed*35+grain;}
            out[k*4+3]=255;
        }
        this.terrainCtx.putImageData(this.pixels,0,0);
    }
    draw(){
        if(!this.ctx)return;this.paintTerrain();
        const ctx=this.ctx,w=this.world.width,h=this.world.height;ctx.clearRect(0,0,w,h);ctx.imageSmoothingEnabled=false;ctx.drawImage(this.terrain,0,0,w,h);
        for(const f of this.world.floats){
            ctx.save();ctx.translate(f.x,f.y);
            if(f.kind==='boat'){
                ctx.rotate(f.angle);ctx.fillStyle='#fff5d6';ctx.strokeStyle='#965c39';ctx.lineWidth=2;
                ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(-9,-9);ctx.lineTo(-14,-5);ctx.lineTo(-14,5);ctx.lineTo(-9,9);ctx.closePath();ctx.fill();ctx.stroke();
                ctx.fillStyle='#df7659';ctx.fillRect(-5,-5,10,10);
            }else{
                ctx.fillStyle='#e5b83a';ctx.beginPath();ctx.ellipse(-2,3,12,9,0,0,Math.PI*2);ctx.fill();
                ctx.fillStyle='#ffe47f';ctx.beginPath();ctx.arc(6,-4,7,0,Math.PI*2);ctx.fill();
                ctx.fillStyle='#ec8750';ctx.fillRect(11,-4,6,4);ctx.fillStyle='#41362a';ctx.beginPath();ctx.arc(8,-6,1.5,0,Math.PI*2);ctx.fill();
            }
            ctx.restore();
        }
        if(this.cursor){ctx.beginPath();ctx.arc(this.cursor.x,this.cursor.y,18,0,Math.PI*2);ctx.strokeStyle='#214459';ctx.lineWidth=2;ctx.setLineDash([4,3]);ctx.stroke();ctx.setLineDash([]);}
        this.remove.disabled=!this.world.floats.length;
        for(const b of this.tools.filter(b=>['boat','duck'].includes(b.dataset.mode)))b.title=this.world.floats.length>=FLOAT_LIMIT?'Move existing toys or remove some':'Place or move a floating toy';
    }
    layout(){const w=this.board.clientWidth,h=this.board.clientHeight;if(!w||!h)return;this.cancel();this.world.resize(w,h);const dpr=Math.min(2,window.devicePixelRatio||1);this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);this.ctx.setTransform(this.canvas.width/w,0,0,this.canvas.height/h,0,0);this.draw();}
    wake(){if(this.raf===null&&this.visible&&!document.hidden){this.last=0;this.acc=0;this.raf=requestAnimationFrame(this.frame);}}
    stop(){if(this.raf!==null)cancelAnimationFrame(this.raf);this.raf=null;this.last=0;this.acc=0;}
    show(){if(!this.root)this.build();if(this.visible)return;this.visible=true;this.root.style.display='flex';this.engine=new AudioEngine({getConfig:()=>this.configManager?.getAudioConfig()||{volume:10,mute:false},gestureTarget:this.root});this.gate.reset();this.layout();this.observer=new ResizeObserver(this.resize);this.observer.observe(this.board);window.addEventListener('blur',this.blur);document.addEventListener('visibilitychange',this.visibility);this.wake();}
    hide(){if(!this.visible)return;this.visible=false;this.cancel();this.stop();this.observer?.disconnect();this.engine?.destroy();this.engine=null;window.removeEventListener('blur',this.blur);document.removeEventListener('visibilitychange',this.visibility);this.root.style.display='none';}
}
