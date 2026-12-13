'use strict';
const one = s => document.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
const menu = one('#menu');
function navigation(open) {
  menu.setAttribute('aria-expanded', String(open));
  one('nav').classList.toggle('open',open);
}
menu.onclick = () => navigation(menu.getAttribute('aria-expanded') !== 'true');
document.addEventListener('click',event => {
  if (!menu.contains(event.target)) navigation(false);
});
document.querySelector('header').addEventListener('focusout',event => {
  if (!event.currentTarget.contains(event.relatedTarget)) navigation(false);
});
// Anchor tracking uses the viewport height, including on wide screens.
const sections = all('nav a').map(link=>[link,one(link.hash)]);
let updating=false;
function trackSection(){
  if(updating)return;
  updating=true;
  requestAnimationFrame(()=>{
    updating=false;
    const edge=Math.max(85,innerHeight*.24);
    const atEnd=scrollY+innerHeight>=document.documentElement.scrollHeight-2;
    const current=atEnd?sections.at(-1):sections.filter(([,el])=>el.getBoundingClientRect().top<=edge).pop();
    for(const section of sections){
      const [link]=section;
      const active=current===section;
      link.classList.toggle('current',active);
      if(active)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    }
  });
}
addEventListener('scroll',trackSection,{passive:true});
addEventListener('resize',trackSection);
trackSection();

document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && menu.getAttribute('aria-expanded')==='true'){
    navigation(false);
    menu.focus();
  }
});
// The displayed 26°C starting point is illustrative. Actual settings vary.
const buttons=all('.states button');
const humidity=one('#humidity');
const lab=one('#lab');
const states=[
  ['OFF','Empty room · AC off','After three minutes without anyone in the room, OCCA sends the off command.'],
  ['25°C','Two people · Cooling','With a starting point of 26°C, OCCA lowers the setting by one degree.'],
  ['23°C','Six people · Cooling','With the same 26°C starting point, OCCA lowers the setting by three degrees.']
];
function updateRoom(i) {
  const high=humidity.getAttribute('aria-pressed')==='true';
  const dry=high && i!==0;
  const [display,title,detail]=dry ?
    ['DRY', (i===1?'Two':'Six')+' people · Dry mode','Humidity has stayed at or above 65% for ten minutes. OCCA asks the AC to remove moisture.'] : states[i];
  buttons.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
  lab.dataset.state=i;
  lab.dataset.mode=dry?'dry':i===0?'off':'cool';
  one('#unit-setting').textContent=display;
  one('.readout').textContent=display;
  one('.response strong').textContent=title;
  one('.response p').textContent=detail;
  one('.readout').setAttribute('aria-hidden',String(dry || !i));
}
buttons.forEach((button,i)=>button.onclick=()=>updateRoom(i));
humidity.onclick=()=>{
  humidity.setAttribute('aria-pressed',String(humidity.getAttribute('aria-pressed')!=='true'));
  updateRoom(Number(lab.dataset.state));
};
updateRoom(1);
document.documentElement.classList.add('js');

// No scroll interception. Reduced motion and unsupported devices keep the photograph.
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const canvas=one('#model');
let engine,loading=false;
async function selectView(){
  if(motion.matches){engine?.suspend();return}
  if(engine){engine.resume();return}
  if(loading)return;
  loading=true;
  try{
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
    if(!context && (navigator.connection?.saveData || navigator.hardwareConcurrency < 4))return;
    const cpu=context?null:(await import('./software.js')).software;
    const {start}=await import('./product.js');
    engine=start(canvas,context,cpu);
    if(!motion.matches)engine.resume();
  }catch{
    engine?.suspend();
  }finally{loading=false}
}
motion.addEventListener('change',selectView);
canvas.addEventListener('webglcontextrestored',selectView);
selectView();
