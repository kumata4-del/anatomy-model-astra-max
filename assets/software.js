'use strict';
// Small orthographic CPU renderer for PCs on which WebGL is unavailable.
// Uses the same camera, coordinates, visibility, depth and baked occlusion data.
class CanvasRenderer {
  constructor(canvas){
    this.el=canvas;
    this.ctx=canvas.getContext('2d');
    this.coords=new Float32Array(0);
    canvas.dataset.engine='Canvas2D';
  }
  setPixelRatio(r){this.dpr=Math.min(1.25,r)}
  setSize(w,h){
    this.w=this.el.width=Math.round(w*this.dpr);
    this.h=this.el.height=Math.round(h*this.dpr);
    this.frame=this.ctx.createImageData(this.w,this.h);
    this.depth=new Float32Array(this.w*this.h);
    this.alphaDepth=new Float32Array(this.depth.length);
  }
  render(scene,camera){
    this.frame.data.fill(0);
    this.depth.fill(-1e8);
    this.alphaDepth.fill(-1e8);
    const items=scene.children.filter(o=>o.visible).sort((a,b)=>a.renderOrder-b.renderOrder);
    let prev=0;
    const scale=this.h/(camera.top-camera.bottom);
    for(const obj of items){
      if(obj.renderOrder!==prev){this.alphaDepth.fill(-1e8);prev=obj.renderOrder}
      this.draw(obj,camera.matrixWorldInverse.elements,scale);
    }
    this.ctx.putImageData(this.frame,0,0);
  }
  draw(obj,m,s){
    const g=obj.geometry, u=obj.material.uniforms;
    const verts=g.attributes.position.array, normals=g.attributes.normal.array, shade=g.attributes.ao.array;
    const len=verts.length,indices=g.index.array;
    const mode=u.materialMode.value, amount=u.amount.value, cut=u.veinCut.value;
    const {r,g:green,b}=u.tint.value;
    const active=u.selected.value, single=u.single.value,offset=u.extrude.value;
    const w=this.w,h=this.h,depth=this.depth,overlay=this.alphaDepth,pixels=this.frame.data;
    if(this.coords.length<len*2)this.coords=new Float32Array(len*2);
    const V=this.coords;
    const back=mode===1;
    for(let k=0,i=0;k<len;k+=3,i+=6){
      const nx=normals[k],ny=normals[k+1],nz=normals[k+2];
      const x=verts[k]+nx*offset,y=verts[k+1]+ny*offset,z=verts[k+2]+nz*offset;
      if((single&&x>0)||(cut&&(y<1249||y>1423||(cut>1.5&&y>1402)||Math.abs(x-5)>40))){
        V[i]=NaN;continue;
      }
      V[i]=w*.5+s*(m[0]*x+m[4]*y+m[8]*z+m[12]);
      V[i+1]=h*.5-s*(m[1]*x+m[5]*y+m[9]*z+m[13]);
      V[i+2]=m[2]*x+m[6]*y+m[10]*z;
      const a=m[0]*nx+m[4]*ny+m[8]*nz,c=m[1]*nx+m[5]*ny+m[9]*nz,d=m[2]*nx+m[6]*ny+m[10]*nz;
      const f=Math.max(0,.41+.59*(-.45*a+.67*c+.59*d));
      const l=Math.max(0,1-Math.abs(d)),rim=l*l*l;
      if(mode){
        const t=mode===1?.38+.4*f-l*.26:mode===2?f-.28*rim:f-shade[k/3]*.26;
        V[i+3]=mode===1?198+55*t:94+145*t;
        V[i+4]=mode===1?216+38*t:131+117*t;
        V[i+5]=mode===1?233+22*t:165+90*t;
      }else{
        const occlusion=1-shade[k/3]*(u.mini.value?.26:.55);
        const spec=(rim*42+28*f**8)*occlusion;
        V[i+3]=r*(125+f*155)*occlusion+spec+active*20;
        V[i+4]=green*(99+f*181)*occlusion+spec;
        V[i+5]=b*(105+f*177)*occlusion+spec;
      }
    }
    const alpha=mode===2?.13:mode===3?amount*.68:amount;
    const opa=alpha===1;
    for(let t=0;t<indices.length;t+=3){
      const i=indices[t]*6,j=indices[t+1]*6,k=indices[t+2]*6;
      const ax=V[i],ay=V[i+1],bx=V[j],by=V[j+1],cx=V[k],cy=V[k+1];
      const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay;
      const det=dx*ey-dy*ex;
      if(!(back?det>0:det<0))continue;
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)));
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)));
      if(x0>x1||y0>y1)continue;
      const d1=ey/det,d2=-dy/det;
      for(let y=y0;y<=y1;y++){
        let a=(x0-ax)*d1-(y-ay)*ex/det,b=(y-ay)*dx/det+(x0-ax)*d2;
        let p=y*w+x0;
        for(let x=x0;x<=x1;x++,p++,a+=d1,b+=d2){
          if(a<0||b<0||a+b>1)continue;
          const c=1-a-b,z=c*V[i+2]+a*V[j+2]+b*V[k+2];
          if(z<=depth[p]||(!opa&&z<=overlay[p]))continue;
          if(opa)depth[p]=z;else overlay[p]=z;
          const pos=p*4;
          for(let n=0;n<3;n++){
            const color=c*V[i+n+3]+a*V[j+n+3]+b*V[k+n+3];
            pixels[pos+n]=opa?color:pixels[pos+n]*(1-alpha)+alpha*color;
          }
          pixels[pos+3]=255;
        }
      }
    }
  }
}
