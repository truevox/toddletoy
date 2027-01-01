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
export function makePieces(mode) {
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
        if(Math.hypot(x-p.x*w,y-p.y*h)<=r*(p.id==='shadow'?.55:1))return p;
    }
    return null;
}
export function paint(ctx,pieces,mode,w,h,r) {
    ctx.globalCompositeOperation='source-over';
    ctx.fillStyle=mode==='filters'?'#ffffff':'#000000';
    ctx.fillRect(0,0,w,h);
    for(const p of pieces){
        const x=p.x*w,y=p.y*h;
        ctx.beginPath();
        if(p.id==='shadow'){
            // An opaque cutout blocks light in its own silhouette, not a ray-traced cast shadow.
            ctx.globalCompositeOperation='source-over';
            for(let i=0;i<10;i++){
                const a=-Math.PI/2+i*Math.PI/5, rr=r*(i%2?.26:.55);
                const px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;
                if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
            }
            ctx.closePath();ctx.fillStyle='#181818';ctx.fill();ctx.strokeStyle='#999';ctx.lineWidth=2;ctx.stroke();
        }else if(mode==='filters'){
            ctx.globalCompositeOperation='multiply';
            ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=p.color;ctx.fill();
        }else{
            ctx.globalCompositeOperation='lighter';
            const grad=ctx.createRadialGradient(x,y,0,x,y,r);
            grad.addColorStop(0,p.color);grad.addColorStop(.76,p.color);grad.addColorStop(1,p.color+'00');
            ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=grad;ctx.fill();
        }
    }
    ctx.globalCompositeOperation='source-over';
}
