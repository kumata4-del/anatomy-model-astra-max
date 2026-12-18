'use strict';
const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)];
for(const el of $$('[data-i]'))el.outerHTML=icon(el.dataset.i,+el.dataset.size||20);
const bind=(q,fn)=>$(q).addEventListener('click',fn);
const narrow=()=>matchMedia('(max-width:730px)').matches;
const attr=(el,name,value)=>el.setAttribute('aria-'+name,String(value));
const pad=n=>String(n).padStart(2,'0');
let viewer,preview,current=parts.heart,openGroup=0,tab=0,showLabels=true;
let volatile=false;
function read(key){
  try{return new Set(JSON.parse(localStorage.getItem('anatolab.v1.'+key)||'[]').filter(id=>parts[id]))}
  catch{volatile=true;return new Set()}
}
const saved=read('bookmarks'),learned=read('learned');
function persist(){
  try{
    localStorage.setItem('anatolab.v1.bookmarks',JSON.stringify([...saved]));
    localStorage.setItem('anatolab.v1.learned',JSON.stringify([...learned]));
  }catch{volatile=true;notice('この環境では記録はタブを閉じるまで有効です。')}
}
let hideNotice;
function notice(msg){
  const el=$('#toast');el.textContent=msg;el.hidden=false;
  clearTimeout(hideNotice);hideNotice=setTimeout(()=>el.hidden=true,2500);
}
function toggleIn(set){
  set.has(current.id)?set.delete(current.id):set.add(current.id);
  persist();badges();tree();
}
function badges(){
  const marked=saved.has(current.id),done=learned.has(current.id);
  $('#saved-count').textContent=saved.size;
  $('#saved-count').hidden=!saved.size;
  $('#score').innerHTML='<b>'+learned.size+'</b> / '+allParts.length;
  $('#learned-fill').style.width=100*learned.size/allParts.length+'%';
  $('#mark').title=marked?'ブックマークを解除':'ブックマークに追加';
  attr($('#mark'),'label',$('#mark').title);attr($('#mark'),'pressed',marked);
  $('#learn').innerHTML=icon('circleCheck')+(done?'学習済み':'学習済みにする');
  $('#learn').title=done?'学習済みを取り消す':'この部位を学習済みにする';
  attr($('#learn'),'pressed',done);
}
bind('#learn',()=>toggleIn(learned));bind('#mark',()=>toggleIn(saved));
function normalize(text){
  return text.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/[\s・（）()]/g,'');
}
function tree(reveal=false){
  const root=$('#tree'),search=normalize($('#search').value);
  let count=0;
  root.innerHTML=systems.map((sys,i)=>{
    const group=sys.parts.filter(p=>!search||[p.label,p.en,p.kana,sys.name].some(x=>normalize(x).includes(search)));
    if(!group.length)return '';
    count+=group.length;
    const expanded=!!search||openGroup===i;
    const rows=expanded?'<div class="group-list">'+group.map(p=>{
      const selected=p===current;
      return `<button class="tree-row${selected?' selected':''}" data-id="${p.id}" ${selected?'aria-current="true"':''}><span>${p.short}</span>${saved.has(p.id)?icon('bookmark',13,'kept'):''}${learned.has(p.id)?icon('circleCheck',15,'done'):selected?icon('right',15):''}</button>`;
    }).join('')+'</div>':'';
    return `<button class="group-title" data-group="${i}" aria-expanded="${expanded}"><span style="color:${sys.color};margin:0">${icon(sys.icon,21)}</span>${sys.name}<span>${group.length}</span>${icon(expanded?'up':'down',15,'chevron')}</button>${rows}`;
  }).join('')||'<p class="empty">一致する部位がありません。<br>別の部位名をお試しください。</p>';
  $('#total').textContent=count+' 部位';
  if(reveal){
    const selected=root.querySelector('.selected');
    if(selected)selected.scrollIntoView({block:'nearest'});
  }
}
$('#search').oninput=()=>{tree();$('#tree').scrollTop=0};
function sidebar(visible){
  $('#sidebar').classList.toggle('open',visible);
  $('#scrim').hidden=!visible;
  if(visible){$('#details').classList.remove('open');tree(true)}
}
function info(visible){
  $('#details').classList.toggle('open',visible);
  attr($('#toggle-info'),'expanded',visible);
}
bind('#show-list',()=>sidebar(true));
bind('#hide-list',()=>sidebar(false));bind('#scrim',()=>sidebar(false));
bind('.part-head',e=>{if(narrow()&&!e.target.closest('#mark'))info(!$('#details').classList.contains('open'))});
bind('#tree',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.id){select(b.dataset.id,{details:true});return}
  const i=+b.dataset.group;
  if($('#search').value){$('#search').value='';openGroup=i}
  else openGroup=openGroup===i?-1:i;
  tree();
  const header=$('[data-group="'+i+'"]');
  header.scrollIntoView({block:'nearest'});
  if(openGroup===i&&header.getBoundingClientRect().bottom>$('#tree').getBoundingClientRect().bottom-140)header.scrollIntoView({block:'start'});
});
function setTab(index){
  tab=index;
  for(const b of $$('[data-tab]'))attr(b,'selected',+b.dataset.tab===index);
  const p=current;
  const section=(sym,title,text)=>`<section><h3>${icon(sym,19)}${title}</h3><p>${text}</p></section>`;
  const related=`<section><h3>${icon('link',18)}関連部位</h3><div class="chips">${p.links.map(id=>`<button data-id="${id}">${parts[id].short}${icon('right',12)}</button>`).join('')}</div></section>`;
  const headings=p.index===8&&p.id!=='achilles'?['起始・停止と構成','支配神経と作用']:['構造の特徴','機能のしくみ'];
  $('#content').innerHTML=[
    section('pulse','主な働き',p.role)+section('pin','位置・形態',p.position),
    section('layers',headings[0],p.structure)+section('pulse',headings[1],p.process),
    section('med','臨床とのつながり',p.clinical)
  ][index]+related;
  $('#content').scrollTop=0;
}
bind('.tabs',e=>{const b=e.target.closest('button');if(b)setTab(+b.dataset.tab)});
bind('#content',e=>{const b=e.target.closest('[data-id]');if(b)select(b.dataset.id,{details:true})});
function showPart(){
  const s=systems[current.index];
  $('#category').textContent=s.name;
  $('#category').style.cssText='color:'+s.color+';background:'+s.color+'16';
  const title=$('#part-name');title.textContent=current.label;title.classList.toggle('long',current.label.length>7);
  $('#english').textContent=current.en;
  $$('[data-layer]').forEach(b=>{const active=+b.dataset.layer===s.layer;b.classList.toggle('active',active);attr(b,'pressed',active)});
  badges();setTab(0);
}
const backParts=['cerebellum','brainstem','kidney','adrenal','ureter','spleen','rectum','triceps','trap','lat','erector','gluteus','glutMed','ham','calf','achilles','scapula','thoracic','lumbar','cuff'];
function specimenSide(){
  const side=$('#side');
  side.hidden=!Atlas3D.paired.has(current.id);
  side.innerHTML=(preview.single?'右側':'両側')+icon('spin',14);
  side.title=preview.single?'両側を表示':'右側だけを表示';
  attr(side,'label',side.title);
}
bind('#side',()=>{preview.display(current.id,undefined,!preview.single);specimenSide()});
const lowerParts=['tibia','fibula','foot','quad','ham','sartorius','adductors','calf','achilles','tibAnterior','fibular','legA','legV','femur','patella','gluteus','glutMed'];
const defaultParts=['heart','pec','skull'];
const remembered=[...defaultParts];
function select(id,opts={}){
  current=parts[id];if(!current)return;
  const layer=systems[current.index].layer;
  remembered[layer]=id;
  sidebar(false);
  if(narrow()&&opts.details)info(true);
  $('#search').value='';
  openGroup=current.index;
  tree(true);showPart();
  if(!viewer)return;
  $('#tooltip').hidden=true;
  viewer.display(id,layer);
  preview.display(id);specimenSide();
  if(!opts.keep){
    const region=lowerParts.includes(id)?'lower':['hand','flexor','extensor','armA','armV','pelvis','iliopsoas'].includes(id)?'whole':'upper';
    setRegion(region);
    if(backParts.includes(id))viewer.view.yaw=Math.PI;
  }
  viewer.request();
}
function setRegion(region){
  if(!viewer)return;
  viewer.region=region;
  $('#region span').textContent=$('[data-region="'+region+'"]').textContent;
  for(const b of $$('[data-region]'))attr(b,'pressed',b.dataset.region===region);
  viewer.resetRegion();
}
bind('#layers',e=>{
  const button=e.target.closest('button');if(!button)return;
  const layer=+button.dataset.layer;
  if(viewer?.layer===layer)return;
  info(false);
  let id=remembered[layer];
  const region=viewer?.region;
  if(region==='lower'&&!lowerParts.includes(id))id=['legA','quad','femur'][layer];
  if(region==='upper'&&lowerParts.includes(id))id=defaultParts[layer];
  select(id,{keep:true});
  if(viewer){viewer.resetRegion(false);viewer.request()}
});
bind('#atlas',()=>{sidebar(false);info(false);select('heart')});
function menu(open){
  $('#regions').hidden=!open;attr($('#region'),'expanded',open);
}
bind('#region',()=>menu($('#regions').hidden));
bind('#regions',e=>{const b=e.target.closest('button');if(b){setRegion(b.dataset.region);menu(false)}});
document.addEventListener('click',e=>{
  if(!e.target.closest('.menu-wrap'))menu(false);
  if(narrow()&&e.target.closest('#stage'))info(false);
});
function panMode(on){
  if(viewer)viewer.panning=on;
  $('#model').classList.toggle('moving',on);
  attr($('#pan'),'pressed',on);attr($('#rotate'),'pressed',!on);
}
bind('#pan',()=>panMode(true));bind('#rotate',()=>panMode(false));
bind('#zoomin',()=>viewer?.zoom(.8));bind('#zoomout',()=>viewer?.zoom(1.25));
bind('#focus-part',()=>viewer?.focusPart(anchor(current.id)));
bind('#reset',()=>{viewer?.resetRegion();panMode(false)});
function flip(){
  if(!viewer)return;
  viewer.view.yaw=Math.cos(viewer.view.yaw)<0?0:Math.PI;
  viewer.view.pitch=0;
  viewer.request();
}
bind('#turn',flip);
bind('#labels',()=>{
  showLabels=!showLabels;
  attr($('#labels'),'pressed',showLabels);drawLabels();
});
$('#model').onkeydown=e=>{
  if(!viewer)return;
  const v=viewer.view;
  if(e.key==='ArrowLeft')v.yaw+=.2;
  else if(e.key==='ArrowRight')v.yaw-=.2;
  else if(e.key==='ArrowUp')v.pitch=Math.min(1.45,v.pitch+.15);
  else if(e.key==='ArrowDown')v.pitch=Math.max(-1.45,v.pitch-.15);
  else if(e.key==='+'||e.key==='=')viewer.zoom(.8);
  else if(e.key==='-')viewer.zoom(1.25);
  else if(e.key==='Home')viewer.resetRegion();
  else return;
  e.preventDefault();viewer.request();
};
document.addEventListener('keydown',e=>{
  if($('#modal').open)return;
  if(e.key==='Escape'){
    if($('#search').value){$('#search').value='';tree(true)}
    else{sidebar(false);info(false);menu(false);$('#search').blur()}
  }
  if(e.key==='/'&&e.target!==$('#search')&&!e.metaKey&&!e.ctrlKey){
    e.preventDefault();
    if(matchMedia('(max-width:1050px)').matches)sidebar(true);
    $('#search').focus();
  }
});
window.addEventListener('resize',()=>{
  if(innerWidth>1050)sidebar(false);
  if(!narrow())info(false);
});
bind('#fullscreen',async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{notice('ブラウザーの全画面表示には F11 キーをお使いください。')}
});
document.addEventListener('fullscreenchange',()=>{
  const b=$('#fullscreen'),full=!!document.fullscreenElement;
  b.innerHTML=icon(full?'shrink':'full');b.title=full?'全画面を終了':'全画面表示';attr(b,'label',b.title);
});

// X is the subject's left. Coordinates use the same millimetres as the meshes.
const anchors={
  brain:[-28,1656,45],trachea:[0,1440,4],larynx:[0,1491,19],aorta:[21,1381,25],
  lungR:[-79,1344,68],lungL:[82,1350,65],heart:[32,1293,68],liver:[-65,1191,82],
  stomach:[74,1140,68],intestine:[26,1016,63],colon:[-98,1032,33],bladder:[0,888,25],
  kidney:[-68,1129,-40],adrenal:[50,1172,-27],ureter:[51,1014,-17],spleen:[93,1165,-22],
  cerebellum:[-21,1589,-72],esophagus:[5,1300,-30],legA:[59,690,21],legV:[-58,563,20],
  armA:[210,1105,-2],armV:[-247,1000,19],vena:[-15,1224,14],
  temporalis:[-58,1612,13],masseter:[47,1550,41],scm:[-29,1452,8],trap:[-78,1394,-57],
  deltoid:[167,1345,-12],pec:[-80,1300,102],biceps:[195,1214,-19],triceps:[-210,1204,-58],
  abs:[-30,1113,104],oblique:[95,1053,59],flexor:[235,1035,16],extensor:[-252,1048,-3],
  lat:[-88,1174,-55],gluteus:[-74,834,-97],quad:[-93,675,57],sartorius:[82,715,52],
  adductors:[33,708,17],ham:[-88,615,-53],calf:[108,339,-64],tibAnterior:[-105,277,42],achilles:[-93,126,-65],
  skull:[-40,1634,55],mandible:[21,1518,61],clavicle:[-78,1416,14],scapula:[109,1358,-88],
  sternum:[0,1328,101],ribs:[-106,1260,28],humerus:[196,1252,-36],radius:[-258,990,15],
  ulna:[222,1032,-13],hand:[273,814,52],pelvis:[-98,982,-73],lumbar:[3,1070,-34],
  femur:[-87,662,-20],patella:[83,456,23],tibia:[-82,264,14],fibula:[110,257,-15],foot:[-102,64,34],
  thoracic:[0,1262,-75],cervical:[0,1496,-57]
};
const front=[
 [['brain',-1,-14],['larynx',1,-36],['trachea',-1,-35],['aorta',1,-20],['lungR',-1,-4],['heart',1,7],['liver',-1,-7],['stomach',1,-4],['colon',-1,13],['intestine',1,15],['bladder',-1,-1]],
 [['temporalis',-1,-14],['masseter',1,-25],['scm',-1,-32],['deltoid',1,-38],['pec',-1,-18],['biceps',1,-8],['abs',-1,-19],['oblique',1,-20],['extensor',-1,40],['flexor',1,46]],
 [['skull',-1,0],['mandible',1,-26],['clavicle',-1,-32],['sternum',1,-37],['ribs',-1,-6],['humerus',1,5],['lumbar',-1,-20],['ulna',1,-10],['radius',-1,27],['pelvis',1,35]]
];
const back=[
 [['brain',-1,-20],['cerebellum',1,8],['trachea',-1,-42],['lungL',1,-40],['lungR',-1,-18],['spleen',1,-40],['kidney',-1,-30],['ureter',1,6],['colon',-1,18]],
 [['temporalis',-1,-16],['trap',-1,-40],['deltoid',1,-40],['lat',-1,-28],['triceps',1,-7],['extensor',-1,10],['gluteus',1,-25]],
 [['skull',-1,-20],['cervical',1,-17],['scapula',1,-20],['thoracic',-1,-41],['humerus',1,8],['lumbar',-1,-6],['pelvis',1,13]]
];
const lower=[
 [['bladder',-1,-15],['legA',1,-32],['legV',-1,15]],
 [['gluteus',-1,-28],['quad',-1,0],['sartorius',1,-32],['adductors',1,45],['ham',-1,12],['calf',1,8],['tibAnterior',-1,-20],['achilles',-1,9]],
 [['pelvis',-1,-24],['hand',1,-13],['femur',-1,0],['patella',1,-18],['tibia',-1,-23],['fibula',1,18],['foot',-1,0]]
];
const anchorCache=new Map();
function anchor(id){
  if(anchorCache.has(id))return anchorCache.get(id);
  // Snap a landmark to the surface to keep leader lines attached during rotation.
  let best=Infinity,res;
  for(const k of id==='heart'?['heart']:Atlas3D.grouped(id)){
    const d=Atlas3D.decoded.get(k);
    const [tx,ty,tz]=anchors[id]||d.center.toArray();
    const pos=d.geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const score=(x-tx)**2+(y-ty)**2+.3*(z-tz)**2;
      if(score<best){best=score;res=[x,y,z]}
    }
  }
  anchorCache.set(id,res);return res;
}
function drawLabels(){
  const root=$('#markers');
  if(!viewer)return;
  const nextAngle=Math.cos(viewer.view.yaw)<0?'正面へ':'背面へ';
  if($('#turn span').textContent!==nextAngle){$('#turn span').textContent=nextAngle;attr($('#turn'),'label',nextAngle)}
  if(!showLabels){root.replaceChildren();return}
  const {layer,view,w,h}=viewer,reverse=Math.cos(view.yaw)<0;
  const small=w<520,short=h<600;
  const top=short?65:86,bottom=h-(narrow()?74:94);
  const margin=Math.min(w*.17,Math.max(small?48:67,(w-h*.48)*.29));
  let items=[...(reverse?back:front)[layer],...lower[layer]];
  if(layer===1){
    const skip=reverse?['quad','sartorius','tibAnterior','adductors']:['gluteus','achilles','ham','calf'];
    items=items.filter(([id])=>!skip.includes(id));
  }
  if(viewer.region==='whole'){
    const eachSide=[0,0];
    items=items.filter(([,side])=>(eachSide[side===1?1:0]++)%2===0);
  }
  if(small||short)items=items.filter(([id])=>!['larynx','extensor','masseter','ulna','bladder','adductors'].includes(id));
  const id=current.id;
  if(!items.some(([k])=>k===id))items.unshift([id,anchor(id)[0]<0?-1:1,0]);
  const placed=[],dots=[],lines=[],tags=[];
  items.sort(([a],[b])=>+(b===id)-+(a===id));
  for(let [key,side,offset] of items){
    const active=id===key;
    const [x,y]=viewer.point(anchor(key));
    if(!Number.isFinite(x)||y<top-21||y>bottom+18||x<4||x>w-4)continue;
    if(reverse)side*=-1;
    if(x<w*.47)side=-1;if(x>w*.53)side=1;
    const name=parts[key].short;
    const inset=Math.max(margin,(small?6:7)*name.length+21);
    const bx=side<0?inset:w-inset;
    if(Math.abs(bx-x)<30&&!active)continue;
    if(placed.some(p=>p.key===key))continue;
    let by=Math.max(top,Math.min(bottom,y+offset*Math.min(1,h/760)));
    const gap=small||short?36:45;
    const collides=()=>placed.some(t=>t.side===side&&Math.abs(t.y-by)<gap);
    if(collides())by+=gap*.7;
    if(by>bottom||collides()||placed.some(t=>Math.hypot(t.ax-x,t.ay-y)<25))continue;
    placed.push({key,side,y:by,ax:x,ay:y});
    const mid=x+Math.sign(bx-x)*Math.min(Math.abs(bx-x)*.54,Math.abs(y-by)+25);
    const color=active?'#2765ec':'#8296af';
    lines.push(`<path d="M${x} ${y}L${mid} ${by}H${bx}" fill="none" stroke="${color}" stroke-width="${active?1.7:1.15}" opacity="${active?1:.92}"/>`);
    dots.push(`<g transform="translate(${x} ${y})">${active?'<circle r="13" fill="#2765ec" fill-opacity=".24" stroke="#2864e8" stroke-width="1.2"/>':''}<circle r="${active?6.2:4}" fill="${active?color:'#607fa2'}" stroke="white" stroke-width="${active?2.2:1.6}"/></g>`);
    tags.push(`<button class="tag${active?' chosen':''}" data-id="${key}" style="left:${bx}px;top:${by}px">${name}</button>`);
  }
  root.innerHTML=`<svg width="${w}" height="${h}" aria-hidden="true">${lines.join('')}${dots.join('')}</svg>`+tags.join('');
}
bind('#markers',e=>{const el=e.target.closest('[data-id]');if(el)select(el.dataset.id,{keep:true})});

const modal=$('#modal'),dialogBody=$('#dialog-body');
function dialog(title,html){
  $('#modal-title').textContent=title;
  dialogBody.innerHTML=html;
  dialogBody.scrollTop=0;
  modal.setAttribute('aria-labelledby','modal-title');
  if(!modal.open)modal.showModal();
}
bind('#close',()=>modal.close());
modal.addEventListener('click',e=>{
  const b=modal.getBoundingClientRect();
  if(e.target===modal&&(e.x<b.left||e.x>b.right||e.y<b.top||e.y>b.bottom))modal.close();
});
modal.onclose=()=>{
  if(modal.classList.contains('large')){
    modal.classList.remove('large');$('.tabs').before($('#specimen'));
    preview.display(current.id,undefined,preview.single);
  }
};
bind('#expand',()=>{
  if(!preview)return;
  modal.classList.add('large');
  dialog(current.label+'　'+current.en,'<div class="preview-actions float"><button class="iconbtn" id="p-minus" aria-label="縮小">'+icon('minus')+'</button><button class="iconbtn" id="p-plus" aria-label="拡大">'+icon('plus')+'</button><button class="iconbtn" id="p-reset" aria-label="初期表示に戻す">'+icon('reset')+'</button></div>');
  dialogBody.prepend($('#specimen'));
  preview.resize();
  bind('#p-minus',()=>preview.zoom(1.2));bind('#p-plus',()=>preview.zoom(.82));
  bind('#p-reset',()=>preview.display(current.id,undefined,preview.single));
});
function entries(ids){
  return ids.map(id=>{
    const p=parts[id];return `<button data-visit="${id}" class="list-part"><span>${p.label}<small>${p.en}</small></span><b>${systems[p.index].name}</b>${icon('right',15)}</button>`;
  }).join('');
}
bind('#dialog-body',e=>{const b=e.target.closest('[data-visit]');if(!b)return;modal.close();select(b.dataset.visit,{details:true})});
bind('#saved',()=>{
  dialog('ブックマーク',saved.size?entries([...saved].reverse()):'<p>ブックマークはまだありません。解説の右上にあるしおりを押すと、ここから再び開けます。</p>');
});
bind('#review',()=>{
  dialog('学習の進捗',`<h3>${learned.size} / ${allParts.length} 部位を学習済み</h3><div class="meter"><div style="width:${100*learned.size/allParts.length}%"></div></div><p>${volatile?'このタブを閉じるまでの記録です。':'記録はこのブラウザー内に保存されます。'}学習済みの部位を開いてボタンをもう一度押すと、記録を取り消せます。</p>${entries([...learned].reverse())}`);
});
function sources(){
  dialog('出典・クレジット',`
  <h3>3D形状データ</h3>
  <p>BodyParts3D © ライフサイエンス統合データベースセンター licensed under <a href="https://creativecommons.org/licenses/by/4.0/deed.ja" target="_blank" rel="noopener">CC表示 4.0 国際</a>。<a href="https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/README.html" target="_blank" rel="noopener">3.0</a>・<a href="https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README.html" target="_blank" rel="noopener">4.0</a> の形状を抽出、位置調整、統合、平滑化、簡略化、着色し、陰影を付けました。</p>
  <h3>解説の参考資料</h3>
  <p><a href="https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction" target="_blank" rel="noopener">OpenStax, Anatomy and Physiology 2e</a>（第7〜14・17・19〜23・25章）および <a href="https://www.ncbi.nlm.nih.gov/books/NBK430685/" target="_blank" rel="noopener">NCBI Bookshelf, StatPearls</a> の解剖学項目。詳しくは<a href="README.txt" target="_blank">同梱の説明書</a>をご覧ください。</p>
  <h3>表示について</h3>
  <p>成人男性のデータによる学習用の概略模型です。部位をまとめたり、一部の構造や細い枝を省いたりしています。血管の赤と青は主に酸素含量の違いを模式化したもので、実際の色ではありません。個体差や病変を表すものではなく、診断や処置には使用できません。</p>
  <p>描画には <a href="assets/THREE-LICENSE.txt" target="_blank">Three.js</a> と <a href="assets/MESHOPT-LICENSE.txt" target="_blank">meshoptimizer</a> を使用しています。外部資料の閲覧にはインターネット接続が必要です。</p>`);
}
bind('#sources',sources);
bind('#help',()=>{
  dialog('使い方',`<h3>部位を選ぶ</h3>
  <p>一覧の系統名を押すと部位が開きます。「/」キーで検索欄に移動できます。漢字・かな・英語の部位名に対応しています。模型やラベルを直接押しても解説が切り替わります。スマートフォンでは下部の部位名を押して解説を開きます。</p>
  <h3>模型を観察する</h3>
  <p>ドラッグで回転、ホイールまたはピンチで拡大・縮小します。手のアイコンに切り替えるか、右ボタンでドラッグすると移動できます。四隅と丸のボタンで選択部位が中央に拡大されます。「上半身」から全身・下半身も選べます。左右は模型自身の向きが基準です。</p>
  <p>模型にフォーカスを当てると矢印キーで回転、＋と－で拡大・縮小、Homeキーで視点をリセットできます。ラベルの線は奥にある部位にも届きます。</p>
  <h3>解説と復習</h3>
  <p>解説上の個別模型も回転できます。心臓の模型は周囲の大血管の一部を含みます。重なった部位は、一覧から選ぶと手前の組織を透かして観察できます。</p>
  <p>学習済みやブックマークの記録は、使用中のブラウザーのローカル保存領域に残ります。プライベートモードや保存の制限、ファイルの移動で記録が引き継がれないことがあります。</p>
  <button class="outline" id="more-sources">出典・クレジット ${icon('right',16)}</button>`);
  bind('#more-sources',sources);
});
const shuffle=list=>{
  const a=[...list];
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a;
};
function startQuiz(){
  const choices=[['すべての部位',allParts],...['臓器・血管','筋肉・腱','骨格'].map((name,i)=>[name,allParts.filter(p=>systems[p.index].layer===i)]),['ブックマーク',[...saved].map(id=>parts[id])]];
  dialog('確認テスト','<p>主な働きから部位を選ぶ四択問題です。出題範囲を選んでください。各回最大5問です。</p>'+choices.map(([title,items],i)=>`<button class="list-part" data-scope="${i}" ${items.length?'':'disabled'}><span>${title}</span><b>${items.length} 部位</b>${icon('right',16)}</button>`).join(''));
  $$('[data-scope]').forEach(b=>b.onclick=()=>quiz(shuffle(choices[b.dataset.scope][1]).slice(0,5)));
}
bind('#test',startQuiz);
function quiz(tasks){
  let i=0,missed=[];
  function question(){
    const p=tasks[i],s=systems[p.index];
    const pool=shuffle(allParts.filter(q=>systems[q.index].layer===s.layer&&q!==p&&!(p.id.startsWith('lung')&&q.id.startsWith('lung'))));
    const opts=shuffle([p,...pool.slice(0,3)]);
    dialog('確認テスト　'+pad(i+1)+' / '+pad(tasks.length),`
      <div class="meter"><div style="width:${100*(i+1)/tasks.length}%"></div></div>
      <h3>この働きを担う部位はどれですか？</h3><p>${p.role}</p>
      <div class="choices">${opts.map(q=>'<button data-answer="'+q.id+'">'+q.short+'</button>').join('')}</div>
      <div id="feedback" role="status"></div>`);
    $$('[data-answer]').forEach(b=>b.onclick=()=>{
      const correct=b.dataset.answer===p.id;
      if(!correct){missed.push(p.id);b.classList.add('no')}
      $$('[data-answer]').forEach(el=>{el.disabled=true;if(el.dataset.answer===p.id)el.classList.add('yes')});
      $('#feedback').innerHTML=`<h3>${correct?'正解です':'正解は「'+p.short+'」です'}</h3><p>${p.position}</p><button class="primary" id="next">${i+1===tasks.length?'結果を見る':'次の問題'} ${icon('arrow',18)}</button>`;
      $('#next').focus();
      bind('#next',()=>{if(++i<tasks.length)question();else result()});
    });
  }
  function result(){
    dialog('テスト結果',`<h3>${tasks.length}問中 ${tasks.length-missed.length}問正解</h3><p>${missed.length?'間違えた部位を選ぶと、模型と解説を確認できます。':'全問正解です。ほかの部位にも挑戦してみましょう。'}</p>${entries(missed)}<button id="retry" class="outline">別の問題に挑戦</button>`);
    bind('#retry',startQuiz);
  }
  question();
}
async function init(){
  tree();showPart();
  try{
    await Atlas3D.init();
    viewer=new Atlas3D.Viewer($('#model'));
    preview=new Atlas3D.Viewer($('#preview'),true);
    viewer.onRender=drawLabels;
    viewer.onPick=id=>select(id,{keep:true});
    viewer.onHover=(id,e)=>{
      const t=$('#tooltip');
      $('#model').classList.toggle('selectable',!!id&&!viewer.panning);
      t.hidden=!id||viewer.panning;
      if(!t.hidden){
        t.textContent=parts[id].short;
        const r=$('#stage').getBoundingClientRect();
        t.style.left=Math.max(0,Math.min(r.width-t.offsetWidth,e.x-r.x+14))+'px';
        t.style.top=Math.max(0,e.y-r.y-36)+'px';
      }
    };
    select(current.id);
  }catch(err){
    console.error(err);
    viewer=preview=null;
    $('#fallback').hidden=false;
    $('#specimen').hidden=true;
    $('#action-bar').hidden=true;
    $('#labels').hidden=true;$('#turn').hidden=true;
    $('.stage-tip').hidden=true;
  }finally{$('#loading').hidden=true}
}
init();
