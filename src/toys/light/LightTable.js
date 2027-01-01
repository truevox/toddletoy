import {makePieces,makeShadow,radiusFor,movePiece,hitPiece,paint,SHAPES} from './model.js';

const CSS=`
#light-table{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;background:#172236;color:#fff;font-family:Arial,sans-serif;padding:max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));overflow:auto;overscroll-behavior:contain}
#light-table *{box-sizing:border-box}
#light-table header,#light-table .lt-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex-shrink:0}
#light-table h1{font-size:clamp(1.25rem,4vw,2rem);margin:0 auto 0 0}
#light-table button{font:inherit;min-width:44px;min-height:44px;color:#fff;background:#33465f;border:1px solid #8494ab;border-radius:12px;padding:7px 12px;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent}
#light-table button[hidden]{display:none}
#light-table button[aria-pressed=true]{background:#e2eeff;color:#192e48;border-color:white;font-weight:bold}
#light-table button:focus-visible{outline:3px solid #ffdd65;outline-offset:2px}
#light-table .lt-board{position:relative;flex:1;min-height:130px;border:2px solid #6c809d;border-radius:18px;overflow:hidden;touch-action:none;user-select:none;background:#000}
#light-table canvas{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none}
#light-table .lt-handle{position:absolute;width:46px;height:46px;border-radius:50%;transform:translate(-50%,-50%);padding:0;display:grid;place-items:center;color:#fff;background:#182134c9;border:2px solid #ffffffcc;font-weight:bold;touch-action:none}
#light-table .lt-help{font-size:clamp(.8rem,2.5vw,1rem);line-height:1.3;color:#e0ebff;text-align:center;margin:0;flex-shrink:0}
@media(max-height:500px){#light-table{gap:6px;padding:8px}#light-table .lt-help{font-size:.75rem}}
`;
function button(cls,label,text){
    const b=document.createElement('button');b.className=cls;b.type='button';b.setAttribute('aria-label',label);b.textContent=text;return b;
}
export class LightTable {
    constructor(router){
        this.router=router;this.root=null;this.visible=false;this.mode='lights';this.shape='circle';this.pieces=makePieces('lights');this.handles=new Map();this.drags=new Map();
        this.width=0;this.height=0;this.resize=()=>this.layout();this.blur=()=>this.cancelDrags();
        this.visibility=()=>{if(document.hidden)this.cancelDrags();};
    }
    build(){
        const root=document.createElement('section');root.id='light-table';root.setAttribute('aria-label','Light Table');
        const style=document.createElement('style');style.textContent=CSS;root.append(style);
        const head=document.createElement('header');
        const back=button('lt-back','Back to toy box','← Back');back.onclick=()=>this.router.navigate('/');
        const title=document.createElement('h1');title.textContent='🌈 Light Table';
        const reset=button('lt-reset','Reset light table','↻ Reset');reset.onclick=()=>this.select(this.mode);
        head.append(back,title,reset);root.append(head);
        const tools=document.createElement('div');tools.className='lt-tools';tools.setAttribute('role','group');tools.setAttribute('aria-label','Light play modes');
        this.lights=button('lt-mode','Lights','🔴 Lights');this.lights.onclick=()=>this.select('lights');
        this.filters=button('lt-mode','Color tiles','🟦 Color tiles');this.filters.onclick=()=>this.select('filters');
        this.prism=button('lt-mode','Prism','🔦 Prism');this.prism.onclick=()=>this.select('prism');
        this.shapes=button('lt-shapes','Change shape','● Shape');this.shapes.onclick=()=>{
            this.shape=SHAPES[(SHAPES.indexOf(this.shape)+1)%SHAPES.length];this.updateShapes();this.draw();
        };
        this.shadow=button('lt-shadow','Opaque shadow shape','★ Shadow');this.shadow.onclick=()=>this.toggleShadow();
        tools.append(this.lights,this.filters,this.prism,this.shapes,this.shadow);root.append(tools);
        this.board=document.createElement('div');this.board.className='lt-board';
        this.canvas=document.createElement('canvas');this.canvas.setAttribute('aria-hidden','true');this.board.append(this.canvas);
        this.ctx=this.canvas.getContext('2d',{alpha:false});
        this.help=document.createElement('p');this.help.className='lt-help';
        root.append(this.board,this.help);document.body.append(root);this.root=root;
        this.board.addEventListener('pointerdown',e=>this.startDrag(e));
        this.board.addEventListener('pointermove',e=>this.drag(e));
        for(const name of ['pointerup','pointercancel','lostpointercapture'])this.board.addEventListener(name,e=>this.drags.delete(e.pointerId));
        this.select(this.mode);
    }
    select(mode){
        if(!['lights','filters','prism'].includes(mode))return;
        this.cancelDrags();this.mode=mode;this.shape='circle';this.pieces=makePieces(mode);
        this.lights.setAttribute('aria-pressed',String(mode==='lights'));
        this.filters.setAttribute('aria-pressed',String(mode==='filters'));
        this.prism.setAttribute('aria-pressed',String(mode==='prism'));
        this.shapes.hidden=mode==='prism';this.updateShapes();
        this.shadow.hidden=mode!=='lights';this.shadow.setAttribute('aria-pressed','false');
        this.help.textContent=mode==='lights'?'Drag colored lights together. What happens when they overlap?':mode==='filters'?'Slide transparent color tiles over each other on the white light.':'Move the flashlight, its aim or the glass prism. Look for a rainbow!';
        this.rebuildHandles();this.draw();
    }
    updateShapes(){
        this.shapes.textContent=({circle:'●',square:'■',triangle:'▲',star:'★'})[this.shape]+' Shape';
        this.shapes.setAttribute('title','Current shape: '+this.shape);
    }
    toggleShadow(){
        if(this.mode!=='lights')return;
        this.cancelDrags();
        const had=this.pieces.some(p=>p.id==='shadow');
        this.pieces=had?this.pieces.filter(p=>p.id!=='shadow'):[...this.pieces,makeShadow()];
        this.shadow.setAttribute('aria-pressed',String(!had));this.rebuildHandles();this.draw();
    }
    rebuildHandles(){
        for(const b of this.handles.values())b.remove();
        this.handles.clear();
        for(const p of this.pieces){
            const b=button('lt-handle',p.name+' — drag or use arrow keys',p.letter);
            b.dataset.piece=p.id;b.title=p.name;
            b.addEventListener('keydown',e=>{
                const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!direction)return;
                e.preventDefault();
                const step=e.shiftKey?36:12;
                movePiece(p,p.x*this.width+direction[0]*step,p.y*this.height+direction[1]*step,this.width,this.height);this.draw();
            });
            this.handles.set(p.id,b);this.board.append(b);
        }
    }
    layout(){
        if(!this.visible||!this.board)return;
        const w=this.board.clientWidth,h=this.board.clientHeight;if(w<1||h<1)return;
        this.width=w;this.height=h;this.radius=radiusFor(w,h);
        const dpr=Math.min(2,window.devicePixelRatio||1);
        this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);
        this.ctx?.setTransform(this.canvas.width/w,0,0,this.canvas.height/h,0,0);
        for(const p of this.pieces)movePiece(p,p.x*w,p.y*h,w,h);
        this.draw();
    }
    draw(){
        if(!this.width||!this.height)return;
        if(this.ctx)paint(this.ctx,this.pieces,this.mode,this.width,this.height,this.radius,this.shape);
        for(const p of this.pieces){
            const b=this.handles.get(p.id);if(!b)continue;
            b.style.left=p.x*100+'%';b.style.top=p.y*100+'%';
        }
    }
    point(e){const r=this.board.getBoundingClientRect();return {x:e.clientX-r.left-this.board.clientLeft,y:e.clientY-r.top-this.board.clientTop};}
    startDrag(e){
        if(!this.visible||e.button!==0||this.drags.has(e.pointerId))return;
        const {x,y}=this.point(e), held=new Set([...this.drags.values()].map(d=>d.p.id));
        const id=e.target.closest('.lt-handle')?.dataset.piece;
        const p=id?this.pieces.find(v=>v.id===id&&!held.has(id)):hitPiece(this.pieces,x,y,this.width,this.height,this.radius,held);
        if(!p)return;
        e.preventDefault();
        this.drags.set(e.pointerId,{p,dx:x-p.x*this.width,dy:y-p.y*this.height});
        try{this.board.setPointerCapture(e.pointerId);}catch{/* synthetic pointer */}
    }
    drag(e){
        const d=this.drags.get(e.pointerId);if(!d||!this.visible)return;
        const {x,y}=this.point(e);movePiece(d.p,x-d.dx,y-d.dy,this.width,this.height);this.draw();
    }
    cancelDrags(){
        for(const id of this.drags.keys())try{if(this.board?.hasPointerCapture(id))this.board.releasePointerCapture(id);}catch{/* detached */}
        this.drags.clear();
    }
    show(){
        if(this.visible)return;
        if(!this.root)this.build();
        this.visible=true;this.root.style.display='flex';this.layout();
        window.addEventListener('resize',this.resize);window.addEventListener('blur',this.blur);document.addEventListener('visibilitychange',this.visibility);
        if(typeof ResizeObserver!=='undefined'){this.observer=new ResizeObserver(this.resize);this.observer.observe(this.board);}
    }
    hide(){
        this.visible=false;this.cancelDrags();this.observer?.disconnect();this.observer=null;
        window.removeEventListener('resize',this.resize);window.removeEventListener('blur',this.blur);document.removeEventListener('visibilitychange',this.visibility);
        if(this.root)this.root.style.display='none';
    }
    destroy(){this.hide();this.root?.remove();this.root=null;this.handles.clear();}
}
