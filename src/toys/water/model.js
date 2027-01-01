// Conservative, qualitative surface-flow grid. Not a Navier-Stokes solver.
export const COLS=64, ROWS=44, STEP=1/60, MAX_WATER=600, FLOAT_LIMIT=12;
const N=COLS*ROWS,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export class WaterWorld{
    constructor(w=480,h=300){
        this.width=w;this.height=h;this.depth=new Float32Array(N);
        this.bed=new Float32Array(N);this.wall=new Uint8Array(N);
        this.fx=new Float32Array(N);this.fy=new Float32Array(N);
        this.floats=[];this.nextId=1;this.tick=0;this.total=0;
    }
    resize(w,h){if(w>0&&h>0){for(const f of this.floats){f.x*=w/this.width;f.y*=h/this.height;}this.width=w;this.height=h;}}
    cell(x,y){return clamp(Math.floor(y/this.height*ROWS),0,ROWS-1)*COLS+clamp(Math.floor(x/this.width*COLS),0,COLS-1);}
    base(k){return this.bed[k]+.42*(1-Math.floor(k/COLS)/(ROWS-1));}
    mass(){return this.depth.reduce((s,v)=>s+v,0);}
    brush(x,y,mode,amount=.36){
        if(!Number.isFinite(x+y+amount))return;
        const cx=x/this.width*COLS-.5,cy=y/this.height*ROWS-.5,r=mode==='dam'?1.6:mode==='channel'?2.3:2.8;
        let available=Math.max(0,MAX_WATER-this.mass());
        for(let j=Math.max(0,Math.floor(cy-r));j<=Math.min(ROWS-1,Math.ceil(cy+r));j++)
        for(let i=Math.max(0,Math.floor(cx-r));i<=Math.min(COLS-1,Math.ceil(cx+r));i++){
            const d=Math.hypot(i-cx,j-cy)/r;if(d>=1)continue;
            const k=j*COLS+i,weight=1-d*d;
            if(mode==='dam'){
                // A wall cannot delete water or trap an existing float inside it.
                if(this.depth[k]<1e-6&&!this.floats.some(f=>this.cell(f.x,f.y)===k))this.wall[k]=1;
            }else if(mode==='channel'){this.wall[k]=0;this.bed[k]=Math.max(-.85,this.bed[k]-.22*weight);}
            else if(mode==='pour'&&!this.wall[k]){const add=Math.min(available,amount*weight,Math.max(0,2.8-this.depth[k]));this.depth[k]+=add;available-=add;}
            else if(mode==='drain')this.depth[k]=Math.max(0,this.depth[k]-amount*weight);
        }
        this.total=this.mass();
    }
    stroke(a,b,mode){
        const n=Math.max(1,Math.min(160,Math.ceil(Math.hypot((b.x-a.x)/this.width*COLS,(b.y-a.y)/this.height*ROWS)*1.4)));
        for(let i=1;i<=n;i++)this.brush(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n,mode,mode==='pour'?.16:.36);
    }
    addFloat(x,y,kind='boat'){
        if(this.floats.length>=FLOAT_LIMIT||this.wall[this.cell(x,y)])return null;
        const f={id:this.nextId++,kind,x:clamp(x,10,this.width-10),y:clamp(y,10,this.height-10),angle:0,held:false};
        this.floats.push(f);return f;
    }
    moveFloat(f,x,y){x=clamp(x,10,this.width-10);y=clamp(y,10,this.height-10);if(!this.wall[this.cell(x,y)]){f.x=x;f.y=y;}}
    clearWater(){this.depth.fill(0);this.fx.fill(0);this.fy.fill(0);this.total=0;}
    reset(){this.clearWater();this.bed.fill(0);this.wall.fill(0);this.floats=[];}
    step(){
        this.fx.fill(0);this.fy.fill(0);
        const transfer=(a,b,dx,dy)=>{
            if(this.wall[a]||this.wall[b])return;
            const delta=this.base(a)+this.depth[a]-this.base(b)-this.depth[b];
            const v=delta>0?Math.min(delta*.17,this.depth[a]*.26):Math.max(delta*.17,-this.depth[b]*.26);
            if(Math.abs(v)<1e-9)return;
            this.depth[a]-=v;this.depth[b]+=v;
            this.fx[a]+=v*dx;this.fx[b]+=v*dx;this.fy[a]+=v*dy;this.fy[b]+=v*dy;
        };
        // Alternate sweep direction to avoid a persistent left/right bias.
        const reverse=(this.tick++&1)!==0;
        for(let q=0;q<N;q++){
            const k=reverse?N-1-q:q;
            if(k%COLS<COLS-1)transfer(k,k+1,1,0);
            if(k<N-COLS)transfer(k,k+COLS,0,1);
        }
        for(const f of this.floats){
            if(f.held)continue;
            const k=this.cell(f.x,f.y),d=this.depth[k];
            if(d<.035||this.wall[k])continue;
            let dx=this.fx[k]/Math.max(.07,d)*this.width/COLS*1.65;
            let dy=this.fy[k]/Math.max(.07,d)*this.height/ROWS*1.65;
            const len=Math.hypot(dx,dy),cap=Math.min(this.width/COLS,this.height/ROWS)*.35;
            if(len>cap){dx*=cap/len;dy*=cap/len;}
            const x=clamp(f.x+dx,10,this.width-10),y=clamp(f.y+dy,10,this.height-10);
            if(!this.wall[this.cell(x,y)]&&this.depth[this.cell(x,y)]>.015){
                f.x=x;f.y=y;if(len>.03)f.angle=Math.atan2(dy,dx);
            }
        }
        this.total=this.mass();
    }
}
