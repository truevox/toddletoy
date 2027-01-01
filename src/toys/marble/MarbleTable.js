import {MarbleWorld,STEP,BALL_LIMIT,PIECE_LIMIT,pieceGeometry,closestPoint} from './physics.js';
import {AudioEngine} from '../../game/audio/AudioEngine.js';
import {EventGate} from '../../game/audio/EventGate.js';
import {build,noteParts} from '../../game/audio/SoundRecipes.js';
import {noteFreq} from '../../game/audio/Scale.js';

const CSS=`
#marble-table{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;gap:6px;padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box;background:#2c3a50;color:white;font-family:Arial,sans-serif;overflow:auto;overscroll-behavior:contain}
#marble-table *{box-sizing:border-box}
#marble-table header,#marble-table .mb-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex-shrink:0}
#marble-table h1{font-size:clamp(1.2rem,4vw,2rem);margin:0 auto 0 0}
#marble-table button{font:inherit;min-width:44px;min-height:44px;color:white;background:#405777;border:1px solid #90a7c2;border-radius:12px;padding:5px 9px;cursor:pointer;touch-action:manipulation;user-select:none}
#marble-table .mb-tools button[data-kind]{background:#405c76;border-color:#b3c9db}
#marble-table .mb-tools button[aria-pressed=true]{background:#ffe2a0;color:#453319;border-color:#fff1c6;font-weight:bold}
#marble-table button:disabled{opacity:.4}
#marble-table button:focus-visible{outline:3px solid #ffca51;outline-offset:2px}
#marble-table .mb-board{position:relative;flex:1;min-height:150px;border:3px solid #859fbe;border-radius:16px;background:radial-gradient(ellipse at 35% 15%,#fff5df,#ebd9b9);overflow:hidden;touch-action:none;user-select:none}
#marble-table canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#marble-table .mb-handle{position:absolute;width:44px;height:44px;transform:translate(-50%,-50%);border:1px dashed transparent;border-radius:50%;background:transparent;padding:0;touch-action:none;color:transparent}
#marble-table .mb-handle[data-kind=marble]{min-height:44px;min-width:44px}
#marble-table .mb-handle[aria-pressed=true]{border:2px dashed #a87314;background:#ffdc5920}
#marble-table .mb-help{font-size:clamp(.76rem,2.3vw,.95rem);text-align:center;margin:0;color:#e0eafa;flex-shrink:0}
@media(max-height:500px){#marble-table{gap:4px;padding:5px}#marble-table .mb-help{font-size:.72rem}}
`;
const COLORS=['#ed6262','#3889d7','#5cb987','#a687df','#f8ad46','#df78ae'];
function button(cls,label,text){const b=document.createElement('button');b.type='button';b.className=cls;b.setAttribute('aria-label',label);b.textContent=text;return b;}
export class MarbleTable{
    constructor(router,configManager){
        this.router=router;this.configManager=configManager;this.engine=null;this.gate=new EventGate();this.rings=[];this.world=new MarbleWorld();this.root=null;this.visible=false;this.selected=null;this.drags=new Map();this.handles=new Map();this.raf=null;this.last=0;this.acc=0;
        this.resize=()=>this.layout();this.blur=()=>this.cancelDrags();this.visibility=()=>{if(document.hidden){this.cancelDrags();this.stopLoop();this.engine?.stopAll();}else if(this.visible)this.startLoop();};
        this.frame=now=>{this.raf=null;if(!this.visible||document.hidden)return;this.acc+=this.last?Math.min(.05,(now-this.last)/1000):0;this.last=now;while(this.acc>=STEP){const hit=this.world.step();if(hit)this.impact(hit);this.acc-=STEP;}this.draw();this.raf=requestAnimationFrame(this.frame);};
    }
    build(){
        const root=document.createElement('section');root.id='marble-table';root.setAttribute('aria-label','Marble Table');
        const style=document.createElement('style');style.textContent=CSS;root.append(style);
        const h=document.createElement('header'),title=document.createElement('h1');title.textContent='🔴 Marble Table';
        const back=button('mb-back','Back to toy box','← Back');back.onclick=()=>this.router.navigate('/');
        const reset=button('mb-reset','Reset marble table','↻ Reset');reset.onclick=()=>{this.cancelDrags();this.world.reset();this.selected=null;this.rings=[];this.engine?.stopAll();this.rebuild();};
        h.append(back,title,reset);root.append(h);
        const tools=document.createElement('div');tools.className='mb-tools';tools.setAttribute('role','group');tools.setAttribute('aria-label','Marble tools');
        this.addButtons=[];
        for(const [kind,label,text] of [['ball','Drop marble','🔴 Marble'],['ramp','Add ramp','╱ Ramp'],['curve','Add curved track','⌣ Curve'],['funnel','Add funnel','▽ Funnel'],['bumper','Add bumper','● Bumper']]){
            const b=button('mb-add',label,text);b.dataset.kind=kind;b.onclick=()=>this.add(kind);tools.append(b);this.addButtons.push(b);
        }
        this.left=button('mb-rotate','Rotate selected piece left','↶');this.left.onclick=()=>{this.world.rotate(this.selected,-Math.PI/12);this.draw();};
        this.right=button('mb-rotate','Rotate selected piece right','↷');this.right.onclick=()=>{this.world.rotate(this.selected,Math.PI/12);this.draw();};
        this.remove=button('mb-remove','Remove selected object','✕');this.remove.onclick=()=>{if(this.selected){this.world.remove(this.selected);this.selected=null;this.rebuild();}};
        this.again=button('mb-again','Return all marbles to top','↑ Again');this.again.onclick=()=>{this.world.returnAll();this.draw();};
        this.loop=button('mb-loop','Continuous marble return','⟳ Loop');this.loop.onclick=()=>{this.world.loop=!this.world.loop;this.draw();};
        tools.append(this.left,this.right,this.remove,this.again,this.loop);root.append(tools);
        this.board=document.createElement('div');this.board.className='mb-board';this.board.setAttribute('role','group');this.board.setAttribute('aria-label','Marble playground');
        this.canvas=document.createElement('canvas');this.canvas.setAttribute('aria-hidden','true');this.board.append(this.canvas);this.ctx=this.canvas.getContext('2d');
        this.board.addEventListener('pointerdown',e=>this.startDrag(e));this.board.addEventListener('pointermove',e=>this.drag(e));
        for(const n of ['pointerup','pointercancel','lostpointercapture'])this.board.addEventListener(n,e=>this.endDrag(e.pointerId));
        const help=document.createElement('p');help.className='mb-help';help.textContent='Drag and turn tracks. Drop marbles or send them up again!';
        root.append(this.board,help);document.body.append(root);this.root=root;this.rebuild();
    }
    add(kind){
        const n=this.world.pieces.length;
        const p=kind==='ball'?this.world.addBall(this.world.width*(.18+(this.world.balls.length%5)*.12),14):this.world.addPiece(kind,this.world.width*(.25+(n%5)*.12),this.world.height*.4,kind==='ramp'?.3:0);
        if(!p)return;if(kind!=='ball')this.selected=p;this.rebuild();
    }
    objects(){return [...this.world.pieces,...this.world.balls];}
    rebuild(){
        this.cancelDrags();for(const b of this.handles.values())b.remove();this.handles.clear();
        for(const p of this.objects()){
            const b=button('mb-handle',(p.kind||'marble')+' — drag or use arrow keys','');
            b.dataset.id=String(p.id);b.dataset.kind=p.kind||'marble';
            b.onclick=e=>{if(e.detail===0){this.selected=p;this.draw();}};
            b.onkeydown=e=>{
                const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!dir)return;
                e.preventDefault();this.selected=p;this.world.move(p,p.x+dir[0]*15,p.y+dir[1]*15);this.draw();
            };
            this.handles.set(p.id,b);this.board.append(b);
        }
        this.draw();
    }
    impact(hit){
        if(!this.gate.allow('bounce',hit.id))return;
        const strength=Math.min(1,hit.strength/300),noteIndex=hit.id%8;
        const spec=build('bounce',{kind:'shape',noteIndex,pan:0,priority:1},.13+.19*strength,noteParts('number',noteFreq(noteIndex),{decayScale:.22}));
        this.engine?.play(spec);
        if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
            this.rings.push({...hit,at:performance.now()});if(this.rings.length>12)this.rings.shift();
        }
    }
    draw(){
        const ctx=this.ctx,w=this.world.width,h=this.world.height;
        if(ctx){
            ctx.clearRect(0,0,w,h);
            ctx.fillStyle='#bda78445';
            for(let x=20;x<w;x+=24)for(let y=20;y<h;y+=24){ctx.beginPath();ctx.arc(x,y,1.4,0,Math.PI*2);ctx.fill();}
            ctx.lineCap='round';ctx.lineJoin='round';
            for(const p of this.world.pieces){
                const g=pieceGeometry(p),color=p.kind==='funnel'?'#e6a447':p.kind==='curve'?'#72bba1':'#6a9fdb';
                if(g.circle){
                    ctx.beginPath();ctx.arc(g.circle.x,g.circle.y,g.circle.r,0,2*Math.PI);ctx.fillStyle='#ee876d';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#a35345';ctx.stroke();ctx.beginPath();ctx.arc(g.circle.x,g.circle.y,g.circle.r*.48,0,2*Math.PI);ctx.fillStyle='#ffc1a0';ctx.fill();
                }
                if(g.lines.length){
                    ctx.beginPath();
                    for(let i=0;i<g.lines.length;i++){
                        const s=g.lines[i];if(!g.curve||i===0)ctx.moveTo(s.ax,s.ay);ctx.lineTo(s.bx,s.by);
                    }
                    ctx.strokeStyle='#314d6a';ctx.lineWidth=10;ctx.stroke();
                    ctx.strokeStyle=color;ctx.lineWidth=6;ctx.stroke();
                    ctx.strokeStyle='#ffffff65';ctx.lineWidth=2;ctx.stroke();
                }
                ctx.beginPath();ctx.arc(p.x,p.y,4,0,2*Math.PI);ctx.fillStyle='#52677d';ctx.fill();
            }
            const now=performance.now();this.rings=this.rings.filter(r=>now-r.at<300);
            for(const ring of this.rings){const t=(now-ring.at)/300;ctx.beginPath();ctx.arc(ring.x,ring.y,4+t*18,0,Math.PI*2);ctx.strokeStyle='rgba(255,255,255,'+(1-t)*.85+')';ctx.lineWidth=2;ctx.stroke();}
            for(const b of this.world.balls){
                const g=ctx.createRadialGradient(b.x-3,b.y-4,1,b.x,b.y,b.r);
                g.addColorStop(0,'#ffffff');g.addColorStop(.45,COLORS[b.id%COLORS.length]);g.addColorStop(1,'#304e70');
                ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,2*Math.PI);ctx.fillStyle=g;ctx.fill();
                ctx.strokeStyle='#ffffffa0';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(b.x,b.y,b.r*.58,b.spin,b.spin+1.6);ctx.stroke();
            }
        }
        for(const p of this.objects()){const b=this.handles.get(p.id);if(!b)continue;b.style.left=p.x+'px';b.style.top=p.y+'px';const sel=String(this.selected===p);if(b.getAttribute('aria-pressed')!==sel)b.setAttribute('aria-pressed',sel);}
        const rot=!!this.selected?.kind&&this.selected.kind!=='bumper';this.left.disabled=this.right.disabled=!rot;this.remove.disabled=!this.selected;this.again.disabled=!this.world.balls.length;this.loop.setAttribute('aria-pressed',String(this.world.loop));
        for(const b of this.addButtons)b.disabled=b.dataset.kind==='ball'?this.world.balls.length>=BALL_LIMIT:this.world.pieces.length>=PIECE_LIMIT;
    }
    point(e){const r=this.board.getBoundingClientRect();return {x:e.clientX-r.left-this.board.clientLeft,y:e.clientY-r.top-this.board.clientTop};}
    hit(x,y){
        for(const p of [...this.world.balls].reverse())if(!p.held&&Math.hypot(x-p.x,y-p.y)<22)return p;
        for(const p of [...this.world.pieces].reverse()){
            if(p.held)continue;const g=pieceGeometry(p);
            if(g.circle&&Math.hypot(x-p.x,y-p.y)<g.circle.r+8)return p;
            if(g.lines.some(s=>{const [a,b]=closestPoint(x,y,s);return Math.hypot(x-a,y-b)<17;}))return p;
        }
        return null;
    }
    startDrag(e){
        if(!this.visible||e.button!==0||this.drags.has(e.pointerId))return;
        const {x,y}=this.point(e),id=Number(e.target.closest('.mb-handle')?.dataset.id);
        const p=this.objects().find(o=>o.id===id&&!o.held)||this.hit(x,y);if(!p)return;
        e.preventDefault();this.selected=p;p.held=true;this.drags.set(e.pointerId,{p,dx:x-p.x,dy:y-p.y});
        try{this.board.setPointerCapture(e.pointerId);}catch{/* synthetic */}
        this.draw();
    }
    drag(e){const d=this.drags.get(e.pointerId);if(!d)return;const {x,y}=this.point(e);this.world.move(d.p,x-d.dx,y-d.dy);this.draw();}
    endDrag(id){const d=this.drags.get(id);if(d)d.p.held=false;this.drags.delete(id);}
    cancelDrags(){for(const id of [...this.drags.keys()]){this.endDrag(id);try{if(this.board?.hasPointerCapture(id))this.board.releasePointerCapture(id);}catch{/* detached */}}this.world.releaseAll();}
    layout(){
        if(!this.visible||!this.board)return;const w=this.board.clientWidth,h=this.board.clientHeight;if(!(w>0&&h>0))return;
        this.world.resize(w,h);const dpr=Math.min(2,window.devicePixelRatio||1);this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);this.ctx?.setTransform(this.canvas.width/w,0,0,this.canvas.height/h,0,0);this.draw();
    }
    startLoop(){if(this.raf===null){this.last=0;this.acc=0;this.raf=requestAnimationFrame(this.frame);}}
    stopLoop(){if(this.raf!==null)cancelAnimationFrame(this.raf);this.raf=null;this.last=0;this.acc=0;}
    show(){if(this.visible)return;if(!this.root)this.build();this.visible=true;this.root.style.display='flex';this.engine=new AudioEngine({getConfig:()=>this.configManager?.getAudioConfig()||{volume:10,mute:false},gestureTarget:this.root});this.gate.reset();this.layout();window.addEventListener('resize',this.resize);window.addEventListener('blur',this.blur);document.addEventListener('visibilitychange',this.visibility);if(typeof ResizeObserver!=='undefined'){this.observer=new ResizeObserver(this.resize);this.observer.observe(this.board);}if(!document.hidden)this.startLoop();}
    hide(){this.visible=false;this.stopLoop();this.cancelDrags();this.engine?.destroy();this.engine=null;this.rings=[];this.observer?.disconnect();this.observer=null;window.removeEventListener('resize',this.resize);window.removeEventListener('blur',this.blur);document.removeEventListener('visibilitychange',this.visibility);if(this.root)this.root.style.display='none';}
    destroy(){this.hide();this.root?.remove();this.root=null;this.handles.clear();}
}
