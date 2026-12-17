// Exterior reconstruction from the team's v2 photograph. Units and depths are illustrative.
import * as T from './three.module.js';

const vertexShader = `
varying vec3 p,n,v;
void main(){
  p=position;
  vec4 view=modelViewMatrix*vec4(position,1.);
  n=normalize(normalMatrix*normal);
  v=-view.xyz;
  gl_Position=projectionMatrix*view;
}`;

// Softbox highlights, cool backlight and fine printed ridges in object space.
const fragmentShader = `
varying vec3 p,n,v;
uniform vec3 pigment;
uniform float finish,grain,glass,opacity;
float spot(vec3 R,vec3 axis,float exponent){
  return pow(max(dot(R,normalize(axis)),0.),exponent);
}
void main(){
  vec3 N=normalize(n),V=normalize(v);
  float line=p.y*212.;
  float vis=1.-smoothstep(1.7,5.2,fwidth(line));
  float side=1.-abs(N.y);
  float layer=sin(line)*grain*vis*side;
  N=normalize(N+layer*vec3(0.,.045,.006));
  vec3 R=reflect(-V,N);
  float F=pow(1.-clamp(dot(V,N),0.,1.),3.);
  vec3 key=normalize(vec3(-.55,.8,.66));
  float L=.42+.78*max(dot(N,key),0.)+.3*max(dot(N,vec3(.93,.15,.38)),0.);
  vec3 c=pigment*(L+layer*.14);
  float highlight=spot(R,vec3(-.68,.67,.55),10.)+.6*spot(R,vec3(1.,.48,.5),24.);
  float rim=spot(R,vec3(.35,.75,-1.),6.)+spot(R,vec3(-.85,.4,-.7),12.);
  c+=vec3(.87,.94,1.)*highlight*(.065+finish*.72);
  c+=vec3(.34,.66,1.)*(rim*(.36+.6*finish)+F*(.54+finish*.38));
  c+=vec3(.46,.64,.96)*(.06*max(N.y,0.)+.22*spot(R,vec3(.3,-.8,-.75),9.));
  c+=vec3(.74,.85,1.)*finish*(spot(R,vec3(-.43,.65,.65),95.)+.85*spot(R,vec3(.8,.18,.36),120.));
  c+=vec3(.38,.73,1.)*finish*spot(R,vec3(-.8,-.38,.4),30.);
  float dust=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.545);
  c+=(dust-.5)*grain*.031;
  if(glass>0.){
    c+=vec3(.1,.35,.62)*pow(1.-abs(dot(V,N)),1.6);
    c+=vec3(.1,.2,.35)*spot(R,vec3(-.1,-.6,.8),25.);
  }
  gl_FragColor=vec4(c,min(1.,opacity+glass*(F*.5+highlight*.7)));
}`;

function material(rgb,finish=.15,grain=0,glass=0,opacity=1){
  return new T.ShaderMaterial({vertexShader,fragmentShader,transparent:opacity<1,depthWrite:opacity===1,
    uniforms:{
      pigment:{value:new T.Vector3(...rgb)},finish:{value:finish},grain:{value:grain},
      glass:{value:glass},opacity:{value:opacity}
    }});
}

function display(){
  const canvas=document.createElement('canvas');
  canvas.width=768;canvas.height=420;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#041126';ctx.fillRect(0,0,768,420);
  ctx.font='bold 85px monospace';ctx.shadowColor='#00aaff';ctx.shadowBlur=20;
  ctx.fillStyle='#5af8ff';
  // Values visible on the photographed display, not live telemetry.
  ['HC 1    T 31C','RH 56%','AC COOL 25C','AUTO TGT 25.0C'].forEach((s,i)=>ctx.fillText(s,24,88+i*94));
  ctx.shadowBlur=0;ctx.fillStyle='#01183155';
  for(let i=1;i<420;i+=5) ctx.fillRect(0,i,768,1.2);
  const t=new T.CanvasTexture(canvas);
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=2;
  return new T.MeshBasicMaterial({map:t});
}

function construct(){
  const group=new T.Group();
  const housing=material([.115,.118,.137],.085,1);
  const cover=material([.129,.134,.151],.10,1);
  const dark=material([.018,.023,.034],.03);
  const rubber=material([.071,.078,.087],.15,.45);
  const steel=material([.25,.25,.255],.97);
  const screw=material([.31,.285,.245],.69);
  const chrome=material([.38,.44,.51],.95);
  const blue=material([.038,.485,.79],.16,.22);
  const socket=material([.012,.078,.138],.05);
  const glass=material([.027,.052,.09],.87,0,1,.44);
  function add(g,m,x,y,z){
    const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);group.add(mesh);return mesh;
  }
  const box=(x,y,z,w,h,d,r,m,segments=3)=>add(new T.RoundedBoxGeometry(w,h,d,segments,r),m,x,y,z);
  function cylinder(x,y,z,r,h,m,sides=48,rBack=r){
    const mesh=add(new T.CylinderGeometry(r,rBack,h,sides),m,x,y,z);
    mesh.rotation.x=Math.PI/2;return mesh;
  }
  const ring=(x,y,z,r,t,m)=>add(new T.TorusGeometry(r,t,12,64),m,x,y,z);
  function dome(x,y,z,r,depth,m){
    const mesh=add(new T.SphereGeometry(r,48,24,0,Math.PI*2,0,Math.PI/2),m,x,y,z);
    mesh.scale.y=depth/r;mesh.rotation.x=Math.PI/2;return mesh;
  }
  // A stepped printed face, separate lid, and narrow dark join.
  box(0,0,-.16,7.45,3.56,2.02,.27,housing,5);
  box(0,0,.835,7.31,3.4,.16,.08,dark);
  box(0,0,1.01,7.43,3.53,.32,.155,housing,5);
  box(1.42,0,1.181,4.55,3.5,.08,.039,housing);
  box(1.56,0,1.171,4.28,3.52,.234,.115,cover,5);
  // The blue sensor grille stands proud of the top surface.
  box(-1.83,1.782,-.03,1.32,.045,.98,.02,dark);
  box(-1.83,1.845,-.03,1.21,.142,.89,.06,blue);
  for(let row=0;row<3;row++)for(let i=0;i<6;i++){
    box(-2.295+i*.186,1.915,-.296+row*.267,.115,.014,.16,.006,socket,1);
  }
  for(const x of [-2.13,-1.95,-1.6])box(x,1.842,.414,.058,.11,.014,.005,socket,1);
  // Camera recess, ribbed lens barrel, optical glass and small reflected glints.
  const x=-2.43,y=.35;
  cylinder(x,y,1.175,.863,.046,dark);
  ring(x,y,1.188,.798,.085,rubber);
  cylinder(x,y,1.23,.687,.09,dark);
  cylinder(x,y,1.3,.592,.19,rubber);
  ring(x,y,1.378,.53,.051,steel);
  cylinder(x,y,1.399,.495,.07,dark);
  for(const r of [.47,.435,.4,.365])ring(x,y,1.434,r,.012,steel);
  cylinder(x,y,1.447,.34,.027,material([.039,.082,.128],.5));
  ring(x,y,1.466,.294,.023,rubber);
  cylinder(x,y,1.47,.237,.019,dark);
  dome(x,y,1.48,.3,.104,material([.025,.049,.11],.62,0,1,.47));
  dome(x-.093,y+.11,1.576,.041,.014,new T.MeshBasicMaterial({color:0xc1eaff}));
  dome(x-.028,y+.065,1.582,.016,.013,new T.MeshBasicMaterial({color:0x6facff}));
  // Two visible recessed fasteners and the dark upper-right opening.
  for(const [a,b,z] of [[-3.235,1.285,1.17],[3.15,-1.26,1.288],[3.15,1.27,1.288]]){
    cylinder(a,b,z+.01,.395,.05,dark);
    ring(a,b,z+.035,.365,.034,rubber);
    if(b>0&&a>0){ring(a,b,z+.041,.29,.017,housing);continue}
    ring(a,b,z+.065,.282,.062,screw);
    cylinder(a,b,z+.067,.237,.076,screw);
    cylinder(a,b,z+.111,.137,.02,dark,6);
    cylinder(a,b,z+.126,.088,.02,rubber,6);
  }
  // The OLED is geometry at three depths with a self-lit, readable surface.
  box(1.84,.29,1.31,2.24,1.45,.117,.055,rubber);
  box(1.84,.29,1.369,2.125,1.34,.065,.031,dark);
  box(1.84,.292,1.395,1.946,1.175,.028,.012,material([.012,.039,.095],.28));
  add(new T.PlaneGeometry(1.84,1.01),display(),1.832,.345,1.413);
  box(1.84,-.29,1.415,1.93,.068,.031,.01,steel);
  // Clear emitters with recessed metal reflectors, pins and curved caps.
  const resin=material([.32,.55,.71],.94,0,1,.33);
  for(const a of [1.45,2.16]){
    const b=-1.392;
    cylinder(a,b,1.311,.257,.078,dark);
    cylinder(a,b,1.364,.226,.106,steel);
    ring(a,b,1.422,.19,.029,chrome);
    cylinder(a,b,1.464,.172,.098,chrome,40,.116);
    cylinder(a,b,1.516,.128,.037,material([.105,.19,.24],.6));
    box(a,b,1.539,.073,.06,.07,.021,chrome);
    cylinder(a,b,1.477,.195,.21,resin);
    dome(a,b,1.582,.195,.18,resin);
  }
  return group;
}

// Each shot specifies a camera target on the housing, rotation and framing width.
const shots=[
  {target:[0,0,.16],angle:[.29,.43,.115],width:10.15},
  {target:[-1.92,.31,1.27],angle:[-.075,-.37,-.115],width:5.42},
  {target:[1.58,-.72,1.35],angle:[-.31,.52,.14],width:5.82}
];
const mix=(a,b,t)=>a+(b-a)*t;
function eased(t){t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)}

export function start(canvas,context,software){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.1,100);
  const renderer=software?software(canvas):new T.WebGLRenderer({canvas,context,antialias:true,alpha:true});
  renderer.setClearColor(0,0);
  const body=construct();scene.add(body);
  const viewer=document.querySelector('.viewer'),stage=document.querySelector('#prototype');
  const beats=[...stage.querySelectorAll('.beat')], links=[...stage.querySelectorAll('.chapters a')];
  const media=matchMedia('(max-width:760px) and (orientation:portrait), (max-width:760px) and (min-height:481px)');
  const pivot=new T.Vector3(), pin=stage.querySelector('.pin');
  let refine, sharp=false;
  let raf=0,lastWidth=0,lastHeight=0,active=-1,suspended=false;
  const began=performance.now();
  function frame(now){
    raf=0;
    if(suspended)return;
    const bounds=stage.getBoundingClientRect();
    if(bounds.bottom<0||bounds.top>innerHeight)return;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(width<1||height<1)return;
    if(width!==lastWidth||height!==lastHeight){
      renderer.setPixelRatio(software?Math.min(sharp?2:1.25,Math.sqrt((sharp?1300000:220000)/(width*height))):Math.min(2,devicePixelRatio,Math.sqrt(1550000/(width*height))));
      renderer.setSize(width,height,false);
      camera.aspect=width/height;camera.updateProjectionMatrix();
      lastWidth=width;lastHeight=height;
    }
    const top=document.querySelector('header').getBoundingClientRect().height;
    const limit=pin.offsetHeight;
    const mobile=media.matches;
    const centers=beats.map(el=>{
      const r=el.querySelector('.copy').getBoundingClientRect();
      return r.top+r.height/2;
    });
    const center=mobile?top+limit+(innerHeight-top-limit)/2:top+limit/2;
    const stop=mobile?Math.min(center,top+limit+beats[0].offsetHeight/2):center;
    // On a phone the headline scrolls away before the model begins to turn.
    const anchors=beats.map(el=>el.getBoundingClientRect().top);
    const lensStart=top+limit;
    const scroll=mobile ? (anchors[1]>lensStart ?
      (lensStart-anchors[0])/Math.max(1,anchors[1]-anchors[0]) :
      1+(lensStart-anchors[1])/Math.max(1,anchors[2]-anchors[1])) :
      centers[1]>stop ? (stop-centers[0])/(centers[1]-centers[0]) :
      1+(stop-centers[1])/(centers[2]-centers[1]);
    const pos=Math.max(0,Math.min(2,scroll)), i=pos>=1?1:0;
    // Gently settle the product near each chapter without moving the page.
    const t=eased((pos-i-.13)/.74);
    const a=shots[i],b=shots[i+1];
    const opening=1-eased((now-began)/1100);
    const arc=Math.sin(t*Math.PI);
    const aim=a.target.map((n,j)=>mix(n,b.target[j],t));
    const angle=a.angle.map((n,j)=>mix(n,b.angle[j],t));
    const exit=eased((scroll-2.01)*1.95);
    const framing=mix(a.width,b.width,t)+arc*1.1+opening*1.2+exit*4.1+(mobile ? .8*eased(pos) : 0);
    const field=Math.max(framing/camera.aspect, mix(6.75,4.88,eased(pos))+arc*.7);
    if(mobile)aim[1]-=.25*eased(pos)*(1-eased(pos-1));
    camera.position.z=field/(2*Math.tan(camera.fov*Math.PI/360));
    body.rotation.set(angle[0]+arc*.28+opening*.31,angle[1]+opening*.65+exit*.23,angle[2]-opening*.22,'YXZ');
    body.position.copy(pivot.set(...aim).applyQuaternion(body.quaternion).negate());
    body.position.y-=opening*.68;
    renderer.render(scene,camera);
    const index=Math.round(pos);
    if(active!==index){
      active=index;
      links.forEach((link,j)=>j===index?link.setAttribute('aria-current','step'):link.removeAttribute('aria-current'));
    }
    beats.forEach((el,j)=>{
      const distance=Math.abs(scroll-j);
      const opacity=mobile?1:1-.45*eased((distance-.55)/.34);
      el.style.setProperty('--copy-opacity',j===2&&scroll>2?1:opacity);
    });
    viewer.style.setProperty('--spread',1+pos*.18+arc*.08);
    viewer.style.setProperty('--shade',1-eased(pos));
    const attention=eased((pos-.61)*3.3)*(1-eased((pos-1.08)*3.3))+eased((pos-1.65)*3.3)*(1-exit);
    viewer.style.setProperty('--focus',attention);
    if(attention>.001){
      const lens=pos<1.5;
      const here=pivot.set(...(lens?[-2.43,.35,1.46]:[1.805,-1.392,1.6])).applyMatrix4(body.matrixWorld).project(camera);
      viewer.style.setProperty('--fx',(here.x+1)*50+'%');
      viewer.style.setProperty('--fy',(1-here.y)*50+'%');
      viewer.style.setProperty('--diameter',(lens?2.12:1.66)*height/field+'px');
    }
    if(opening>0)request();
    else if(software&&!sharp){
      clearTimeout(refine);
      refine=setTimeout(()=>{sharp=true;lastWidth=0;frame(performance.now())},130);
    }
  }
  function request(){
    if(sharp){sharp=false;lastWidth=0}
    clearTimeout(refine);
    if(!raf&&!suspended)raf=requestAnimationFrame(frame);
  }
  const resize=new ResizeObserver(request);
  resize.observe(canvas);resize.observe(stage);
  window.addEventListener('scroll',request,{passive:true});
  window.addEventListener('resize',request,{passive:true});
  function suspend(){
    suspended=true;
    stage.classList.remove('mesh');
    document.querySelector('#medium').textContent='Prototype photograph';
  }
  function resume(){
    if(context?.isContextLost())return;
    suspended=false;
    frame(performance.now());
    document.querySelector('#medium').textContent='3D model';
    stage.classList.add('mesh');
    request();
  }
  canvas.addEventListener('webglcontextlost',suspend);
  return {resume,suspend};
}
