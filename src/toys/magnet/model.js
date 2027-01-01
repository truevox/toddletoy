import {fieldAt} from './field.js';
// Qualitative tabletop model of reversible, face-up magnetic pucks.
// The exposed N/S faces interact; steel becomes temporarily polarized.
// Not a three-dimensional or calibrated magnetic field solver.
export const STEP = 1 / 120;
export const MAX_PIECES = 24;
const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x));
const RADII = {magnet:25,steel:18,wood:18};

export class MagnetWorld {
    constructor(width=600,height=320) {
        this.width=width;this.height=height;this.pieces=[];this.nextId=1;
        this.reset();
    }
    add(kind,x=this.width*.5,y=this.height*.5,pole=1) {
        if(!Object.hasOwn(RADII,kind)||this.pieces.length>=MAX_PIECES||!Number.isFinite(x)||!Number.isFinite(y))return null;
        const p={id:this.nextId++,kind,x,y,vx:0,vy:0,r:RADII[kind],pole:pole===-1?-1:1,held:false,fx:0,fy:0};
        this.bound(p);this.pieces.push(p);return p;
    }
    reset() {
        this.pieces=[];
        const w=this.width,h=this.height;
        this.add('magnet',w*.2,h*.28,1);
        this.add('magnet',w*.8,h*.28,-1);
        for(let i=0;i<5;i++)this.add('steel',w*(.22+i*.14),h*.64);
        this.add('wood',w*.38,h*.86);this.add('wood',w*.62,h*.86);
    }
    resize(w,h) {
        if(!(w>0&&h>0))return;
        for(const p of this.pieces){p.x*=w/this.width;p.y*=h/this.height;}
        this.width=w;this.height=h;
        for(const p of this.pieces)this.bound(p);
    }
    bound(p) {
        const rx=Math.min(p.r,this.width/2),ry=Math.min(p.r,this.height/2);
        const x=clamp(p.x,rx,this.width-rx),y=clamp(p.y,ry,this.height-ry);
        if(x!==p.x)p.vx=0;if(y!==p.y)p.vy=0;
        p.x=x;p.y=y;
    }
    move(p,x,y) {
        if(!Number.isFinite(x)||!Number.isFinite(y))return;
        p.x=x;p.y=y;p.vx=0;p.vy=0;this.bound(p);
    }
    flip(p) {if(p?.kind==='magnet')p.pole*=-1;}
    releaseAll(){for(const p of this.pieces)p.held=false;}
    // Local polarization vector of a steel disc. Falls to zero away from magnets.
    polarize(p) {
        const {x,y,strength}=fieldAt(this.pieces.filter(m=>m.kind==='magnet'),p.x,p.y);
        return strength>1?[x/strength,y/strength]:[x,y];
    }
    step(dt=STEP) {
        if(!(dt>0&&dt<=.05))return;
        const ps=this.pieces,pol=new Map();let impact=null;
        for(const p of ps){p.fx=0;p.fy=0;if(p.kind==='steel')pol.set(p,this.polarize(p));}
        for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){
            const a=ps[i],b=ps[j];
            let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
            if(d<.0001){dx=1;dy=0;d=1;}
            const nx=dx/d,ny=dy/d;
            let strength=0;
            if(a.kind==='magnet'&&b.kind==='magnet')strength=-a.pole*b.pole*1.15;
            else if((a.kind==='magnet'&&b.kind==='steel')||(b.kind==='magnet'&&a.kind==='steel'))strength=.85;
            else if(a.kind==='steel'&&b.kind==='steel'){
                const [ax,ay]=pol.get(a),[bx,by]=pol.get(b);
                strength=.75*(3*(ax*nx+ay*ny)*(bx*nx+by*ny)-(ax*bx+ay*by));
            }
            const force=clamp(strength*900000/(d*d+625)*Math.max(0,1-d/260),-750,750);
            a.fx+=nx*force;a.fy+=ny*force;b.fx-=nx*force;b.fy-=ny*force;
        }
        for(const p of ps){
            if(p.held){p.vx=0;p.vy=0;continue;}
            const mass=p.kind==='magnet'?1.8:1;
            const damp=Math.exp(-3.7*dt);
            p.vx=clamp((p.vx+p.fx/mass*dt)*damp,-260,260);
            p.vy=clamp((p.vy+p.fy/mass*dt)*damp,-260,260);
            p.x+=p.vx*dt;p.y+=p.vy*dt;this.bound(p);
        }
        // Soft collision separation; nonmagnetic wood can still be pushed.
        for(let pass=0;pass<2;pass++)for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){
            const a=ps[i],b=ps[j];let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
            if(d<.0001){dx=1;dy=0;d=1;}
            const overlap=a.r+b.r-d;if(overlap<=0)continue;
            const ia=a.held?0:1,ib=b.held?0:1,sum=ia+ib;if(!sum)continue;
            const nx=dx/d,ny=dy/d;
            if(ia){a.x-=nx*overlap*ia/sum;a.y-=ny*overlap*ia/sum;}
            if(ib){b.x+=nx*overlap*ib/sum;b.y+=ny*overlap*ib/sum;}
            const closing=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
            if(closing<-32&&(!impact||-closing>impact.strength)){
                impact={id:a.id,x:(a.x+b.x)/2,y:(a.y+b.y)/2,strength:-closing};
            }
            if(closing<0){
                const impulse=-closing*1.15/sum;
                if(ia){a.vx-=nx*impulse;a.vy-=ny*impulse;}
                if(ib){b.vx+=nx*impulse;b.vy+=ny*impulse;}
            }
            this.bound(a);this.bound(b);
        }
        return impact;
    }
}
