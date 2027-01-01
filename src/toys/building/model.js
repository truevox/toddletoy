// Standalone rigid-body world using the Matter solver already bundled in Phaser.
// No Phaser renderer, scene, new dependency or network service.
import Engine from 'phaser/src/physics/matter-js/lib/core/Engine.js';
import Bodies from 'phaser/src/physics/matter-js/lib/factory/Bodies.js';
import Body from 'phaser/src/physics/matter-js/lib/body/Body.js';
import Composite from 'phaser/src/physics/matter-js/lib/body/Composite.js';
import Events from 'phaser/src/physics/matter-js/lib/core/Events.js';
import Query from 'phaser/src/physics/matter-js/lib/collision/Query.js';
import Sleeping from 'phaser/src/physics/matter-js/lib/core/Sleeping.js';

export const STEP=1000/120, LIMIT=32;
export const KINDS=['block','beam','triangle','wheel','pillar'];
const COLORS=['#da6758','#579dca','#e3b34f','#69a77a','#a28aca','#df91ad'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export class BuildingWorld{
    constructor(w=480,h=300){
        this.width=w;this.height=h;this.nextId=1;this.pieces=[];this.held=new Set();
        this.engine=Engine.create({enableSleeping:true,positionIterations:8,velocityIterations:6});
        this.engine.gravity.y=1;this.engine.gravity.scale=.00075;
        this.hit=null;this.walls=[];
        Events.on(this.engine,'collisionStart',event=>{
            for(const {bodyA:a,bodyB:b} of event.pairs){
                const v=Math.hypot(a.velocity.x-b.velocity.x,a.velocity.y-b.velocity.y);
                const p=this.pieces.find(p=>p.body===a||p.body===b);
                if(p&&v>2.5&&(!this.hit||v>this.hit.strength))this.hit={id:p.id,strength:v};
            }
        });
        this.resize(w,h);
    }
    resize(w,h){
        if(!(w>0&&h>0))return;
        for(const b of this.walls)Composite.remove(this.engine.world,b);
        const oldW=this.width,oldH=this.height;
        this.width=w;this.height=h;this.unit=clamp(Math.min(w,h)*.13,28,52);
        this.walls=[
            Bodies.rectangle(w/2,h+40,w+160,80,{isStatic:true}),
            Bodies.rectangle(-40,h/2,80,h+160,{isStatic:true}),
            Bodies.rectangle(w+40,h/2,80,h+160,{isStatic:true}),
            Bodies.rectangle(w/2,-40,w+160,80,{isStatic:true})
        ];
        Composite.add(this.engine.world,this.walls);
        for(const p of this.pieces){this.place(p,p.body.position.x*w/oldW,p.body.position.y*h/oldH);Sleeping.set(p.body,false);}
    }
    add(kind,x=this.width/2,y=this.unit){
        if(!KINDS.includes(kind)||this.pieces.length>=LIMIT)return null;
        const u=this.unit,options={friction:.85,frictionStatic:1.5,restitution:.09,frictionAir:.023,density:.0018,sleepThreshold:45};
        const body=kind==='wheel'?Bodies.circle(x,y,u*.43,options):kind==='triangle'?Bodies.polygon(x,y,3,u*.66,options):
            Bodies.rectangle(x,y,kind==='beam'?u*2.15:kind==='pillar'?u*.65:u,kind==='pillar'?u*1.65:kind==='beam'?u*.46:u,options);
        if(kind==='triangle')Body.setAngle(body,-Math.PI/2);
        const p={id:this.nextId++,kind,body,color:COLORS[(this.nextId-2)%COLORS.length]};
        Composite.add(this.engine.world,body);this.pieces.push(p);this.place(p,x,y);return p;
    }
    at(x,y){
        const matches=Query.point(this.pieces.map(p=>p.body),{x,y});
        return [...this.pieces].reverse().find(p=>matches.includes(p.body))||null;
    }
    place(p,x,y){
        const b=p.body,dx=b.position.x,dy=b.position.y;
        const left=dx-b.bounds.min.x,right=b.bounds.max.x-dx,top=dy-b.bounds.min.y,bottom=b.bounds.max.y-dy;
        Body.setPosition(b,{x:clamp(x,Math.min(left,this.width/2),Math.max(this.width/2,this.width-right)),y:clamp(y,Math.min(top,this.height/2),Math.max(this.height/2,this.height-bottom))});
        Body.setVelocity(b,{x:0,y:0});Body.setAngularVelocity(b,0);Sleeping.set(b,false);
    }
    grab(p){if(this.held.has(p.id))return false;this.held.add(p.id);Body.setStatic(p.body,true);return true;}
    release(p){if(!this.held.delete(p.id))return;Body.setStatic(p.body,false);Body.setVelocity(p.body,{x:0,y:0});Sleeping.set(p.body,false);}
    rotate(p,angle){if(!p)return;Body.rotate(p.body,angle);this.place(p,p.body.position.x,p.body.position.y);}
    remove(p){if(!p)return;this.held.delete(p.id);Composite.remove(this.engine.world,p.body);this.pieces=this.pieces.filter(v=>v!==p);}
    reset(){for(const p of [...this.pieces])this.remove(p);this.hit=null;}
    tumble(){for(const p of this.pieces){if(this.held.has(p.id))continue;Sleeping.set(p.body,false);Body.setVelocity(p.body,{x:(p.id%2?1:-1)*5,y:-3});Body.setAngularVelocity(p.body,(p.id%2?1:-1)*.12);}}
    step(){this.hit=null;Engine.update(this.engine,STEP);return this.hit;}
}
