// Bounded deformable heightfield, not a grain-by-grain granular simulation.
export const COLS=96, ROWS=64, STEP=1/120, BALL_LIMIT=16;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export class SandWorld{
    constructor(w=480,h=300){
        this.width=w;this.height=h;this.heights=new Float32Array(COLS*ROWS);
        this.balls=[];this.nextId=1;this.dirty=true;
    }
    resize(w,h){
        if(!(w>0&&h>0))return;
        for(const b of this.balls){
            b.x*=w/this.width;b.y*=h/this.height;b.vx=0;b.vy=0;
        }
        this.width=w;this.height=h;
        for(const b of this.balls)this.bound(b);
        this.dirty=true;
    }
    sample(x,y){
        const gx=clamp(x/this.width*(COLS-1),0,COLS-1),gy=clamp(y/this.height*(ROWS-1),0,ROWS-1);
        const i=Math.floor(gx),j=Math.floor(gy),u=gx-i,v=gy-j,i2=Math.min(i+1,COLS-1),j2=Math.min(j+1,ROWS-1),a=this.heights;
        return (a[j*COLS+i]*(1-u)+a[j*COLS+i2]*u)*(1-v)+(a[j2*COLS+i]*(1-u)+a[j2*COLS+i2]*u)*v;
    }
    gradient(x,y){
        const dx=this.width/(COLS-1),dy=this.height/(ROWS-1),scale=54;
        return {x:scale*(this.sample(x+dx,y)-this.sample(x-dx,y))/(2*dx),y:scale*(this.sample(x,y+dy)-this.sample(x,y-dy))/(2*dy)};
    }
    brush(x,y,mode,amount=.24){
        if(!['pile','dig','smooth'].includes(mode)||!Number.isFinite(x+y+amount))return;
        const radius=clamp(Math.min(this.width,this.height)*.115,22,58),dx=this.width/(COLS-1),dy=this.height/(ROWS-1);
        const loX=Math.max(0,Math.floor((x-radius)/dx)),hiX=Math.min(COLS-1,Math.ceil((x+radius)/dx));
        const loY=Math.max(0,Math.floor((y-radius)/dy)),hiY=Math.min(ROWS-1,Math.ceil((y+radius)/dy));
        const old=mode==='smooth'?this.heights.slice():this.heights;
        for(let j=loY;j<=hiY;j++)for(let i=loX;i<=hiX;i++){
            const d=Math.hypot(i*dx-x,j*dy-y)/radius;if(d>=1)continue;
            const weight=(1-d*d)**2,k=j*COLS+i;
            if(mode==='smooth'){
                let sum=0,n=0;
                for(let v=Math.max(0,j-2);v<=Math.min(ROWS-1,j+2);v++)for(let u=Math.max(0,i-2);u<=Math.min(COLS-1,i+2);u++){sum+=old[v*COLS+u];n++;}
                this.heights[k]=old[k]+(sum/n-old[k])*Math.min(1,weight*amount*3);
            }else this.heights[k]=clamp(this.heights[k]+(mode==='pile'?1:-1)*weight*amount,-1,1);
        }
        this.dirty=true;
    }
    stroke(a,b,mode){
        const dist=Math.hypot(b.x-a.x,b.y-a.y),spacing=Math.max(3,Math.min(this.width,this.height)*.026);
        const n=Math.max(1,Math.min(200,Math.ceil(dist/spacing)));
        for(let i=1;i<=n;i++)this.brush(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n,mode,.22);
    }
    bound(b){
        const r=Math.min(b.r,this.width/2,this.height/2);
        if(b.x<r){b.x=r;b.vx=Math.abs(b.vx)*.45;}
        if(b.x>this.width-r){b.x=this.width-r;b.vx=-Math.abs(b.vx)*.45;}
        if(b.y<r){b.y=r;b.vy=Math.abs(b.vy)*.45;}
        if(b.y>this.height-r){b.y=this.height-r;b.vy=-Math.abs(b.vy)*.45;}
    }
    addBall(x,y){
        if(this.balls.length>=BALL_LIMIT)return null;
        const b={id:this.nextId++,x,y,vx:0,vy:0,r:11,held:false};this.bound(b);this.balls.push(b);return b;
    }
    move(b,x,y){b.x=x;b.y=y;b.vx=0;b.vy=0;this.bound(b);}
    flatten(){this.heights.fill(0);this.dirty=true;}
    reset(){this.flatten();this.balls=[];}
    step(dt=STEP){
        let hit=null;
        for(const b of this.balls){
            if(b.held)continue;
            const g=this.gradient(b.x,b.y),d=Math.hypot(g.x,g.y),v=Math.hypot(b.vx,b.vy);
            if(d<.028&&v<2){b.vx=0;b.vy=0;continue;}
            const a=clamp(d*420-9,0,550),drag=Math.exp(-1.8*dt);
            b.vx=(b.vx-(d?g.x/d*a:0)*dt)*drag;b.vy=(b.vy-(d?g.y/d*a:0)*dt)*drag;
            const speed=Math.hypot(b.vx,b.vy);if(speed>240){b.vx*=240/speed;b.vy*=240/speed;}
            b.x+=b.vx*dt;b.y+=b.vy*dt;this.bound(b);
        }
        for(let i=0;i<this.balls.length;i++)for(let j=i+1;j<this.balls.length;j++){
            const a=this.balls[i],b=this.balls[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),over=a.r+b.r-d;
            if(over<=0)continue;
            const nx=d>1e-5?dx/d:1,ny=d>1e-5?dy/d:0,wa=a.held?0:1,wb=b.held?0:1,sum=wa+wb;if(!sum)continue;
            a.x-=nx*over*wa/sum;a.y-=ny*over*wa/sum;b.x+=nx*over*wb/sum;b.y+=ny*over*wb/sum;
            const vn=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
            if(vn<0){const k=-1.35*vn/sum;a.vx-=nx*k*wa;a.vy-=ny*k*wa;b.vx+=nx*k*wb;b.vy+=ny*k*wb;if(vn<-35&&(!hit||-vn>hit.strength))hit={id:a.id,strength:-vn};}
            this.bound(a);this.bound(b);
        }
        return hit;
    }
}
