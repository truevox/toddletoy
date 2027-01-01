import {MagnetWorld,STEP,MAX_PIECES} from './model.js';
import {filingGrid,paintField} from './field.js';
import {AudioEngine} from '../../game/audio/AudioEngine.js';
import {EventGate} from '../../game/audio/EventGate.js';
import {build,noteParts} from '../../game/audio/SoundRecipes.js';
import {noteFreq} from '../../game/audio/Scale.js';

const CSS=`
#magnet-table{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;background:#26364d;color:#fff;font-family:Arial,sans-serif;padding:max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));overflow:auto;overscroll-behavior:contain}
#magnet-table *{box-sizing:border-box}
#magnet-table header,#magnet-table .mg-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex-shrink:0}
#magnet-table h1{font-size:clamp(1.2rem,4vw,2rem);margin:0 auto 0 0}
#magnet-table button{font:inherit;min-width:44px;min-height:44px;color:white;background:#3c526c;border:1px solid #91a5be;border-radius:12px;padding:7px 10px;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent}
#magnet-table button[aria-pressed=true]:not(.mg-piece){background:#ffe5a6;color:#49391f;border-color:#fff0cf;font-weight:bold}
#magnet-table .mg-field{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#magnet-table button:disabled{opacity:.4;cursor:default}
#magnet-table button:focus-visible{outline:3px solid #ffe484;outline-offset:2px}
#magnet-table .mg-board{position:relative;flex:1;min-height:170px;border:3px solid #8097ae;border-radius:18px;overflow:hidden;touch-action:none;user-select:none;background:radial-gradient(ellipse at 35% 20%,#fcf6df,#dfd0ad)}
#magnet-table .mg-piece{position:absolute;padding:0;transform:translate(-50%,-50%);display:grid;place-items:center;touch-action:none;min-width:44px;min-height:44px;background:transparent;border:none;border-radius:50%}
#magnet-table .mg-disc{display:grid;place-items:center;width:var(--size);height:var(--size);border-radius:50%;font-weight:bold;font-size:1.15rem;border:2px solid #0005;box-shadow:inset 0 -4px 6px #0003,0 3px 5px #0003;pointer-events:none}
#magnet-table .mg-piece[data-kind=magnet][data-pole=N] .mg-disc{background:radial-gradient(circle at 33% 23%,#ff9f9c,#df4d55 55%,#a72d42);color:white}
#magnet-table .mg-piece[data-kind=magnet][data-pole=S] .mg-disc{background:radial-gradient(circle at 33% 23%,#9dccff,#326fce 55%,#214c9d);color:white}
#magnet-table .mg-piece[data-kind=steel] .mg-disc{background:radial-gradient(circle at 32% 25%,white,#a5b2c0 40%,#596a7c);color:#243544}
#magnet-table .mg-piece[data-kind=wood] .mg-disc{background:repeating-linear-gradient(10deg,#e1b17d 0 5px,#c39164 6px 8px);color:#573618}
#magnet-table .mg-piece[aria-pressed=true] .mg-disc{outline:3px solid #ffe26e;outline-offset:3px}
#magnet-table .mg-help{font-size:clamp(.75rem,2.4vw,.95rem);text-align:center;margin:0;line-height:1.25;flex-shrink:0;color:#e3edf9}
@media(max-height:500px){#magnet-table{gap:4px;padding:6px}#magnet-table .mg-help{font-size:.72rem}#magnet-table .mg-tools button{padding:4px 8px}}
`;
function button(cls,label,text){const b=document.createElement('button');b.type='button';b.className=cls;b.setAttribute('aria-label',label);b.textContent=text;return b;}

export class MagnetTable {
    constructor(router,configManager){
        this.router=router;this.configManager=configManager;this.engine=null;this.gate=new EventGate();this.mode='filings';this.points=[];this.fieldTime=-Infinity;this.fieldDirty=true;this.root=null;this.world=new MagnetWorld();this.visible=false;
        this.handles=new Map();this.drags=new Map();this.selected=null;this.raf=null;this.last=0;this.acc=0;
        this.resize=()=>this.layout();this.blur=()=>this.cancelDrags();this.visibility=()=>{
            if(document.hidden){this.cancelDrags();this.stopLoop();this.engine?.stopAll();}else if(this.visible)this.startLoop();
        };
        this.frame=now=>{
            this.raf=null;if(!this.visible||document.hidden)return;
            this.acc+=this.last?Math.min(.05,(now-this.last)/1000):0;this.last=now;
            while(this.acc>=STEP){const hit=this.world.step();if(hit)this.sound(hit);this.acc-=STEP;}
            this.draw();this.raf=requestAnimationFrame(this.frame);
        };
    }
    build(){
        const root=document.createElement('section');root.id='magnet-table';root.setAttribute('aria-label','Magnet Table');
        const style=document.createElement('style');style.textContent=CSS;root.append(style);
        const header=document.createElement('header'),title=document.createElement('h1');
        title.textContent='🧲 Magnet Table';const back=button('mg-back','Back to toy box','← Back');back.onclick=()=>this.router.navigate('/');
        const reset=button('mg-reset','Reset magnet table','↻ Reset');reset.onclick=()=>{this.cancelDrags();this.world.reset();this.selected=null;this.mode='filings';this.fieldDirty=true;this.engine?.stopAll();this.rebuild();};
        header.append(back,title,reset);root.append(header);
        const tools=document.createElement('div');tools.className='mg-tools';tools.setAttribute('role','group');tools.setAttribute('aria-label','Magnet tools');
        this.addButtons=[];
        for(const [kind,label,text] of [['magnet','Add magnet','🧲 Magnet'],['steel','Add steel disc','⚪ Steel'],['wood','Add wood disc','🟤 Wood']]){
            const b=button('mg-add',label,text);b.onclick=()=>this.add(kind);tools.append(b);this.addButtons.push(b);
        }
        this.flip=button('mg-flip','Flip selected magnet','⇄ Flip N/S');this.flip.onclick=()=>{this.world.flip(this.selected);this.fieldDirty=true;this.sound({id:this.selected?.id||0,strength:130},'tap');this.draw();};tools.append(this.flip);
        this.fieldButtons=[];
        for(const [mode,label,glyph] of [['filings','Show iron filings','✣ Filings'],['field','Show field direction','↝ Field'],['off','Hide field','○ Clear']]){
            const b=button('mg-view',label,glyph);b.dataset.view=mode;b.onclick=()=>{this.mode=mode;this.fieldDirty=true;this.draw();};tools.append(b);this.fieldButtons.push(b);
        }
        this.board=document.createElement('div');this.board.className='mg-board';this.board.setAttribute('role','group');this.board.setAttribute('aria-label','Magnetic playground');
        this.canvas=document.createElement('canvas');this.canvas.className='mg-field';this.canvas.setAttribute('aria-hidden','true');this.ctx=this.canvas.getContext('2d');this.board.append(this.canvas);
        this.board.addEventListener('pointerdown',e=>this.startDrag(e));
        this.board.addEventListener('pointermove',e=>this.drag(e));
        for(const n of ['pointerup','pointercancel','lostpointercapture'])this.board.addEventListener(n,e=>this.endDrag(e.pointerId));
        const help=document.createElement('p');help.className='mg-help';help.textContent='Move magnets through the filings. Tap Field to see direction, or Flip to change poles.';
        root.append(tools,this.board,help);document.body.append(root);this.root=root;this.rebuild();
    }
    add(kind){
        const n=this.world.pieces.length;
        const p=this.world.add(kind,this.world.width*(.25+((n*7)%6)*.1),this.world.height*.42, n%2?1:-1);
        if(!p)return;
        if(kind==='magnet')this.selected=p;
        this.rebuild();
    }
    rebuild(){
        this.cancelDrags();for(const b of this.handles.values())b.remove();this.handles.clear();this.fieldDirty=true;
        for(const p of this.world.pieces){
            const b=button('mg-piece','','');b.dataset.id=String(p.id);b.dataset.kind=p.kind;
            const disc=document.createElement('span');disc.className='mg-disc';disc.style.setProperty('--size',2*p.r+'px');disc.setAttribute('aria-hidden','true');b.append(disc);
            b.addEventListener('click',e=>{if(e.detail===0&&p.kind==='magnet'){this.selected=p;this.draw();}});
            b.addEventListener('keydown',e=>{
                const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!dir)return;
                e.preventDefault();if(p.kind==='magnet')this.selected=p;
                this.world.move(p,p.x+dir[0]*15,p.y+dir[1]*15);this.draw();
            });
            this.handles.set(p.id,b);this.board.append(b);
        }
        this.draw();
    }
    sound(hit,event='bounce'){
        if(!this.gate.allow(event,hit.id))return;
        const noteIndex=hit.id%8;
        this.engine?.play(build(event,{kind:'shape',noteIndex,priority:1,pan:0},.13+.16*Math.min(1,hit.strength/220),noteParts('emoji',noteFreq(noteIndex),{decayScale:.32})));
    }
    draw(){
        const now=performance.now();
        if(this.ctx&&(this.fieldDirty||now-this.fieldTime>=50)){
            paintField(this.ctx,this.world.pieces.filter(p=>p.kind==='magnet'),this.points,this.world.width,this.world.height,this.mode);
            this.fieldTime=now;this.fieldDirty=false;
        }
        for(const b of this.fieldButtons)b.setAttribute('aria-pressed',String(b.dataset.view===this.mode));
        for(const p of this.world.pieces){
            const b=this.handles.get(p.id);if(!b)continue;
            b.style.left=p.x+'px';b.style.top=p.y+'px';
            const pole=p.pole===1?'N':'S';
            const label=p.kind==='magnet'?(pole==='N'?'North-facing magnet':'South-facing magnet'):p.kind==='steel'?'Steel disc':'Wood disc';
            if(b.dataset.pole!==pole)b.dataset.pole=pole;
            const desc=label+' — drag or use arrow keys';
            if(b.getAttribute('aria-label')!==desc)b.setAttribute('aria-label',desc);
            if(p.kind==='magnet'){
                const pressed=String(this.selected===p);
                if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed);
            }
            const glyph=p.kind==='magnet'?pole:p.kind==='steel'?'•':'';
            if(b.firstChild.textContent!==glyph)b.firstChild.textContent=glyph;
        }
        this.flip.disabled=!this.selected;
        for(const b of this.addButtons)b.disabled=this.world.pieces.length>=MAX_PIECES;
    }
    point(e){const r=this.board.getBoundingClientRect();return {x:e.clientX-r.left-this.board.clientLeft,y:e.clientY-r.top-this.board.clientTop};}
    startDrag(e){
        if(!this.visible||e.button!==0||this.drags.has(e.pointerId))return;
        const id=Number(e.target.closest('.mg-piece')?.dataset.id),p=this.world.pieces.find(p=>p.id===id);
        if(!p||p.held)return;
        e.preventDefault();if(p.kind==='magnet')this.selected=p;
        const {x,y}=this.point(e);p.held=true;
        this.drags.set(e.pointerId,{p,dx:x-p.x,dy:y-p.y});
        try{this.board.setPointerCapture(e.pointerId);}catch{/* synthetic */}
        this.draw();
    }
    drag(e){
        const d=this.drags.get(e.pointerId);if(!d)return;
        const {x,y}=this.point(e);this.world.move(d.p,x-d.dx,y-d.dy);this.fieldDirty=true;this.draw();
    }
    endDrag(id){const d=this.drags.get(id);if(d)d.p.held=false;this.drags.delete(id);}
    cancelDrags(){
        for(const id of [...this.drags.keys()]){
            this.endDrag(id);try{if(this.board?.hasPointerCapture(id))this.board.releasePointerCapture(id);}catch{/* detached */}
        }
        this.world.releaseAll();
    }
    layout(){
        if(!this.visible||!this.board)return;
        const w=this.board.clientWidth,h=this.board.clientHeight;
        if(w>0&&h>0){
            this.world.resize(w,h);
            const dpr=Math.min(2,window.devicePixelRatio||1);
            this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);
            this.ctx?.setTransform(this.canvas.width/w,0,0,this.canvas.height/h,0,0);
            this.points=filingGrid(w,h);this.fieldDirty=true;this.draw();
        }
    }
    startLoop(){if(this.raf===null){this.last=0;this.acc=0;this.raf=requestAnimationFrame(this.frame);}}
    stopLoop(){if(this.raf!==null)cancelAnimationFrame(this.raf);this.raf=null;this.last=0;this.acc=0;}
    show(){
        if(this.visible)return;if(!this.root)this.build();
        this.visible=true;this.root.style.display='flex';this.engine=new AudioEngine({getConfig:()=>this.configManager?.getAudioConfig()||{volume:10,mute:false},gestureTarget:this.root});this.gate.reset();this.layout();
        window.addEventListener('resize',this.resize);window.addEventListener('blur',this.blur);document.addEventListener('visibilitychange',this.visibility);
        if(typeof ResizeObserver!=='undefined'){this.observer=new ResizeObserver(this.resize);this.observer.observe(this.board);}
        if(!document.hidden)this.startLoop();
    }
    hide(){
        this.visible=false;this.stopLoop();this.cancelDrags();this.engine?.destroy();this.engine=null;this.observer?.disconnect();this.observer=null;
        window.removeEventListener('resize',this.resize);window.removeEventListener('blur',this.blur);document.removeEventListener('visibilitychange',this.visibility);
        if(this.root)this.root.style.display='none';
    }
    destroy(){this.hide();this.root?.remove();this.root=null;this.handles.clear();}
}
