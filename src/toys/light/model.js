import {SPECTRUM,prismVertices,tracePrism} from './optics.js';
// Both optical models use idealized RGB channels, not a pigment or spectral solver.
const LIGHTS = [
    ['red','Red light','#ff0000','R',.28,.37],
    ['green','Green light','#00ff00','G',.72,.37],
    ['blue','Blue light','#0000ff','B',.5,.68],
];
const FILTERS = [
    ['cyan','Cyan tile','#00ffff','C',.28,.37],
    ['magenta','Magenta tile','#ff00ff','M',.72,.37],
    ['yellow','Yellow tile','#ffff00','Y',.5,.68],
];
export const SHAPES=['circle','square','triangle','star'];
export function makePieces(mode) {
    if(mode==='prism')return [
        {id:'torch',name:'Flashlight',letter:'🔦',x:.14,y:.47},
        {id:'aim',name:'Flashlight aim',letter:'⊕',x:.40,y:.47},
        {id:'prism',name:'Glass prism',letter:'△',x:.57,y:.49}
    ];
    return (mode === 'filters' ? FILTERS : LIGHTS).map(([id,name,color,letter,x,y])=>({id,name,color,letter,x,y}));
}
export function makeShadow() {
    return {id:'shadow',name:'Opaque shadow shape',color:'#181818',letter:'★',x:.5,y:.5};
}
export function radiusFor(w,h) { return Math.max(16, Math.min(180,Math.min(w,h)*.24)); }
const clamp = (v,a,b) => Math.min(b,Math.max(a,v));
export function movePiece(piece,x,y,w,h) {
    // Keep an accessible handle on the board even at small window sizes.
    if (!(w>0&&h>0&&Number.isFinite(x)&&Number.isFinite(y))) return;
    const mx=Math.min(.5,25/w),my=Math.min(.5,25/h);
    piece.x=clamp(x/w,mx,1-mx);piece.y=clamp(y/h,my,1-my);
}
export function hitPiece(pieces,x,y,w,h,r,excluded=new Set()) {
    for(let i=pieces.length-1;i>=0;i--){
        const p=pieces[i];if(excluded.has(p.id))continue;
        if(Math.hypot(x-p.x*w,y-p.y*h)<=r*(p.id==='shadow'?.55:p.id==='prism'?.85:p.id==='torch'||p.id==='aim'?.35:1))return p;
    }
    return null;
}
function shapePath(ctx,x,y,r,shape){
    if(shape==='square'){ctx.rect(x-r*.76,y-r*.76,r*1.52,r*1.52);return;}
    if(shape==='triangle'||shape==='star'){
        const count=shape==='triangle'?3:10;
        for(let i=0;i<count;i++){
            const a=-Math.PI/2+i*Math.PI*2/count,rr=shape==='star'&&i%2?r*.46:r;
            const px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;
            if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
        }
        ctx.closePath();return;
    }
    ctx.arc(x,y,r,0,Math.PI*2);
}
function paintPrism(ctx,pieces,w,h,r){
    const pos=id=>{const p=pieces.find(v=>v.id===id);return {x:p.x*w,y:p.y*h};};
    const source=pos('torch'),aim=pos('aim'),centre=pos('prism');
    const vertices=prismVertices(centre.x,centre.y,r*.92);
    ctx.fillStyle='#101b30';ctx.fillRect(0,0,w,h);
    const line=(a,b,color,width)=>{ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();};
    ctx.lineCap='round';
    const traces=SPECTRUM.map(([color,index])=>({color,segments:tracePrism(source,aim,vertices,index,Math.hypot(w,h)*2)}));
    for(const trace of traces)for(const [i,s] of trace.segments.entries()){
        if(i===0&&!s.glass)continue;
        line(s.from,s.to,trace.color,4);
    }
    const first=traces[0].segments[0];
    if(first&&!first.glass)line(first.from,first.to,'#fff8e3',7);
    ctx.beginPath();vertices.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
    ctx.fillStyle='#b9e4ff20';ctx.fill();ctx.strokeStyle='#cceeff';ctx.lineWidth=2.5;ctx.stroke();
    ctx.save();ctx.translate(source.x,source.y);ctx.rotate(Math.atan2(aim.y-source.y,aim.x-source.x));
    ctx.fillStyle='#f2be5f';ctx.fillRect(-24,-11,27,22);ctx.fillStyle='#fff5cf';ctx.fillRect(1,-15,8,30);ctx.restore();
}
export function paint(ctx,pieces,mode,w,h,r,shape='circle') {
    ctx.globalCompositeOperation='source-over';
    if(mode==='prism'){paintPrism(ctx,pieces,w,h,r);return;}
    ctx.fillStyle=mode==='filters'?'#ffffff':'#000000';
    ctx.fillRect(0,0,w,h);
    for(const p of pieces){
        const x=p.x*w,y=p.y*h;
        ctx.beginPath();
        if(p.id==='shadow'){
            // An opaque cutout blocks light in its own silhouette, not a ray-traced cast shadow.
            ctx.globalCompositeOperation='source-over';
            shapePath(ctx,x,y,r*.55,shape==='circle'?'star':shape);ctx.fillStyle='#181818';ctx.fill();ctx.strokeStyle='#999';ctx.lineWidth=2;ctx.stroke();
        }else if(mode==='filters'){
            ctx.globalCompositeOperation='multiply';
            shapePath(ctx,x,y,r,shape);ctx.fillStyle=p.color;ctx.fill();
        }else{
            ctx.globalCompositeOperation='lighter';
            const grad=ctx.createRadialGradient(x,y,0,x,y,r);
            grad.addColorStop(0,p.color);grad.addColorStop(.76,p.color);grad.addColorStop(1,p.color+'00');
            shapePath(ctx,x,y,r,shape);ctx.fillStyle=grad;ctx.fill();
        }
    }
    ctx.globalCompositeOperation='source-over';
}
