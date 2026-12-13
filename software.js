// A small depth-buffer rasterizer for desktops with GPU acceleration disabled.
// Uses the same indexed geometry, perspective camera, light directions and focus points.
// Render at modest resolution during movement, then refine the settled frame.
export function software(canvas){
  const ctx=canvas.getContext('2d',{alpha:true});
  const cache=new WeakMap();
  let image,depth,w,h,scale=1;
  const light=(a,b,c)=>{
    const l=Math.hypot(a,b,c);
    return [a/l,b/l,c/l];
  };
  const axes=[[-.68,.67,.55],[1,.48,.5],[.35,.75,-1],[-.85,.4,-.7],[-.43,.65,.65],[.8,.18,.36],[-.8,-.38,.4],[-.1,-.6,.8],[.3,-.8,-.75]].map(x=>light(...x));
  const size=256;
  // A view-normal lookup table gives rounded parts continuous specular reflections.
  const table=new Float32Array(size*size*8);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=i/127.5-1,y=j/127.5-1,z=Math.sqrt(Math.max(0,1-x*x-y*y));
    const a=2*z*x,b=2*z*y,c=2*z*z-1;
    const at=(k,n)=>Math.pow(Math.max(0,a*axes[k][0]+b*axes[k][1]+c*axes[k][2]),n);
    const f=(1-z)**3, hi=at(0,10)+.6*at(1,24),rim=at(2,6)+at(3,12);
    const spec=at(4,95)+.85*at(5,120),off=at(6,30);
    const q=(j*size+i)*8;
    table[q]=(.42+.78*Math.max(0,-.464*x+.67*y+.57*z)+.3*Math.max(0,.93*x+.15*y+.38*z))*255;
    table[q+1]=(.36*rim+f*.54)*255;
    table[q+2]=(.6*rim+f*.38)*255;
    table[q+3]=hi*255;
    table[q+4]=spec*255;
    table[q+5]=off*255;
    table[q+6]=(.06*Math.max(y,0)+.22*at(8,9))*255;
    table[q+7]=Math.pow(1-z,1.6)*255+at(7,25)*140;
  }

  function render(scene,camera){
    scene.updateMatrixWorld();camera.updateMatrixWorld();
    const data=image.data;data.fill(0);depth.fill(-1);
    const f=h*camera.projectionMatrix.elements[5]/2;
    const group=scene.children[0], cz=camera.position.z;
    for(const transparent of [false,true])for(const mesh of group.children){
      const m=mesh.material,geo=mesh.geometry;
      if(m.transparent!==transparent)continue;
      let state=cache.get(mesh);
      if(!state){
        const n=geo.attributes.position.count;
        state={verts:new Float32Array(n*8),len:n};
        if(m.map){
          const el=m.map.image;
          state.texture=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
        }
        cache.set(mesh,state);
      }
      const {verts:v,len,texture}=state;
      const e=mesh.matrixWorld.elements;
      const p=geo.attributes.position.array,n=geo.attributes.normal.array,uv=geo.attributes.uv.array;
      const sx=1/(mesh.scale.x**2),sy=1/(mesh.scale.y**2),sz=1/(mesh.scale.z**2);
      for(let k=0;k<len;k++){
        const l=3*k,o=k*8,x=p[l],y=p[l+1],z=p[l+2];
        const X=e[0]*x+e[4]*y+e[8]*z+e[12],Y=e[1]*x+e[5]*y+e[9]*z+e[13];
        const iz=1/(cz-e[2]*x-e[6]*y-e[10]*z-e[14]);
        v[o]=w*.5+X*f*iz;v[o+1]=h*.5-Y*f*iz;v[o+2]=iz;
        const a=n[l]*sx,b=n[l+1]*sy,c=n[l+2]*sz;
        const l2=1/Math.sqrt(a*a/sx+b*b/sy+c*c/sz);
        v[o+3]=((e[0]*a+e[4]*b+e[8]*c)*l2+X*iz*.35)*127.5+127.5;
        v[o+4]=((e[1]*a+e[5]*b+e[9]*c)*l2+Y*iz*.35)*127.5+127.5;
        v[o+5]=y*iz;v[o+6]=uv[k*2]*iz;v[o+7]=uv[k*2+1]*iz;
      }
      const u=m.uniforms,co=u?.pigment.value||{x:.63,y:.86,z:1};
      const metal=u?.finish.value||0,grain=u?.grain.value||0,glass=u?.glass.value||0;
      const alpha=u?.opacity.value??1;
      const ix=geo.index?.array,count=ix?.length||len;
      for(let k=0;k<count;k+=3){
        const a=(ix?ix[k]:k)*8,b=(ix?ix[k+1]:k+1)*8,c=(ix?ix[k+2]:k+2)*8;
        const x=v[a],y=v[a+1],bx=v[b]-x,by=v[b+1]-y,cx=v[c]-x,cy=v[c+1]-y;
        const area=bx*cy-cx*by;
        if(area>=-.005)continue;
        const x0=Math.max(0,Math.ceil(Math.min(x,v[b],v[c]))),x1=Math.min(w-1,Math.floor(Math.max(x,v[b],v[c])));
        const y0=Math.max(0,Math.ceil(Math.min(y,v[b+1],v[c+1]))),y1=Math.min(h-1,Math.floor(Math.max(y,v[b+1],v[c+1])));
        const db=cy/area,dc=-by/area;
        for(let j=y0;j<=y1;j++){
          let B=((x0-x)*cy-(j-y)*cx)/area,C=((j-y)*bx-(x0-x)*by)/area;
          for(let i=x0;i<=x1;i++,B+=db,C+=dc){
            const A=1-B-C;
            if(A<-.00001||B<-.00001||C<-.00001)continue;
            const idx=j*w+i,Z=A*v[a+2]+B*v[b+2]+C*v[c+2];
            if(Z<depth[idx])continue;
            depth[idx]=Z;
            const o=idx*4;
            if(texture){
              const col=Math.min(767,Math.max(0,(A*v[a+6]+B*v[b+6]+C*v[c+6])*768/Z|0));
              const row=Math.min(419,Math.max(0,(1-(A*v[a+7]+B*v[b+7]+C*v[c+7])/Z)*420|0));
              const z=(row*768+col)*4;
              data[o]=texture[z];data[o+1]=texture[z+1];data[o+2]=texture[z+2];data[o+3]=255;continue;
            }
            const nx=Math.min(255,Math.max(0,A*v[a+3]+B*v[b+3]+C*v[c+3]|0));
            const ny=Math.min(255,Math.max(0,A*v[a+4]+B*v[b+4]+C*v[c+4]|0));
            const q=(ny*256+nx)*8;
            const striation=grain?Math.sin(212*(A*v[a+5]+B*v[b+5]+C*v[c+5])/Z)*grain*5.4:0;
            const L=table[q],r=table[q+1]+table[q+2]*metal,hi=table[q+3]*(.065+.72*metal);
            const s=table[q+4]*metal,off=table[q+5]*metal,g=table[q+7]*glass,sky=table[q+6];
            const R=co.x*L+.34*r+.87*hi+.74*s+.38*off+.46*sky+.1*g+striation;
            const G=co.y*L+.66*r+.94*hi+.85*s+.73*off+.64*sky+.35*g+striation;
            const D=co.z*L+r+hi+s+off+.96*sky+.62*g+striation;
            const opacity=transparent?Math.min(1,alpha+g*.002+hi*.003):1;
            data[o]=R*opacity+data[o]*(1-opacity);
            data[o+1]=G*opacity+data[o+1]*(1-opacity);
            data[o+2]=D*opacity+data[o+2]*(1-opacity);
            data[o+3]=255;
          }
        }
      }
    }
    ctx.putImageData(image,0,0);
  }
  return {render,setPixelRatio(v){scale=v},setSize(width,height){
    w=canvas.width=Math.round(width*scale);h=canvas.height=Math.round(height*scale);
    image=ctx.createImageData(w,h);depth=new Float32Array(w*h);
  },setClearColor(){}};
}
