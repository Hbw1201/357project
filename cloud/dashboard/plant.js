"use strict";
// A visual response to sensor readings only. Never infer watering from the relay.
const updatePlant=(()=>{
 const svg=document.querySelector('.plant');
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const clamp=x=>Math.max(0,Math.min(1,x));
 const mix=(a,b,t)=>a+(b-a)*t;
 const point=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
 const quad=(a,b,c,t)=>point(point(a,b,t),point(b,c,t),t);
 const cubic=(a,b,c,d,t)=>point(quad(a,b,c,t),quad(b,c,d,t),t);
 const xy=p=>p.map(x=>x.toFixed(2)).join(',');
 const ease=x=>x*x*(3-2*x);

 function vigor(s){
  // Match the configured start threshold; most of the recovery occurs just above it.
  const span=s.cwet-s.cdry;
  const water=s.soil<s.cdry ? .45*clamp(s.soil/s.cdry) :
   .45+.45*clamp((s.soil-s.cdry)/Math.min(24,span))+.10*clamp((s.soil-s.cdry)/span);
  if(!s.dht||!Number.isFinite(s.temp)||!Number.isFinite(s.hum))return water;
  const heat=clamp((s.temp-22)/18),dryAir=clamp((65-s.hum)/55);
  return water*(1-.40*heat*heat-.15*dryAir);
 }

 // Each leaf has its own attachment, width and curved midrib (base, bend, tip).
 // Interpolate both shapes so veins, blades and petioles move together.
 const leaves=[
  [.87,15,[100,74,79,33,68,72], [106,66,88,41,98,6]],
  [1,21,[110,73,141,29,148,80], [116,67,144,40,165,12]],
  [.68,23,[78,100,40,58,24,128], [83,83,57,54,10,46]],
  [.52,21,[129,112,163,70,185,139], [129,103,157,74,194,73]],
  [.29,17,[76,142,53,120,42,175], [73,138,40,117,6,127]],
  [.22,17,[124,150,144,126,160,177], [120,146,152,126,194,132]],
  [.34,15,[92,129,72,88,65,133], [95,142,77,116,93,89]]
 ].map(([joint,width,dry,green],i)=>{
  const g=document.createElementNS(svg.namespaceURI,'g');
  for(const fill of ['url(#leafLight)','url(#leafShade)','none']){
   const path=document.createElementNS(svg.namespaceURI,'path');
   path.setAttribute('fill',fill);
   g.append(path);
  }
  const [light,shade,veins]=g.children;
  veins.setAttribute('stroke','#fffad3');veins.setAttribute('stroke-opacity','.47');
  veins.setAttribute('stroke-width','.8');veins.setAttribute('stroke-linecap','round');
  if(i===0||i===4)g.setAttribute('opacity','.89');
  svg.querySelector('#canopy').append(g);
  return {joint,width,dry,green,light,shade,veins};
 });
 const colors=[
  [[255,222,115],[220,250,136]],[[225,157,51],[137,207,85]],[[152,80,33],[53,148,76]],
  [[234,169,62],[164,223,87]],[[134,69,31],[37,121,71]],
  [[246,194,89],[211,240,145]],[[170,121,63],[90,158,83]]
 ];
 const stops=svg.querySelectorAll('stop');
 function draw(v){
  svg.dataset.vigor=v.toFixed(4);
  const pigment=ease(clamp((v-.08)/.82));
  colors.forEach(([a,b],i)=>{
   const rgb=a.map((channel,j)=>Math.round(mix(channel,b[j],pigment)));
   stops[i].setAttribute('stop-color','rgb('+rgb.join(',')+')');
  });
  const root=[101,187],bend=point([97,99],[86,125],v),top=point([110,73],[116,67],v);
  svg.querySelector('#stem').setAttribute('d','M'+xy(root)+'Q'+xy(bend)+' '+xy(top));
  let stems='';
  for(const leaf of leaves){
   const {joint,width,dry,green,light,shade,veins}=leaf;
   const lift=ease(clamp(v*1.12-.12*joint));
   const p=dry.map((x,i)=>mix(x,green[i],lift));
   const a=p.slice(0,2),c=p.slice(2,4),b=p.slice(4);
   const node=quad(root,bend,top,joint);
   const petiole=point(node,a,.52);
   petiole[1]-=Math.min(Math.abs(a[0]-node[0])*.46,mix(13,6,lift));
   if(joint<1)stems+='M'+xy(node)+'Q'+xy(petiole)+' '+xy(a);
   let lines='M'+xy(a)+'Q'+xy(c)+' '+xy(b);
   for(const side of [-1,1]){
    // Offset the sides along the normal at each end, narrowing curled leaves.
    const handle=(origin,dir)=>{
     const h=point(origin,c,.68),dx=c[0]-origin[0],dy=c[1]-origin[1];
     const k=side*dir*width*mix(.66,1,lift)/Math.hypot(dx,dy);
     return [h[0]-k*dy,h[1]+k*dx];
    };
    const h1=handle(a,1),h2=handle(b,-1);
    const blade='M'+xy(a)+'C'+xy(h1)+' '+xy(h2)+' '+xy(b)+'Q'+xy(c)+' '+xy(a)+'Z';
    const left=(b[0]-a[0])*side<0;
    (left?light:shade).setAttribute('d',blade);
    for(const t of [.16,.31,.46,.61]){
     const base=quad(a,c,b,t),tip=cubic(a,h1,h2,b,t+.21);
     lines+='M'+xy(base)+'Q'+xy(point(base,quad(a,c,b,t+.14),.8))+' '+xy(point(base,tip,.88));
    }
   }
   veins.setAttribute('d',lines);
  }
  svg.querySelector('#branches').setAttribute('d',stems);
 }

 let current=null,target=null,frame=0;
 function settle(){
  cancelAnimationFrame(frame);
  current=target;
  draw(current??.64);
 }
 motion.addEventListener('change',settle);
 return (s,state)=>{
  svg.dataset.state=state;
  if(state==='unknown'){
   target=null;settle();return;
  }
  const next=vigor(s);
  if(next===target)return;
  target=next;
  if(current===null||motion.matches){settle();return}
  cancelAnimationFrame(frame);
  const from=current,begin=performance.now();
  const duration=target>from?3600:1900;
  function tick(now){
   const t=clamp((now-begin)/duration);
   current=mix(from,target,ease(t));
   draw(current);
   if(t<1)frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
 };
})();
