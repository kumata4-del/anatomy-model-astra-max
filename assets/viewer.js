'use strict';
// File URLs cannot reliably fetch GLBs. Decode the local mesh bundle directly.
const Atlas3D = (() => {
  const T = THREE;
  const decoded = new Map();
  const vec = (x,y,z) => new T.Vector3(x,y,z);
  const clamp = T.MathUtils.clamp;
  const pieces = {
    heart:'heart coronary cardiacVein arch vena pulmA pulmV neckA neckV aorta',
    coronary:'coronary', cardiacVein:'cardiacVein', aorta:'arch aorta',
    vena:'vena', carotid:'neckA', jugular:'neckV', renal:'renalA renalV',
    eye:'eye iris', ribs:'ribs cartilage'
  };
  const partOf = { arch:'aorta',neckA:'carotid',neckV:'jugular',renalV:'renal',renalA:'renal',iris:'eye',cartilage:'ribs' };
  const paired=new Set('armA armV legA legV eye masseter temporalis deltoid cuff biceps brachialis triceps flexor extensor quad sartorius ham tibAnterior fibular calf achilles scapula humerus radius ulna hand femur patella tibia fibula foot'.split(' '));
  const hidden = new Set(['thymus','diaphragm','eye','iris','optic']);
  const grouped = key=> (pieces[key]||key).split(' ');
  const toBytes = b64 => {
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    return bytes;
  };
  async function init(){
    await MeshoptDecoder.ready;
    for (const [id,layer,color,n,indexCount,vb,ib] of anatomyModel) {
      const raw=new Int16Array(4*n), index=new Uint32Array(indexCount);
      MeshoptDecoder.decodeVertexBuffer(new Uint8Array(raw.buffer),n,8,toBytes(vb));
      MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer),indexCount,4,toBytes(ib));
      const ao=new Float32Array(n),position=new Float32Array(n*3);
      for(let i=0;i<n;i++){
        position[3*i]=raw[4*i]/32;
        position[3*i+1]=raw[4*i+1]/32+860;
        position[3*i+2]=raw[4*i+2]/32;
        ao[i]=raw[4*i+3]/255;
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.BufferAttribute(position,3));
      geo.setAttribute('ao',new T.BufferAttribute(ao,1));
      geo.setIndex(new T.BufferAttribute(index,1));
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      const center=geo.boundingBox.getCenter(vec());
      const right=new T.Box3(), point=vec();
      if(paired.has(partOf[id]||id)) for(let i=0;i<position.length;i+=3){
        if(position[i]<0)right.expandByPoint(point.fromArray(position,i));
      }
      decoded.set(id,{id,layer,geo,color,center,right,part:partOf[id]||id});
    }
    anatomyModel.length=0;
  }
  const vertexShader=`
    attribute float ao;
    uniform float extrude;
    varying vec3 vNormal;
    varying vec3 vCoord;
    varying float vAO;
    void main(){
      vNormal=normalMatrix*normal;
      vAO=ao;
      vCoord=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normal*extrude,1.);
    }`;
  const fragmentShader=`
    varying vec3 vNormal;
    varying vec3 vCoord;
    varying float vAO;
    uniform vec3 tint;
    uniform float materialMode, amount, selected, muscle, mini, veinCut, shine, single;
    float hash(vec2 p) {
      vec3 q=fract(p.xyx*.1031);
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    void main(){
      if(single>0. && vCoord.x>0.) discard;
      if(veinCut>0. && (vCoord.y<1249. || vCoord.y>1423. || (veinCut>1.5 && vCoord.y>1402.) || abs(vCoord.x-5.)>40.)) discard;
      vec3 n=normalize(vNormal);
      float edge=1.-abs(n.z);
      float diff=dot(n,vec3(-.45,.65,.61));
      float rim=pow(edge,3.);
      float light=clamp(.42+diff*.58,0.,1.);
      if(materialMode==1.) {
        vec3 tone=mix(vec3(.78,.855,.916),vec3(.96,.99,1.),light);
        tone=mix(tone,vec3(.46,.596,.725),edge*.40+rim*.18);
        gl_FragColor=vec4(tone,amount);
        return;
      }
      if(materialMode==2.) {
        vec3 tone=mix(vec3(.37,.53,.68),vec3(.94,.975,1.),light);
        tone+=.21*pow(max(0.,dot(n,vec3(-.52,.38,.77))),7.);
        tone=mix(tone,vec3(.385,.545,.68),rim*.8);
        float alpha=.015+edge*.30+rim*.44+.13*max(0.,-diff)+.31*smoothstep(1440.,1510.,vCoord.y);
        gl_FragColor=vec4(tone,alpha*amount);
        return;
      }
      if(materialMode==3.) {
        vec3 tone=mix(vec3(.38,.485,.59),vec3(.95,.98,1.),light);
        tone-=.14*vAO;
        gl_FragColor=vec4(tone,amount*(.68+.32*edge));
        return;
      }
      float hl=pow(max(0.,dot(n,normalize(vec3(-.34,.46,.85)))),23.);
      float hl2=pow(max(0.,dot(n,normalize(vec3(.8,.18,.52)))),9.);
      vec3 base=tint;
      float cavity=clamp(vAO*mix(1.,.5,mini),0.,1.);
      float fibers=sin(vCoord.x*3.5+.065*vCoord.y+vCoord.z*1.91)*.022;
      base+=muscle*fibers;
      vec3 col=base*(vec3(.48,.37,.38)+light*vec3(.62,.72,.72)+n.y*.055);
      col+=vec3(.10,.053,.043)*pow(1.-light,2.);
      col=mix(col,base*vec3(.41,.27,.31),cavity*.93);
      col+=vec3(.96,.85,.8)*((hl*.155+hl2*.097)*shine+.07*pow(max(0.,diff),3.))*(1.-cavity);
      col+=vec3(.98,.89,.86)*(.20*rim+.08*max(0.,n.x))*(1.-cavity*.75);
      if(selected>0.){
        if(shine<.5)col=col*vec3(.34,.66,1.11)+vec3(.015,.07,.19);
        else if(muscle>0.)col=col*vec3(1.3,.69,.66)+vec3(.14,.02,.01);
        else col+=vec3(.10,.008,.00)+rim*vec3(.16,.22,.26);
      }
      col+=(hash(gl_FragCoord.xy)-.5)*.016;
      gl_FragColor=vec4(col,amount);
    }`;
  function makeMesh(entry) {
    const color=new T.Color('#'+entry.color).convertLinearToSRGB();
    const uniforms={};
    for(const [k,value] of Object.entries({tint:color,single:0,extrude:["coronary","cardiacVein"].includes(entry.id)?.56:0,materialMode:0,amount:1,selected:0,muscle:+(entry.layer===1),mini:0,veinCut:0,shine:entry.layer===2?.35:1})) uniforms[k]={value};
    const material = new T.ShaderMaterial({vertexShader,fragmentShader,uniforms});
    const mesh=new T.Mesh(entry.geo,material);
    mesh.name=entry.id;
    return mesh;
  }
  function orient(camera,view,aspect){
    const half=view.span/2;
    camera.left=-half*aspect;
    camera.right=half*aspect;
    camera.top=half;
    camera.bottom=-half;
    camera.position.set(Math.sin(view.yaw)*Math.cos(view.pitch),Math.sin(view.pitch),Math.cos(view.yaw)*Math.cos(view.pitch));
    camera.position.multiplyScalar(3000).add(view.center);
    camera.lookAt(view.center);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  class Viewer {
    constructor(canvas,mini=false){
      this.canvas=canvas;
      this.mini=mini;
      const config={alpha:true,antialias:true,powerPreference:'low-power'};
      const context=canvas.getContext('webgl2',config)||canvas.getContext('webgl',config);
      this.renderer=context?new T.WebGLRenderer({canvas,context,...config}):new CanvasRenderer(canvas);
      this.scene=new T.Scene();
      this.camera=new T.OrthographicCamera(-1,1,1,-1,1,6000);
      this.items={};
      this.pick=[];
      this.layer=0;
      this.id='heart';
      this.region='upper';
      this.view={yaw:0,pitch:0,span:1040,center:vec(0,1293,0)};
      for (const entry of decoded.values()){
        const obj=makeMesh(entry);
        this.items[entry.id]=obj;
        this.scene.add(obj);
      }
      this.shell=makeMesh(decoded.get('skin'));
      this.scene.add(this.shell);
      this.ray=new T.Raycaster();
      this.pointer();
      this.resize();
      new ResizeObserver(()=>this.resize()).observe(canvas);
    }
    resize(){
      const {clientWidth:w,clientHeight:h}=this.canvas;
      if(!w||!h)return;
      this.w=w;this.h=h;
      this.renderer.setPixelRatio(Math.min(this.mini?2.5:2,Math.max(devicePixelRatio,1.5)));
      this.renderer.setSize(w,h,false);
      if(this.mini)this.fitMini();
      else this.resetRegion(false);
      this.request();
    }
    resetRegion(resetAngle=true){
      const v=this.view;
      const upper=this.region==='upper', lower=this.region==='lower';
      const top=this.h>740?84:70;
      const bottom=this.w<520?80:this.h>740?111:95;
      const body=upper?876:lower?1010:1720;
      const scale=this.h/Math.max(this.h*.54,this.h-top-(upper?70:bottom));
      v.span=Math.max(body*scale,(upper?530:lower?535:750)*this.h/this.w);
      const y=upper?1720-v.span*(.5-top/this.h):v.span*(.5-bottom/this.h);
      v.center.set(0,y,0);
      if(resetAngle)v.yaw=v.pitch=0;
      this.request();
    }
    focusPart(anchor){
      const selected=decoded.get(grouped(this.id)[0]);
      const box=selected.right.isEmpty()?selected.geo.boundingBox:selected.right;
      const size=box.getSize(vec());
      this.view.center=box.getCenter(vec());
      if(anchor[0]>0&&!selected.right.isEmpty())this.view.center.x*=-1;
      this.view.span=Math.max(185,Math.max(size.y,size.x*this.h/this.w,size.z)*1.7);
      this.request();
    }
    fitMini(){
      const bbox=new T.Box3();
      const group=this.id==='heart'?['heart','arch','pulmA','coronary','cardiacVein']:grouped(this.id);
      if(!this.w||!this.h)return;
      for(const k of group){
        const d=decoded.get(k);
        bbox.union(this.single?d.right:d.geo.boundingBox);
      }
      const size=bbox.getSize(vec());
      this.view.center=bbox.getCenter(vec());
      this.view.span=Math.max(size.y,size.x*this.h/this.w,size.z*.86)*1.17;
      if(this.id==='heart'){
        this.view.center.y+=7;
        this.view.span*=1.2;
      }
      this.request();
    }
    display(id,layer=decoded.get(grouped(id)[0]).layer,single=paired.has(id)){
      this.single=this.mini&&single;
      this.id=id;this.layer=layer;
      this.pick=[];
      const mini=this.mini;
      const focusBehind=['bronchus','esophagus','spleen','gall','kidney','adrenal','duodenum','pancreas','rectum','pituitary','cerebellum','brainstem','portal','ureter','renal','pulmV','thymus','diaphragm','optic','vena','aorta','erector','cuff','pecMinor','iliopsoas','glutMed','brachialis','disc','scapula','thoracic','cervical','lumbar','cardiacVein'].includes(id);
      for(const [key,obj] of Object.entries({...this.items,shell:this.shell})){
        const data=decoded.get(obj.name),sameLayer=data.layer===layer;
        const selected=data.part===id;
        const mat=obj.material,u=mat.uniforms;
        let mode=0, amount=1, order=0;
        mat.side=T.FrontSide;
        let show=false;
        if(mini){
          show=grouped(id).includes(key);
          u.single.value=+this.single;
          u.veinCut.value=id==='heart'&&['aorta','neckA','neckV','vena'].includes(key)?(key==='neckV'?2:1):0;
        }else if(key==='skin'||key==='shell'){
          const front=key==='skin';
          mat.side=front?T.FrontSide:T.BackSide;
          mode=front?2:1;
          order=front?4:0;
          amount=front?(layer===0?.91:.46):1;
          show=true;
        }else if(sameLayer&&(!hidden.has(key)||selected||id==='optic'&&key==='eye'||id==='eye'&&key==='iris')){
          show=true;
          if(focusBehind&&!selected){
            amount=.29;order=2;
          }
          if(id==='heart'&&(key==='lungR'||key==='lungL')){
            amount=.73;order=2;
          }
          this.pick.push(obj);
        }else if(data.layer===2 && layer!==2){
          show=true;
          mode=3;
          amount=layer===0?(['ribs','cartilage','sternum','skull'].includes(key)?.065:.29):.41;
          order=1;
        }
        obj.visible=show;
        obj.renderOrder=order;
        mat.transparent=amount<1;
        mat.depthWrite=amount===1;
        u.materialMode.value=mode;
        u.amount.value=amount;
        u.mini.value=+mini;
        u.selected.value=+(!mini&&selected);
      }
      if(mini){
        this.view.yaw=id==='heart'?.31:['aorta','brainstem','foot','lumbar','thoracic','cervical','skull','ribs','lungL','lungR','pelvis','kidney','tibia','fibula','patella','hand','stomach','liver','trachea'].includes(id)?.44:0;
        if(['gluteus','ham','calf','trap','lat','erector','scapula','achilles','cerebellum'].includes(id))this.view.yaw=Math.PI;
        this.view.pitch=id==='foot'?.55:.10;
        this.fitMini();
      }
      this.request();
    }
    request(){
      if(!this.frame)this.frame=requestAnimationFrame(()=>{
        this.frame=0;
        if(!this.h)return;
        orient(this.camera,this.view,this.w/this.h);
        this.renderer.render(this.scene,this.camera);
        this.onRender?.();
      });
    }
    point(point){
      const v=vec(...point).project(this.camera);
      return [(v.x+1)*this.w/2,(1-v.y)*this.h/2];
    }
    pickPart(e){
      const b=this.canvas.getBoundingClientRect();
      this.ray.setFromCamera({x:(e.clientX-b.x)*2/b.width-1,y:1-(e.clientY-b.y)*2/b.height},this.camera);
      const obj=this.ray.intersectObjects(this.pick,false)[0]?.object;
      return obj&&decoded.get(obj.name).part;
    }
    zoom(factor,px=0,py=0){
      const v=this.view,span=clamp(v.span*factor,this.mini?5:105,Math.max(3200,v.span));
      this.pan((span-v.span)*px/v.span,(span-v.span)*py/v.span);
      v.span=span;
      this.request();
    }
    pan(dx,dy){
      const v=this.view;
      v.center.add(vec(-dx,dy,0).applyQuaternion(this.camera.quaternion).multiplyScalar(v.span/this.h));
      this.request();
    }
    pointer(){
      const el=this.canvas, active=new Map();
      let moved=false,start,oldDist;
      el.oncontextmenu=e=>e.preventDefault();
      const dist=()=>{const [a,b]=active.values();return Math.hypot(a.x-b.x,a.y-b.y)};
      el.onpointerdown=e=>{
        if(e.button!==0&&this.mini)return;
        el.setPointerCapture(e.pointerId);
        active.set(e.pointerId,e);
        if(active.size===1){
          moved=false;start=e;
        }else{moved=true;oldDist=dist()}
        el.classList.add('dragging');
        this.onHover?.();
      };
      el.onpointermove=e=>{
        const prev=active.get(e.pointerId);
        if(!prev){
          if(this.onHover&&e.pointerType==='mouse'){
            cancelAnimationFrame(this.hoverFrame);
            this.hoverFrame=requestAnimationFrame(()=>{if(!active.size)this.onHover(this.pickPart(e),e)});
          }
          return;
        }
        active.set(e.pointerId,e);
        if(active.size===2){
          const d=dist();
          if(d>2&&oldDist>2&&!this.mini)this.zoom(oldDist/d);
          oldDist=d;
          return;
        }
        if(Math.hypot(e.x-start.x,e.y-start.y)>4)moved=true;
        if(!moved)return;
        const dx=e.x-prev.x,dy=e.y-prev.y;
        if(!this.mini&&(e.shiftKey||start.button!==0||this.panning))this.pan(dx,dy);
        else {
          const v=this.view;
          v.yaw-=dx*.009;
          v.pitch=clamp(v.pitch+dy*.007,-1.49,1.49);
          this.request();
        }
      };
      el.onpointerleave=()=>{cancelAnimationFrame(this.hoverFrame);this.onHover?.()};
      el.onpointerup=e=>{
        if(!moved&&e.button===0&&this.onPick){
          const key=this.pickPart(e);
          if(key)this.onPick(key);
        }
        active.delete(e.pointerId);
        if(!active.size)el.classList.remove('dragging');
      };
      el.onpointercancel=()=>{active.clear();el.classList.remove('dragging')};
      if(!this.mini)el.addEventListener('wheel',e=>{
        e.preventDefault();
        this.zoom(Math.exp(clamp(e.deltaY*.0012,-.27,.27)),e.offsetX-this.w/2,e.offsetY-this.h/2);
      },{passive:false});
    }
  }
  return {Viewer,init,decoded,grouped,paired};
})();
