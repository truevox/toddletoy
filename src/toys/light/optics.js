// Ideal two-dimensional geometric optics. Indices are illustrative visible-light values.
export const SPECTRUM=[
    ['#ff4545',1.48],['#ff9638',1.49],['#ffe94b',1.50],
    ['#57eb79',1.515],['#45caff',1.53],['#a17bff',1.55]
];
const cross=(a,b)=>a.x*b.y-a.y*b.x;
const dot=(a,b)=>a.x*b.x+a.y*b.y;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const unit=v=>{const d=Math.hypot(v.x,v.y);return d>1e-8?{x:v.x/d,y:v.y/d}:{x:1,y:0};};
const advance=(p,d,t)=>({x:p.x+d.x*t,y:p.y+d.y*t});
export function prismVertices(x,y,r){
    return [{x,y:y-r},{x:x+r*.866,y:y+r*.5},{x:x-r*.866,y:y+r*.5}];
}
export function rayHit(origin,dir,vertices){
    let best=null;
    for(let i=0;i<vertices.length;i++){
        const a=vertices[i],b=vertices[(i+1)%vertices.length],edge=sub(b,a);
        const den=cross(dir,edge);if(Math.abs(den)<1e-8)continue;
        const rel=sub(a,origin),t=cross(rel,edge)/den,u=cross(rel,dir)/den;
        if(t>1e-5&&u>=-1e-8&&u<=1+1e-8&&(!best||t<best.t)){
            let normal=unit({x:edge.y,y:-edge.x});
            if(dot(normal,dir)>0)normal={x:-normal.x,y:-normal.y};
            best={point:advance(origin,dir,t),normal,t};
        }
    }
    return best;
}
export function refract(dir,normal,n1,n2){
    const eta=n1/n2,c=-dot(dir,normal),k=1-eta*eta*(1-c*c);
    if(k<0)return null;
    return unit({x:eta*dir.x+(eta*c-Math.sqrt(k))*normal.x,y:eta*dir.y+(eta*c-Math.sqrt(k))*normal.y});
}
function inside(p,v){
    const signs=v.map((a,i)=>cross(sub(v[(i+1)%v.length],a),sub(p,a)));
    return signs.every(n=>n>=0)||signs.every(n=>n<=0);
}
export function tracePrism(source,aim,vertices,index,distance){
    const first=unit(sub(aim,source));
    let origin=source,dir=first,inGlass=inside(source,vertices);
    const segments=[];
    for(let bounce=0;bounce<5;bounce++){
        const hit=rayHit(origin,dir,vertices);
        if(!hit){segments.push({from:origin,to:advance(origin,dir,distance),glass:inGlass});return segments;}
        segments.push({from:origin,to:hit.point,glass:inGlass});
        const next=refract(dir,hit.normal,inGlass?index:1,inGlass?1:index);
        if(next){dir=next;inGlass=!inGlass;}
        else{const d=dot(dir,hit.normal);dir=unit({x:dir.x-2*d*hit.normal.x,y:dir.y-2*d*hit.normal.y});}
        origin=advance(hit.point,dir,.001);
    }
    return segments;
}
