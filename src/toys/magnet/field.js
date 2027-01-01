// Qualitative visualization of the same exposed-face field used by the toy.
// These are local projected directions, not 3D dipole field lines.
export function fieldAt(magnets,x,y){
    let fx=0,fy=0;
    for(const m of magnets){
        const dx=x-m.x,dy=y-m.y,d=Math.max(1,Math.hypot(dx,dy));
        const f=m.pole*Math.min(1,1600/(d*d))*Math.max(0,1-d/240);
        fx+=dx/d*f;fy+=dy/d*f;
    }
    return {x:fx,y:fy,strength:Math.hypot(fx,fy)};
}
export function filingGrid(w,h){
    const step=Math.max(14,Math.sqrt(w*h/650));
    const points=[];
    for(let y=step/2;y<h;y+=step)for(let x=step/2;x<w;x+=step){
        const a=Math.sin(x*12.9898+y*78.233)*43758.5453;
        const jitter=(a-Math.floor(a)-.5)*step*.48;
        points.push({x:Math.max(0,Math.min(w,x+jitter)),y:Math.max(0,Math.min(h,y-jitter)),rest:a%Math.PI});
    }
    return points;
}
export function paintField(ctx,magnets,points,w,h,mode){
    ctx.clearRect(0,0,w,h);
    if(mode==='off')return;
    ctx.lineCap='round';
    for(const p of points){
        if(magnets.some(m=>Math.hypot(p.x-m.x,p.y-m.y)<m.r+5))continue;
        const f=fieldAt(magnets,p.x,p.y),strength=Math.min(1,f.strength*5);
        if(mode==='field'&&strength<.035)continue;
        const angle=strength>.035?Math.atan2(f.y,f.x):p.rest;
        const len=mode==='field'?3+5*strength:2.2+3.6*strength;
        const dx=Math.cos(angle)*len,dy=Math.sin(angle)*len;
        ctx.strokeStyle='rgba(47,65,83,'+(mode==='field'?.16+.65*strength:.12+.68*strength)+')';
        ctx.lineWidth=mode==='field'?1.5:1.8;
        ctx.beginPath();ctx.moveTo(p.x-dx,p.y-dy);ctx.lineTo(p.x+dx,p.y+dy);
        if(mode==='field'){
            ctx.moveTo(p.x+dx,p.y+dy);
            ctx.lineTo(p.x+dx*.25-dy*.5,p.y+dy*.25+dx*.5);
            ctx.moveTo(p.x+dx,p.y+dy);
            ctx.lineTo(p.x+dx*.25+dy*.5,p.y+dy*.25-dx*.5);
        }
        ctx.stroke();
    }
}
