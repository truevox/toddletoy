// Bounded, fixed-step circle/contact physics. No game or DOM dependencies.
export const STEP = 1/120;
export const BALL_LIMIT=24, PIECE_LIMIT=16;
export const GRAVITY=360;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function segment(ax,ay,bx,by){return {ax,ay,bx,by};}
export function closestPoint(x,y,s){
    const dx=s.bx-s.ax,dy=s.by-s.ay;
    const t=clamp(((x-s.ax)*dx+(y-s.ay)*dy)/(dx*dx+dy*dy||1),0,1);
    return [s.ax+t*dx,s.ay+t*dy];
}
export function circleContact(ball,x,y,r,restitution=.18){
    let dx=ball.x-x,dy=ball.y-y,d=Math.hypot(dx,dy);
    if(d>=r+ball.r)return false;
    if(d<1e-6){dx=0;dy=-1;d=1e-6;}
    const nx=dx/Math.hypot(dx,dy),ny=dy/Math.hypot(dx,dy);
    ball.x=x+nx*(r+ball.r);ball.y=y+ny*(r+ball.r);
    const vn=ball.vx*nx+ball.vy*ny;
    if(vn<0){
        const bounce=Math.abs(vn)<18?0:restitution;
        ball.vx-=(1+bounce)*vn*nx;ball.vy-=(1+bounce)*vn*ny;
    }
    return true;
}
export function collideSegment(ball,s,r=4){
    const [x,y]=closestPoint(ball.x,ball.y,s);
    return circleContact(ball,x,y,r);
}
export function pieceGeometry(p){
    const c=Math.cos(p.angle),s=Math.sin(p.angle);
    const at=(x,y)=>[p.x+x*c-y*s,p.y+x*s+y*c];
    const line=(x,y,u,v)=>segment(...at(x,y),...at(u,v));
    if(p.kind==='bumper')return {circle:{x:p.x,y:p.y,r:p.size*.46},lines:[]};
    if(p.kind==='curve'){
        const points=Array.from({length:13},(_,i)=>{
            const t=i/6-1;
            return at(t*p.size,p.size*(.26-.55*t*t+.22*t));
        });
        return {lines:points.slice(1).map((pt,i)=>segment(...points[i],...pt)),curve:true};
    }
    if(p.kind==='funnel')return {lines:[line(-p.size,-p.size*.45,-18,p.size*.48),line(p.size,-p.size*.45,18,p.size*.48)]};
    return {lines:[line(-p.size,0,p.size,0)]};
}
export class MarbleWorld{
    constructor(w=600,h=400){this.width=w;this.height=h;this.balls=[];this.pieces=[];this.nextId=1;this.loop=false;this.reset();}
    get size(){return clamp(Math.min(this.width,this.height)*.17,33,75);}
    addPiece(kind,x=this.width/2,y=this.height*.42,angle=0){
        if(!['ramp','bumper','funnel','curve'].includes(kind)||this.pieces.length>=PIECE_LIMIT||!Number.isFinite(x+y+angle))return null;
        const p={id:this.nextId++,kind,x,y,angle,size:kind==='bumper'?35:this.size,held:false};
        this.boundPiece(p);this.pieces.push(p);return p;
    }
    addBall(x=this.width*.22,y=16){
        if(this.balls.length>=BALL_LIMIT||!Number.isFinite(x+y))return null;
        const p={id:this.nextId++,x,y,vx:0,vy:0,r:10,held:false,spin:0,rest:0};
        this.boundBall(p);this.balls.push(p);return p;
    }
    reset(){
        this.balls=[];this.pieces=[];this.loop=false;
        const w=this.width,h=this.height;
        this.addPiece('ramp',w*.29,h*.27,.28);
        this.addPiece('ramp',w*.72,h*.47,-.32);
        this.addPiece('funnel',w*.48,h*.72,0);
        this.addPiece('bumper',w*.83,h*.75);
        this.addBall(w*.23,14);
    }
    resize(w,h){
        if(!(w>0&&h>0))return;
        for(const p of [...this.balls,...this.pieces]){p.x*=w/this.width;p.y*=h/this.height;}
        this.width=w;this.height=h;
        for(const p of this.pieces){p.size=p.kind==='bumper'?35:this.size;this.boundPiece(p);}
        for(const p of this.balls)this.boundBall(p);
    }
    boundPiece(p){
        const m=22;
        p.x=clamp(p.x,Math.min(m,this.width/2),Math.max(this.width/2,this.width-m));
        p.y=clamp(p.y,Math.min(m,this.height/2),Math.max(this.height/2,this.height-m));
    }
    boundBall(p){
        const rx=Math.min(p.r,this.width/2),ry=Math.min(p.r,this.height/2);
        if(p.x<rx){p.x=rx;p.vx=Math.abs(p.vx)*.4;}
        if(p.x>this.width-rx){p.x=this.width-rx;p.vx=-Math.abs(p.vx)*.4;}
        if(p.y<ry){p.y=ry;p.vy=Math.abs(p.vy)*.4;}
        if(p.y>this.height-ry){p.y=this.height-ry;p.vy=Math.abs(p.vy)<18?0:-Math.abs(p.vy)*.3;p.vx*=.95;}
    }
    move(p,x,y){
        if(!Number.isFinite(x+y))return;
        p.x=x;p.y=y;
        if(p.kind)this.boundPiece(p);else{p.vx=0;p.vy=0;p.rest=0;this.boundBall(p);}
    }
    rotate(p,delta){if(p&&p.kind!=='bumper'&&p.kind)p.angle=(p.angle+delta)%(2*Math.PI);}
    remove(p){this.pieces=this.pieces.filter(v=>v!==p);this.balls=this.balls.filter(v=>v!==p);}
    returnBall(b,index=0){
        this.move(b,this.width*(.18+(index%5)*.12),b.r+4);
        b.rest=0;
    }
    returnAll(){this.balls.forEach((b,i)=>{if(!b.held)this.returnBall(b,i);});}
    releaseAll(){for(const p of [...this.balls,...this.pieces])p.held=false;}
    step(dt=STEP){
        if(!(dt>0&&dt<=STEP*1.01))return;
        const geometry=this.pieces.map(pieceGeometry);
        let impact=null;
        const contact=(b,x,y,r,restitution)=>{
            const dx=b.x-x,dy=b.y-y,d=Math.hypot(dx,dy);
            const strength=d>1e-6?-(b.vx*dx+b.vy*dy)/d:Math.hypot(b.vx,b.vy);
            if(circleContact(b,x,y,r,restitution)&&strength>45&&(!impact||strength>impact.strength)){
                impact={x,y,strength,id:b.id};
            }
        };
        for(const b of this.balls){
            if(b.held)continue;
            b.vy=clamp(b.vy+GRAVITY*dt,-440,440);b.vx=clamp(b.vx,-440,440)*Math.exp(-.18*dt);
            b.x+=b.vx*dt;b.y+=b.vy*dt;b.spin+=b.vx*dt/b.r;
            for(const g of geometry){
                if(g.circle)contact(b,g.circle.x,g.circle.y,g.circle.r,.8);
                // One closest contact for a continuous curve avoids fighting its adjoining segments.
                if(g.curve){
                    let best=null,dist=Infinity;
                    for(const line of g.lines){
                        const pt=closestPoint(b.x,b.y,line),d=(b.x-pt[0])**2+(b.y-pt[1])**2;
                        if(d<dist){best=pt;dist=d;}
                    }
                    if(best)contact(b,...best,4,.18);
                }else for(const line of g.lines){const pt=closestPoint(b.x,b.y,line);contact(b,...pt,4,.18);}
            }
            if(b.y>this.height-b.r&&b.vy>45&&(!impact||b.vy>impact.strength))impact={x:b.x,y:this.height,strength:b.vy,id:b.id};
            this.boundBall(b);
            if(this.loop&&b.y>=this.height-b.r-.5&&Math.hypot(b.vx,b.vy)<35){
                b.rest+=dt;
                if(b.rest>=.7)this.returnBall(b,this.balls.indexOf(b));
            }else b.rest=0;
        }
        // Resolve marble-marble contacts using equal masses and held balls as fixed obstacles.
        for(let i=0;i<this.balls.length;i++)for(let j=i+1;j<this.balls.length;j++){
            const a=this.balls[i],b=this.balls[j];
            let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
            if(d<1e-6){dx=1;dy=0;d=1e-6;}
            const overlap=a.r+b.r-d;if(overlap<=0)continue;
            const ia=a.held?0:1,ib=b.held?0:1,sum=ia+ib;if(!sum)continue;
            const nx=dx/Math.hypot(dx,dy),ny=dy/Math.hypot(dx,dy);
            a.x-=nx*overlap*ia/sum;a.y-=ny*overlap*ia/sum;
            b.x+=nx*overlap*ib/sum;b.y+=ny*overlap*ib/sum;
            const vn=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
            if(vn<-45&&(!impact||-vn>impact.strength))impact={x:(a.x+b.x)/2,y:(a.y+b.y)/2,strength:-vn,id:a.id};
            if(vn<0){const k=-1.45*vn/sum;a.vx-=k*nx*ia;a.vy-=k*ny*ia;b.vx+=k*nx*ib;b.vy+=k*ny*ib;}
            this.boundBall(a);this.boundBall(b);
        }
        return impact;
    }
}
