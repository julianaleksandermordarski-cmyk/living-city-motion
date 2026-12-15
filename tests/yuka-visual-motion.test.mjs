import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createYukaVisualMotion} from '../src/yuka-visual-motion.js';
const a=(id,x,z,{moving=false,indoors=false,activity=moving?'walk':'idle',yaw=null}={})=>({
 id:String(id),name:'NPC '+id,alive:true,position:{x,y:0,z},
 moving,indoors,activity,yaw,age:26,gender:'male'
});
const progress=(m,t=2)=>{for(let i=0;i<t*25;i++)m.tick(.04)};
test('YUKA actual MIT dependency is active, read-only and holds identity',()=>{
 const m=createYukaVisualMotion();const residents=Array.from({length:86},(_,i)=>a(i+1,i*2,0));
 const displayed=m.setResidents(residents);
 assert.equal(displayed.length,86);assert.equal(m.diagnostics().residents,86);
 assert.equal(m.diagnostics().engine,'YUKA-0.7.8');assert.equal(m.position('88'),null);
 assert.deepEqual(m.position('1'),{x:0,y:0,z:0});assert.equal(residents[3].position.x,6);
});
test('smoothing changes display between true canonical W68 snapshots, not engine coordinates',()=>{
 const m=createYukaVisualMotion();const first=a(88,0,0),last=a(88,3,0,{moving:true});
 m.setResidents([first]);
 const displayed=m.setResidents([last]);
 assert.equal(displayed[0].position.x,0);assert.equal(m.diagnostics().active,1);
 progress(m,.6);const x=m.position(88).x;assert(x>.15&&x<2.9,x);
 progress(m,2);assert(Math.abs(m.position(88).x-3)<.2,m.position(88).x);
 assert.equal(first.position.x,0);assert.equal(last.position.x,3);
 assert.equal(m.diagnostics().maxVisualOffset,0);
});
test('models face walking direction, including positive x in Three coordinates',()=>{
 const m=createYukaVisualMotion();m.setResidents([a(1,0,0)]);
 const out=m.setResidents([a(1,3,0,{moving:true})]);progress(m,.7);
 assert(out[0].yaw>.5&&out[0].yaw<2.0,out[0].yaw);
 assert(out[0].visualMoving===true);
 assert(out[0].stepPhase>0);
});
test('full 86 IDs remain stable; births and deaths affect no other resident',()=>{
 const m=createYukaVisualMotion();const old=Array.from({length:86},(_,i)=>a(i+1,i*.4,2));
 m.setResidents(old);
 const next=[...old.slice(0,85),a(88,30,30),a(89,31,31)];
 const out=m.setResidents(next);
 assert.equal(new Set(out.map(x=>x.id)).size,87);
 assert.equal(m.diagnostics().residents,87);
 assert.equal(m.position(86),null);
 assert.deepEqual(m.position(88),{x:30,y:0,z:30});
});
test('a resident who is idle does not invent a walk or extra event',()=>{
 const m=createYukaVisualMotion();m.setResidents([a(1,0,0)]);
 const out=m.setResidents([a(1,2,0,{moving:false,activity:'sleep'})]);
 assert.equal(out[0].activity,'sleep');assert.equal(out[0].visualMoving,false);
 assert.equal(m.position(1).x,2);progress(m,2);assert.equal(m.position(1).x,2);
});
test('large jumps are teleports, never fabricated paths across the city',()=>{
 const m=createYukaVisualMotion({maxGlideMeters:5});m.setResidents([a(1,0,0)]);
 m.setResidents([a(1,70,0,{moving:true})]);
 assert.equal(m.position(1).x,70);assert.equal(m.diagnostics().active,0);
 assert.equal(m.diagnostics().teleports,1);
});
test('never smooths through footprint of canonical V4 buildings',()=>{
 const m=createYukaVisualMotion({maxGlideMeters:15});
 const building={id:'home01',kind:'home',x:1,y:-.3,w:1,h:.6};
 m.setResidents([a(1,0,0)],{buildings:[building]});
 m.setResidents([a(1,9,0,{moving:true})]);
 assert.equal(m.position(1).x,9);
 assert.equal(m.diagnostics().obstacleGates,1);
});
test('confirmed indoor resident remains hidden while no room is open',()=>{
 const m=createYukaVisualMotion();const x=-100000;
 const result=m.setResidents([a(88,x,x,{indoors:true})]);
 assert.equal(result[0].position.x,x);
 assert.equal(m.diagnostics().active,0);
 m.setResidents([a(88,4,4,{indoors:false,moving:true})]);
 assert.deepEqual(m.position(88),{x:4,y:0,z:4});
});
test('indoor room position never glides to public outdoor coordinates',()=>{
 const m=createYukaVisualMotion();
 m.setResidents([a(42,2,2,{indoors:true})]);
 m.setResidents([a(42,2.7,2.7,{indoors:true,moving:true})]);
 assert.equal(m.diagnostics().active,0);
 assert.equal(m.position(42).x,2.7);
});
test('frame-time spikes use bounded substeps without 90-second jumps',()=>{
 const m=createYukaVisualMotion();m.setResidents([a(1,0,0)]);
 m.setResidents([a(1,4,0,{moving:true})]);m.tick(90);
 assert(m.position(1).x<1.5,m.position(1).x);
});
test('new SSE target starts from current visual location, not previous canonical snapshot',()=>{
 const m=createYukaVisualMotion();m.setResidents([a(1,0,0)]);
 m.setResidents([a(1,3,0,{moving:true})]);progress(m,.55);
 const x=m.position(1).x;
 m.setResidents([a(1,5,0,{moving:true})]);
 assert(Math.abs(m.position(1).x-x)<.001);
 progress(m,3);
 assert(Math.abs(m.position(1).x-5)<.25);
});

test('YUKA advances at 2 FPS instead of lagging 80ms per half-second',()=>{
 const m=createYukaVisualMotion();m.setResidents([a(1,0,0)]);
 m.setResidents([a(1,3,0,{moving:true})]);m.tick(.5);
 assert(m.position(1).x>.45,m.position(1).x);
});

test('accepted V5 road corner prevents YUKA from cutting across an obstacle',()=>{
 const m=createYukaVisualMotion();
 const obstacle={id:'office',kind:'office',x:.35,y:.35,w:.30,h:.30};
 const old=a(1,0,0,{moving:true});old.route=[{x:3,y:0,z:0},{x:3,y:0,z:4}];
 m.setResidents([old],{buildings:[obstacle]});
 const now=a(1,3,3,{moving:true});now.route=[{x:3,y:0,z:4}];
 const out=m.setResidents([now]);
 assert.equal(m.diagnostics().routeTurns,1,'confirmed V5 waypoint used');
 assert.equal(m.diagnostics().obstacleGates,0,'valid route avoids false teleport');
 progress(m,.65);
 const first=m.position(1);
 assert(first.x>.3&&first.z<.12,JSON.stringify(first));
 progress(m,3.8);
 const last=m.position(1);
 assert(Math.abs(last.x-3)<.2&&Math.abs(last.z-3)<.3,JSON.stringify(last));
 assert.equal(out[0].id,'1');
 assert.equal(now.position.x,3,'source coordinates untouched');
});
test('we never invent a route when only an unauthoritative corner is known',()=>{
 const m=createYukaVisualMotion();
 const obstacle={id:'office',kind:'office',x:.35,y:.35,w:.30,h:.30};
 const old=a(1,0,0,{moving:true});old.route=[];
 m.setResidents([old],{buildings:[obstacle]});
 m.setResidents([a(1,3,3,{moving:true})]);
 assert.equal(m.diagnostics().routeTurns,0);
 assert.equal(m.diagnostics().obstacleGates,1);
 assert.deepEqual(m.position(1),{x:3,y:0,z:3});
});