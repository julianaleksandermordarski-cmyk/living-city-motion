// Licensed dependency: YUKA 0.7.8 (MIT). Visual motion only; the V53/W68
// canonical coordinates, actions, age, money and AI remain authoritative.
import {Vehicle,Vector3,ArriveBehavior} from 'yuka';

const finite=Number.isFinite;
const d2=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const normalizeAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const targetOf=a=>new Vector3(Number(a.position?.x),Number(a.position?.y||0),Number(a.position?.z));
const movingSource=a=>a.moving===true && a.indoors!==true;
const positionValid=p=>finite(p.x)&&finite(p.y)&&finite(p.z)&&Math.abs(p.x)<20000&&Math.abs(p.z)<20000;
const insideRect=(point,rect)=>point.x>=rect.x0&&point.x<=rect.x1&&point.z>=rect.z0&&point.z<=rect.z1;
function segmentHitsRect(a,b,r){
 // 2D Liang–Barsky: a straight interpolation must not cut through a building.
 let enter=0,exit=1;
 const dx=b.x-a.x,dz=b.z-a.z;
 for(const [p,q] of [[-dx,a.x-r.x0],[dx,r.x1-a.x],[-dz,a.z-r.z0],[dz,r.z1-a.z]]){
  if(Math.abs(p)<1e-9){if(q<0)return false;continue;}
  const ratio=q/p;
  if(p<0){enter=Math.max(enter,ratio);}else{exit=Math.min(exit,ratio);}
  if(enter>exit)return false;
 }
 return exit>0.015&&enter<0.985;
}
function geometry(buildings=[]){
 return buildings.filter(b=>!['park','cemetery'].includes(String(b.kind||'').toLowerCase()))
  .filter(b=>[b.x,b.y,b.w,b.h].every(finite)&&b.w>0&&b.h>0)
  .map(b=>({x0:(b.x-.07)*3,x1:(b.x+b.w+.07)*3,
    z0:(b.y-.07)*3,z1:(b.y+b.h+.07)*3,id:String(b.id)}));
}
function clearOutdoorSegment(a,b,obstacles){
 if(obstacles.some(r=>insideRect(a,r)||insideRect(b,r)))return false;
 return !obstacles.some(r=>segmentHitsRect(a,b,r));
}
function yawFromMotion(dx,dz){return Math.atan2(dx,dz);}
// Constrain YUKA interpolation to the ORIGINAL V5 road polyline. The
// waypoints are evidence from a prior accepted W68 snapshot, NOT a second
// navigation engine. This only reconstructs the short segment already travelled.
function routeBetweenVisualAndCanonical(visual,newCanonical,previous,obstacles,maxDistance){
 const raw=Array.isArray(previous?.route)?previous.route:[];
 const former=previous?targetOf(previous):null;
 if(former&&positionValid(former)&&raw.length){
  const path=[former,...raw.slice(0,48).map(pt=>new Vector3(Number(pt.x),0,Number(pt.z)))]
   .filter(positionValid);
  let bestSegment=-1,bestDistance=Infinity;
  for(let i=0;i<path.length-1;i++){
   const A=path[i],B=path[i+1],vx=B.x-A.x,vz=B.z-A.z;
   const d=vx*vx+vz*vz;if(d<.002)continue;
   const u=clamp(((newCanonical.x-A.x)*vx+(newCanonical.z-A.z)*vz)/d,0,1);
   const candidate={x:A.x+u*vx,z:A.z+u*vz};
   const error=d2(candidate,newCanonical);
   if(error<bestDistance){bestDistance=error;bestSegment=i;}
  }
  if(bestSegment>0 && bestDistance<.68){
   const result=[...path.slice(1,bestSegment+1),newCanonical];
   const stops=result.filter((v,i)=>i===result.length-1 || d2(v,result[i+1])>.04);
   const legs=[visual,...stops];
   const length=legs.slice(1).reduce((total,p,i)=>total+d2(legs[i],p),0);
   if(length<=maxDistance*1.30 && legs.slice(1).every((pt,i)=>clearOutdoorSegment(legs[i],pt,obstacles)))
    return stops;
  }
 }
 return clearOutdoorSegment(visual,newCanonical,obstacles)?[newCanonical]:null;
}
export function createYukaVisualMotion({maxGlideMeters=7.2,walkSpeed=2.65,force=20}={}){
 const actors=new Map();
 let obstacles=[],snapshots=0,teleports=0,obstacleGates=0,animatedFrames=0,routeTurns=0;
 let currentIds=[];
 function setBuildings(buildings){obstacles=geometry(buildings);}
 function recordOf(source){
  const p=targetOf(source);
  const vehicle=new Vehicle();
  vehicle.position.copy(p);
  vehicle.mass=.28;
  vehicle.maxSpeed=walkSpeed;
  vehicle.maxForce=force;
  const target=p.clone();
  vehicle.steering.add(new ArriveBehavior(target,.7,.09));
  const display={...source,position:{x:p.x,y:p.y,z:p.z},yaw:finite(source.yaw)?source.yaw:0,visualMoving:false,stepPhase:0};
  return {vehicle,target,display,source,active:false,stops:[target.clone()],indoors:!!source.indoors,desiredYaw:display.yaw};
 }
 function setResidents(residents,{buildings=null}={}){
  if(buildings)setBuildings(buildings);
  const seen=new Set(),out=[];
  for(const source of residents){
   if(source?.id==null||seen.has(String(source.id)))throw Error('Invalid or duplicate canonical resident');
   seen.add(String(source.id));
   const id=String(source.id),newPos=targetOf(source);
   // Existing W75 projection intentionally parks residents who are indoors
   // with no open room at (-100000,-100000), instead of inventing outdoor bodies.
   const hiddenIndoor=source.indoors===true&&newPos.x===-100000&&newPos.z===-100000;
   if(!positionValid(newPos)&&!hiddenIndoor)throw Error('Invalid canonical visual position for '+id);
   let st=actors.get(id);
   if(!st){st=recordOf(source);actors.set(id,st);out.push(st.display);continue;}
   const old=st.vehicle.position,delta=d2(old,newPos);
   const sameRoom=st.indoors===!!source.indoors;
   const stops=movingSource(source)&&sameRoom&&delta>.035&&delta<=maxGlideMeters?
     routeBetweenVisualAndCanonical(old,newPos,st.source,obstacles,maxGlideMeters):null;
   const canGlide=Array.isArray(stops)&&stops.length>0;
   if(movingSource(source)&&delta>.035&&delta<=maxGlideMeters&&!canGlide)obstacleGates++;
   st.source=source;st.indoors=!!source.indoors;st.display={...source,
     // Reuse the displayed location, never replace it with a canonical teleport during a safe glide.
     position:{...st.display.position},yaw:st.display.yaw,visualMoving:canGlide,stepPhase:st.display.stepPhase||0};
   const display=st.display;
   if(canGlide){
    st.stops=stops;
    st.target.copy(st.stops[0]);st.active=true;
    if(stops.length>1)routeTurns++;
    st.desiredYaw=yawFromMotion(st.target.x-old.x,st.target.z-old.z);
    // Source route merely guides the short visible interpolation; no new V5 travel.
   }else{
    if(delta>.035)teleports++;
    st.vehicle.position.copy(newPos);st.vehicle.velocity.set(0,0,0);
    st.target.copy(newPos);st.stops=[newPos];st.active=false;
    display.position.x=newPos.x;display.position.y=newPos.y;display.position.z=newPos.z;
    if(finite(source.yaw))st.desiredYaw=source.yaw;
   }
   out.push(display);
  }
  for(const id of actors.keys())if(!seen.has(id))actors.delete(id);
  snapshots++;currentIds=[...seen];
  return out;
 }
 function tick(deltaTime){
  // At 2 FPS the old W78 render loop advanced movement only 80ms per
  // 500ms frame. YUKA is inexpensive: advance visual time in bounded
  // 40-50ms steps instead of lagging behind each real W68 delta.
  const seconds=clamp(Number(deltaTime)||0,0,.65);
  if(seconds<=0)return;
  const steps=Math.max(1,Math.ceil(seconds/.045)),step=seconds/steps;
  for(const st of actors.values()){
   const display=st.display;
   if(st.active){
    for(let i=0;i<steps&&st.active;i++){
     const before=st.vehicle.position.clone();
     st.vehicle.update(step);
     // YUKA is allowed only to interpolate BETWEEN accepted physical positions.
     const current=st.vehicle.position;
     const remain=d2(current,st.target),progress=d2(before,current);
     if(remain<.11&&st.stops.length>1){
      current.copy(st.target);
      st.stops.shift();st.target.copy(st.stops[0]);
      st.vehicle.velocity.set(0,0,0);
     }else if(remain<.09||remain>maxGlideMeters+.001||
        !clearOutdoorSegment(current,st.target,obstacles)){
      current.copy(st.target);st.vehicle.velocity.set(0,0,0);st.active=false;
     }
     if(progress>.002){
      st.desiredYaw=yawFromMotion(current.x-before.x,current.z-before.z);
      animatedFrames++;
     }
    }
    const current=st.vehicle.position;
    display.position.x=current.x;display.position.y=current.y;display.position.z=current.z;
   }
   display.visualMoving=st.active;
   if(st.active)display.stepPhase=(display.stepPhase||0)+seconds*11;
   const difference=normalizeAngle(st.desiredYaw-(Number(display.yaw)||0));
   display.yaw=normalizeAngle((Number(display.yaw)||0)+clamp(difference,-seconds*5,seconds*5));
  }
 }
 function diagnostics(){
  const live=[...actors.values()];
  return {engine:'YUKA-0.7.8',licensed:'MIT',mode:'VISUAL_READ_ONLY',
   residents:actors.size,snapshots,animatedFrames,active:live.filter(s=>s.active).length,
   ids:currentIds.length,teleports,obstacleGates,routeTurns,
   maxVisualOffset:Math.max(0,...live.filter(s=>!s.indoors).map(s=>Number(d2(s.vehicle.position,targetOf(s.source)).toFixed(3))))};
 }
 const position=id=>{const p=actors.get(String(id))?.display.position;return p?{...p}:null;};
 return {setResidents,setBuildings,tick,position,diagnostics};
}