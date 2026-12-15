import { createYukaVisualMotion } from '../src/yuka-visual-motion.js';
const motion = createYukaVisualMotion();
const agent = (x, moving=false) => ({id:'demo',position:{x,y:0,z:0},moving});
motion.setResidents([agent(0)]);
motion.setResidents([agent(3,true)]);
for(let i=0;i<60;i++) {
  motion.tick(1/30);
  if(i%15===0) console.log(i, motion.position('demo'));
}
console.log(motion.diagnostics());
