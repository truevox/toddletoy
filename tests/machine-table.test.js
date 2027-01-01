import {MachineWorld,MAX_PARTS,MAX_LINKS} from '../src/toys/machine/model.js';

const run=(world,steps=60)=>{for(let i=0;i<steps;i++)world.step();};

describe('MachineWorld',()=>{
    test('meshed gears turn in opposite directions at the tooth-radius ratio',()=>{
        const w=new MachineWorld();
        const motor=w.add('motor',100,100);
        const gear=w.add('smallGear',135,100);
        expect(w.links).toEqual([{a:motor.id,b:gear.id,kind:'gear'}]);
        expect(Math.hypot(motor.x-gear.x,motor.y-gear.y)).toBeCloseTo(36);
        expect(w.toggleMotor()).toBe(true);
        run(w);
        expect(motor.angle).toBeGreaterThan(0);
        expect(gear.angle).toBeLessThan(0);
        expect(gear.angle).toBeCloseTo(-motor.angle,5);
        expect(w.toggleMotor()).toBe(false);
        const stopped=motor.angle;
        run(w,10);
        expect(motor.angle).toBe(stopped);
    });
    test('visible tooth counts and pitch radii have the same mechanical ratio',()=>{
        const w=new MachineWorld();
        expect(w.gearRadius('largeGear')/w.gearRadius('smallGear')).toBeCloseTo(18/12);
        expect(w.gearRadius('motor')/w.gearRadius('smallGear')).toBeCloseTo(1);
    });
    test('motor casing is a hittable part, not dead decorative space',()=>{
        const w=new MachineWorld();
        const motor=w.add('motor',160,120);
        expect(w.at(motor.x-38,motor.y)).toBe(motor);
        expect(w.at(motor.x,motor.y)).toBe(motor);
    });
    test('gear snapping never clips a part against the workbench edge',()=>{
        const w=new MachineWorld();
        const a=w.add('smallGear',30,150);
        const b=w.add('smallGear',30,150);
        expect(a.x).toBeGreaterThanOrEqual(w.gearRadius(a.kind)+8);
        expect(b.x).toBeGreaterThanOrEqual(w.gearRadius(b.kind)+8);
        const rightA=w.add('smallGear',450,150),rightB=w.add('smallGear',450,150);
        expect(rightA.x).toBeLessThanOrEqual(w.width-w.gearRadius(rightA.kind)-8);
        expect(rightB.x).toBeLessThanOrEqual(w.width-w.gearRadius(rightB.kind)-8);
        expect(w.parts.every(p=>p.x>=w.gearRadius(p.kind)+8&&p.x<=w.width-w.gearRadius(p.kind)-8)).toBe(true);
    });
    test('large gears reduce speed and a hand crank drives a gear train',()=>{
        const w=new MachineWorld();
        const crank=w.add('crank',100,100);
        const large=w.add('largeGear',146,100);
        expect(w.links).toHaveLength(1);
        expect(w.turnCrank(crank.id,Math.PI/2)).toBe(true);
        expect(crank.angle).toBeCloseTo(Math.PI/2);
        expect(large.angle).toBeCloseTo(-Math.PI/2*18/27);
        expect(w.turnCrank(crank.id,0)).toBe(false);
    });
    test('an open belt carries rotation in the same direction with pulley ratios',()=>{
        const w=new MachineWorld();
        const motor=w.add('motor',80,100);
        const pulley=w.add('pulley',180,100);
        const fan=w.add('fan',280,100);
        expect(w.connectBelt(motor.id,pulley.id)).toBe(true);
        expect(w.connectBelt(pulley.id,fan.id)).toBe(true);
        expect(w.links.map(v=>v.kind)).toEqual(['belt','belt']);
        w.toggleMotor();run(w);
        expect(motor.angle).toBeGreaterThan(0);
        expect(pulley.angle).toBeGreaterThan(0);
        expect(fan.angle).toBeGreaterThan(0);
        expect(pulley.angle).toBeCloseTo(motor.angle*21/22,5);
        expect(fan.angle).toBeCloseTo(motor.angle*21/18,5);
    });
    test('rejects invalid belts and closed loops without corrupting the train',()=>{
        const w=new MachineWorld();
        const motor=w.add('motor',80,100),a=w.add('pulley',180,100),b=w.add('fan',280,100);
        expect(w.connectBelt(motor.id,motor.id)).toBe(false);
        expect(w.connectBelt(motor.id,a.id)).toBe(true);
        expect(w.connectBelt(a.id,b.id)).toBe(true);
        expect(w.connectBelt(b.id,motor.id)).toBe(false);
        expect(w.connectBelt(a.id,999)).toBe(false);
        expect(w.links).toHaveLength(2);
    });
    test('gear teeth snap together and moving a gear apart disconnects it',()=>{
        const w=new MachineWorld();
        const a=w.add('smallGear',100,100),b=w.add('largeGear',144,100);
        expect(w.links).toHaveLength(1);
        expect(Math.hypot(a.x-b.x,a.y-b.y)).toBeCloseTo(45);
        w.move(b.id,260,200);w.finishMove(b.id);
        expect(w.links).toHaveLength(0);
    });
    test('crank is a manual input, motor takes precedence, and reset preserves parts',()=>{
        const w=new MachineWorld();
        const crank=w.add('crank',100,100),motor=w.add('motor',250,100);
        expect(w.turnCrank(crank.id,.5)).toBe(true);
        expect(w.toggleMotor()).toBe(true);
        expect(w.turnCrank(crank.id,.5)).toBe(false);
        run(w,10);
        expect(motor.angle).toBeGreaterThan(0);
        w.reset();
        expect(w.motorOn).toBe(false);
        expect(w.parts).toHaveLength(2);
        expect(w.parts.every(p=>p.angle===0)).toBe(true);
    });
    test('removal cleans links and removing the motor stops it',()=>{
        const w=new MachineWorld();
        const motor=w.add('motor',80,100),pulley=w.add('pulley',180,100);
        w.connectBelt(motor.id,pulley.id);w.toggleMotor();
        expect(w.remove(motor.id)).toBe(true);
        expect(w.motorOn).toBe(false);expect(w.links).toHaveLength(0);
        expect(w.remove(999)).toBe(false);
    });
    test('bounds parts, one motor and connection counts',()=>{
        const w=new MachineWorld();
        expect(w.add('motor',100,100)).not.toBeNull();
        expect(w.add('motor',120,100)).toBeNull();
        for(let i=0;i<MAX_PARTS;i++)w.add('smallGear',20+i*25,260);
        expect(w.parts.length).toBe(MAX_PARTS);
        expect(w.add('fan',200,150)).toBeNull();
        expect(w.links.length).toBeLessThanOrEqual(MAX_LINKS);
        expect(w.add('not-a-part',20,20)).toBeNull();
    });
    test('resize preserves the relative arrangement and clear removes everything',()=>{
        const w=new MachineWorld();
        const a=w.add('smallGear',100,100),b=w.add('smallGear',134,100);
        w.resize(960,600);
        expect(a.x).toBe(200);expect(a.y).toBe(200);
        expect(b.x).toBe(272);expect(b.y).toBe(200);
        expect(w.links).toHaveLength(1);
        w.clear();
        expect(w.parts).toHaveLength(0);expect(w.links).toHaveLength(0);expect(w.motorOn).toBe(false);
    });
});
