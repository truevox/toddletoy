import {BuildingWorld,STEP,LIMIT} from './model.js';
import {AudioEngine} from '../../game/audio/AudioEngine.js';
import {EventGate} from '../../game/audio/EventGate.js';
import {build,noteParts} from '../../game/audio/SoundRecipes.js';
import {noteFreq} from '../../game/audio/Scale.js';
const CSS=`
#building-table{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;gap:6px;padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box;background:#354e57;color:#f9f2df;font-family:Arial,sans-serif;overflow:auto;overscroll-behavior:contain}
#building-table *{box-sizing:border-box}
#building-table header,#building-table .bd-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex-shrink:0}
#building-table h1{font-size:clamp(1.2rem,4vw,2rem);margin:0 auto 0 0}
#building-table button{font:inherit;min-width:44px;min-height:44px;padding:5px 9px;border:1px solid #a9c5c9;border-radius:12px;background:#4d6d76;color:#fff;cursor:pointer;touch-action:manipulation}
#building-table button[aria-pressed=true]{background:#ffdda3;color:#503922}
#building-table button:disabled{opacity:.45}
#building-table button:focus-visible{outline:3px solid #ffda80;outline-offset:2px}
#building-table .bd-board{position:relative;flex:1;min-height:150px;overflow:hidden;border:4px solid #9baea5;border-radius:16px;background:linear-gradient(#eff3e7,#cfdfd8 70%,#e5c9a1);touch-action:none;user-select:none}
#building-table canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#building-table .bd-handle{position:absolute;width:44px;height:44px;transform:translate(-50%,-50%);border:0;border-radius:50%;padding:0;background:transparent;color:transparent;touch-action:none}
#building-table .bd-handle[aria-pressed=true]{background:transparent;border:2px dashed #76511d}
#building-table .bd-help{margin:0;text-align:center;font-size:clamp(.76rem,2.3vw,.95rem);flex-shrink:0}
@media(max-height:500px){#building-table{padding:5px;gap:4px}#building-table .bd-help{font-size:.72rem}}
`;
function button(label,text){const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',label);b.textContent=text;return b;}
export class BuildingTable{
    constructor(router,configManager){
        this.router=router;this.configManager=configManager;this.world=new BuildingWorld();this.root=null;this.visible=false;this.selected=null;this.drags=new Map();this.handles=new Map();this.raf=null;this.last=0;this.acc=0;this.engine=null;this.gate=new EventGate();
        this.resize=()=>this.layout();this.blur=()=>this.cancel();this.visibility=()=>{if(document.hidden){this.cancel();this.stop();this.engine?.stopAll();}else if(this.visible)this.wake();};
        this.frame=now=>{this.raf=null;if(!this.visible||document.hidden)return;this.acc+=this.last?Math.min(50,now-this.last):0;this.last=now;while(this.acc>=STEP){const hit=this.world.step();if(hit)this.sound(hit);this.acc-=STEP;}this.draw();this.raf=requestAnimationFrame(this.frame);};
    }
    build(){
        const root=document.createElement('section');root.id='building-table';root.setAttribute('aria-label','Building Table');const style=document.createElement('style');style.textContent=CSS;root.append(style);
        const head=document.createElement('header'),title=document.createElement('h1');title.textContent='🧱 Building Table';
        const back=button('Back to toy box','← Back');back.onclick=()=>this.router.navigate('/');
        const reset=button('Reset building table','↻ Reset');reset.onclick=()=>{this.cancel();this.world.reset();this.selected=null;this.engine?.stopAll();this.rebuild();};
        head.append(back,title,reset);root.append(head);
        const tools=document.createElement('div');tools.className='bd-tools';tools.setAttribute('role','group');tools.setAttribute('aria-label','Building tools');this.addButtons=[];
        for(const [kind,label,text] of [['block','Add block','■ Block'],['beam','Add beam','▬ Beam'],['triangle','Add triangle','▲ Roof'],['wheel','Add round block','● Round'],['pillar','Add pillar','▮ Pillar']]){
            const b=button(label,text);b.onclick=()=>this.add(kind);b.dataset.kind=kind;tools.append(b);this.addButtons.push(b);
        }
        this.left=button('Rotate selected block left','↶');this.left.onclick=()=>{this.world.rotate(this.selected,-Math.PI/12);this.draw();};
        this.right=button('Rotate selected block right','↷');this.right.onclick=()=>{this.world.rotate(this.selected,Math.PI/12);this.draw();};
        this.remove=button('Remove selected block','✕');this.remove.onclick=()=>{this.cancel();this.world.remove(this.selected);this.selected=null;this.rebuild();};
        const tumble=button('Tumble blocks','💥 Tumble');tumble.onclick=()=>{this.cancel();this.world.tumble();this.draw();};
        tools.append(this.left,this.right,this.remove,tumble);root.append(tools);
        this.board=document.createElement('div');this.board.className='bd-board';this.board.setAttribute('role','group');this.board.setAttribute('aria-label','Block playground');
        this.canvas=document.createElement('canvas');this.canvas.setAttribute('aria-hidden','true');this.ctx=this.canvas.getContext('2d');this.board.append(this.canvas);
        this.board.addEventListener('pointerdown',e=>this.down(e));this.board.addEventListener('pointermove',e=>this.move(e));
        for(const event of ['pointerup','pointercancel','lostpointercapture'])this.board.addEventListener(event,e=>this.up(e.pointerId));
        const help=document.createElement('p');help.className='bd-help';help.textContent='Pick blocks, stack them, turn them and knock them down. Build anything!';
        root.append(this.board,help);document.body.append(root);this.root=root;this.rebuild();
    }
    add(kind){const p=this.world.add(kind,this.world.width*(.25+(this.world.pieces.length%5)*.125),this.world.unit);if(!p)return;this.selected=p;this.rebuild();}
    rebuild(){
        for(const [id,b] of this.handles)if(!this.world.pieces.some(p=>p.id===id)){b.remove();this.handles.delete(id);}
        for(const p of this.world.pieces){
            if(this.handles.has(p.id))continue;
            const b=button(p.kind+' — drag or use arrow keys','');b.className='bd-handle';b.dataset.id=String(p.id);b.dataset.kind=p.kind;
            b.onclick=e=>{if(e.detail===0){this.selected=p;this.draw();}};
            b.onkeydown=e=>{const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!dir)return;e.preventDefault();this.selected=p;this.world.place(p,p.body.position.x+dir[0]*14,p.body.position.y+dir[1]*14);this.draw();};
            this.handles.set(p.id,b);this.board.append(b);
        }
        this.draw();
    }
    pos(e){const r=this.board.getBoundingClientRect();return {x:e.clientX-r.left-this.board.clientLeft,y:e.clientY-r.top-this.board.clientTop};}
    down(e){if(e.pointerType==='mouse'&&e.button!==0)return;const q=this.pos(e),id=e.target.dataset.id,p=this.world.at(q.x,q.y)||this.world.pieces.find(p=>String(p.id)===id);if(!p||!this.world.grab(p))return;e.preventDefault();this.selected=p;this.drags.set(e.pointerId,{p,dx:q.x-p.body.position.x,dy:q.y-p.body.position.y});this.board.setPointerCapture(e.pointerId);this.draw();}
    move(e){const d=this.drags.get(e.pointerId);if(!d)return;e.preventDefault();const q=this.pos(e);this.world.place(d.p,q.x-d.dx,q.y-d.dy);this.draw();}
    up(id){const d=this.drags.get(id);if(!d)return;this.drags.delete(id);this.world.release(d.p);if(this.board.hasPointerCapture(id))this.board.releasePointerCapture(id);}
    cancel(){for(const id of [...this.drags.keys()])this.up(id);}
    sound(hit){if(!this.gate.allow('bounce',hit.id))return;const noteIndex=hit.id%8;this.engine?.play(build('bounce',{kind:'shape',noteIndex,priority:1,pan:0},.12+.14*Math.min(1,hit.strength/10),noteParts('number',noteFreq(noteIndex),{decayScale:.22})));}
    draw(){
        if(!this.ctx)return;
        const ctx=this.ctx,w=this.world.width,h=this.world.height;ctx.clearRect(0,0,w,h);
        ctx.fillStyle='#95795444';ctx.fillRect(0,h-6,w,6);
        for(const p of this.world.pieces){
            const b=p.body,v=b.vertices;
            const path=()=>{ctx.beginPath();if(p.kind==='wheel'){ctx.arc(b.position.x,b.position.y,b.circleRadius,0,Math.PI*2);}else{v.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();}};
            ctx.save();ctx.shadowColor='#3e423c44';ctx.shadowBlur=3;ctx.shadowOffsetY=3;path();ctx.fillStyle=p.color;ctx.fill();ctx.restore();
            path();ctx.strokeStyle='#473e3544';ctx.lineWidth=2;ctx.stroke();
            ctx.save();path();ctx.clip();const bounds=b.bounds,grad=ctx.createLinearGradient(bounds.min.x,bounds.min.y,bounds.max.x,bounds.max.y);grad.addColorStop(0,'#fff7');grad.addColorStop(.5,'#fff0');grad.addColorStop(1,'#483a3033');ctx.fillStyle=grad;ctx.fillRect(bounds.min.x,bounds.min.y,bounds.max.x-bounds.min.x,bounds.max.y-bounds.min.y);ctx.restore();
            if(p.kind==='wheel'){ctx.beginPath();ctx.moveTo(b.position.x,b.position.y);ctx.lineTo(b.position.x+Math.cos(b.angle)*b.circleRadius*.75,b.position.y+Math.sin(b.angle)*b.circleRadius*.75);ctx.lineWidth=3;ctx.strokeStyle='#fff8';ctx.stroke();}
            const el=this.handles.get(p.id);if(el){el.style.left=b.position.x+'px';el.style.top=b.position.y+'px';el.setAttribute('aria-pressed',String(p===this.selected));}
        }
        for(const b of this.addButtons)b.disabled=this.world.pieces.length>=LIMIT;
        for(const b of [this.left,this.right,this.remove])b.disabled=!this.selected;
    }
    layout(){const w=this.board.clientWidth,h=this.board.clientHeight;if(!w||!h)return;this.cancel();this.world.resize(w,h);const dpr=Math.min(2,window.devicePixelRatio||1);this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);this.ctx.setTransform(this.canvas.width/w,0,0,this.canvas.height/h,0,0);this.draw();}
    wake(){if(this.raf===null&&this.visible&&!document.hidden){this.last=0;this.acc=0;this.raf=requestAnimationFrame(this.frame);}}
    stop(){if(this.raf!==null)cancelAnimationFrame(this.raf);this.raf=null;this.last=0;this.acc=0;}
    show(){if(!this.root)this.build();if(this.visible)return;this.visible=true;this.root.style.display='flex';this.engine=new AudioEngine({getConfig:()=>this.configManager?.getAudioConfig()||{volume:10,mute:false},gestureTarget:this.root});this.gate.reset();this.layout();this.observer=new ResizeObserver(this.resize);this.observer.observe(this.board);window.addEventListener('blur',this.blur);document.addEventListener('visibilitychange',this.visibility);this.wake();}
    hide(){if(!this.visible)return;this.visible=false;this.cancel();this.stop();this.observer?.disconnect();this.engine?.destroy();this.engine=null;window.removeEventListener('blur',this.blur);document.removeEventListener('visibilitychange',this.visibility);this.root.style.display='none';}
}
