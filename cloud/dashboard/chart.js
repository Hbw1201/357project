"use strict";
const $ = id => document.getElementById(id);
// Times on the sensor plots and in exports are Malaysia time (UTC+8).
const sensors=[
 {id:'soil',key:'soil_pct',u:'%',c:'#128157',shade:'#e5f5e9',deep:'#145737'},
 {id:'temp',key:'temperature_c',u:'°C',c:'#df6a32',shade:'#fff0e6',deep:'#9a4018'},
 {id:'rh',key:'humidity_pct',u:'%',c:'#387ccf',shade:'#e8f2fe',deep:'#1f589b'},
 {id:'pump',key:'pump_on',u:'',c:'#187858',shade:'#f1edfc',deep:'#67469d'}
];
const pageSize=12;

let coordinates=[],selected=-1,page=0,metric=0;
function formatTime(stamp,part='clock'){
 const val=new Date(Date.parse(stamp)+8*3600000).toISOString();
 if(part==='day')return val.slice(5,10).replace('-','/');
 if(part==='full')return val.slice(0,10)+' '+val.slice(11,19);
 if(part==='short')return val.slice(11,16);
 return val.slice(11,19);
}
const shown=(x,s)=>x==null?'—':s.id==='temp'?x.toFixed(1):s.id==='pump'?tr(x?'on':'off'):String(x);
const val=(x,s)=>shown(x,s)+(x==null?'':s.u);

function partRows(rows,s,maxParts){
 const groups=[];let group=[];
 const step=Math.max(1,Math.ceil(rows.length/maxParts));
 for(let i=0;i<rows.length;i++){
   const row=rows[i], y=row[s.key];
   if(y===null || (i>0&&row.ms-rows[i-1].ms>90000)){
     if(group.length)groups.push(group);
     group=[];
   }
   if(y!==null && (i===0||i===rows.length-1||i%step===0||!group.length||rows[i+1]?.[s.key]==null||rows[i+1]?.ms-row.ms>90000))group.push(row);
 }
 if(group.length)groups.push(group);
 return groups;
}
function sparkline(rows,s){
 const values=rows.map(r=>Number(r[s.key])).filter((v,i)=>rows[i][s.key]!==null);
 if(!values.length)return '';
 const a=Math.min(...values),b=Math.max(...values);
 const X=r=>2+96*(r.ms-rows[0].ms)/Math.max(1,rows.at(-1).ms-rows[0].ms);
 const Y=r=>b===a?21:31-24*(Number(r[s.key])-a)/(b-a);
 const gid='fade-'+s.id;
 let path='<defs><linearGradient id="'+gid+'" x1="0" y1="0" x2="0" y2="1"><stop stop-color="'+s.c+'" stop-opacity=".21"/><stop offset="1" stop-color="'+s.c+'" stop-opacity="0"/></linearGradient></defs>';
 const groups=partRows(rows,s,35);
 for(const g of groups){
   const d=curve(g.map(r=>({x:X(r),y:Y(r)})),s.id==='pump');
   path+='<path d="'+d+' V38 H'+X(g[0])+'Z" fill="url(#'+gid+')"/><path d="'+d+'" fill="none" stroke="'+s.c+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
 }
 const end=groups.at(-1).at(-1);
 return '<svg class="spark" viewBox="0 0 102 40" aria-hidden="true" preserveAspectRatio="none">'+path+'<circle cx="'+X(end)+'" cy="'+Y(end)+'" r="3" fill="'+s.c+'"/></svg>';
}
function curve(pts,step=false){
 let d='M'+pts[0].x+','+pts[0].y;
 for(let i=1;i<pts.length;i++){
   const {x,y}=pts[i],p=pts[i-1],delta=(x-p.x)*.35;
   d+=step?'H'+x+'V'+y:'C'+(p.x+delta)+','+p.y+' '+(x-delta)+','+y+' '+x+','+y;
 }
 return d;
}

function drawChart(){
 if(viewId!=='overview')return;
 const rows=rowsNow(),s=sensors[metric],key=s.key;
 const usable=rows.filter(r=>r[key]!==null),vs=usable.map(r=>r[key]);
 const min=Math.min(...vs),max=Math.max(...vs),avg=vs.reduce((a,b)=>a+b,0)/vs.length;
 const stats=[['min',val(min,s)],['avg',avg.toFixed(1)+s.u],['max',val(max,s)],['sample',vs.length.toLocaleString('en-US')]];
 $('stats').innerHTML=stats.map(([label,v])=>'<div><span>'+tr(label)+'</span><b>'+(vs.length?v:'—')+'</b></div>').join('');
 const w=$('plot').clientWidth,h=$('plot').clientHeight;
 hideTooltip(); coordinates=[];
 $('empty').hidden=!!vs.length;
 $('empty').textContent=emptyLabel();
 if(!vs.length||!w){$('graph').innerHTML='';return}
 const left=w<460?45:53,right=w-14,top=20,bottom=h-30;
 const span=rows.at(-1).ms-rows[0].ms,from=rows[0].ms-(span?0:60000),to=rows.at(-1).ms+(span?0:60000);
 const unit=metric===1 ? 0.1 : 1;
 let interval=Math.max(unit,Math.ceil((max-min)/(3.4*unit))*unit);
 if(metric===0)interval=25;
 if(metric===2)interval=Math.min(25,interval);
 let low=Math.floor((min+max-4*interval)/2/unit)*unit;
 if(metric!==1)low=Math.max(0,Math.min(100-4*interval,low));
 const high=low+4*interval;
 const X=ms=>left+(ms-from)/(to-from)*(right-left);
 const Y=v=>bottom-(bottom-top)*(v-low)/(high-low);
 const pt=r=>({x:X(r.ms),y:Y(r[key]),v:r[key],ms:r.ms,t:r.timestamp});
 coordinates=usable.map(pt);
 let html='<defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="'+s.c+'" stop-opacity=".22"/><stop offset="1" stop-color="'+s.c+'" stop-opacity=".02"/></linearGradient></defs>';
 for(let n=0;n<=4;n++){
   const v=low+n*interval,y=Y(v);
   html+='<line x1="'+left+'" y1="'+y+'" x2="'+right+'" y2="'+y+'" stroke="#dce6df" stroke-dasharray="4 4"/><text x="'+(left-10)+'" y="'+(y+4)+'" text-anchor="end">'+val(v,s)+'</text>';
 }
 const ticks=span>86400000?Math.max(2,Math.min(6,Math.floor(w/128))):w<370?3:w<570?4:6;
 for(let i=0;i<ticks;i++){
   const ms=from+(to-from)*i/(ticks-1),t=new Date(ms).toISOString();
   const label=span>86400000?formatTime(t,'day')+' '+formatTime(t,'short'):formatTime(t,span<600000?'clock':'short');
   html+='<text x="'+X(ms)+'" y="'+(h-6)+'" text-anchor="'+(i===0?'start':i===ticks-1?'end':'middle')+'">'+label+'</text>';
 }
 const groups=partRows(rows,s,Math.max(200,w*2));
 for(const g of groups){
   const pts=g.map(pt),d=curve(pts);
   html+='<path d="'+d+' V'+bottom+' H'+pts[0].x+' Z" fill="url(#area)"/><path d="'+d+'" fill="none" stroke="'+s.c+'" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round"/>';
   if(pts.length===1||vs.length<24)for(const p of pts)html+='<circle r="3.6" stroke="white" stroke-width="1.4" fill="'+s.c+'" cx="'+p.x+'" cy="'+p.y+'"/>';
 }
 const end=rehearsal?coordinates.find(c=>c.ms===archive[sampleIndex]?.ms)||coordinates.at(-1):coordinates.at(-1);
 if(rehearsal)html+='<line x1="'+end.x+'" x2="'+end.x+'" y1="14" y2="'+bottom+'" stroke="#6d877a" stroke-dasharray="4 4"/>';
 html+='<circle r="8" fill="'+s.c+'" opacity=".16" cx="'+end.x+'" cy="'+end.y+'"/><circle r="4.3" fill="'+s.c+'" stroke="#fff" stroke-width="1.5" cx="'+end.x+'" cy="'+end.y+'"/>';
 $('graph').innerHTML=html;
}
function hideTooltip(){selected=-1;$('cursor').hidden=true;$('tooltip').hidden=true}
function highlight(n){
 if(!coordinates.length)return;
 selected=Math.max(0,Math.min(n,coordinates.length-1));
 const p=coordinates[selected],s=sensors[metric],tip=$('tooltip'),dot=$('cursor');
 dot.hidden=false;dot.style.cssText='left:'+p.x+'px;top:'+p.y+'px;background:'+s.c;
 tip.innerHTML=formatTime(p.t,'day')+' · '+formatTime(p.t)+' MYT<b>'+val(p.v,s)+'</b>';tip.hidden=false;
 tip.style.top=(p.y<82?p.y+15:p.y-77)+'px';
 tip.style.left=Math.min($('plot').clientWidth-tip.offsetWidth,Math.max(0,p.x-tip.offsetWidth/2))+'px';
}
function nearest(e){
 const x=e.clientX-$('plot').getBoundingClientRect().left;
 if(!coordinates.length)return -1;
 let i=0,j=coordinates.length-1;
 while(i<j){const mid=(i+j)>>1;if(coordinates[mid].x<x)i=mid+1;else j=mid}
 return i&&x-coordinates[i-1].x<coordinates[i].x-x?i-1:i;
}
function pickReading(n){
 if(!rehearsal||n<0)return;
 sampleIndex=archive.findIndex(r=>r.ms===coordinates[n].ms);
 useSample();sourceControls();render();highlight(n);
}
$('plot').addEventListener('pointermove',e=>highlight(nearest(e)));
$('plot').addEventListener('click',e=>{
 if(rehearsal)pickReading(nearest(e));
});
$('plot').onpointerleave=hideTooltip;
$('plot').onblur=hideTooltip;
$('plot').onkeydown=e=>{
 if(e.key==='Escape')hideTooltip();
 if(e.key==='Enter')pickReading(selected);
 if(['ArrowLeft','ArrowRight'].includes(e.key)){
  e.preventDefault();highlight(selected===-1?coordinates.length-1:selected+(e.key==='ArrowLeft'?-1:1));
 }
};
function drawTable(){
 const logView=viewId==="history",rows=rowsNow(),limit=logView?pageSize:4;
 page=Math.min(page,Math.max(0,Math.ceil(rows.length/limit)-1));
 const start=page*limit,end=Math.min(start+limit,rows.length);
 const data=rows.slice(rows.length-end,rows.length-start).reverse();
 $('rows').innerHTML=data.map(r=>'<tr><td><time>'+formatTime(r.timestamp)+'</time><small>'+formatTime(r.timestamp,'full').slice(0,10)+'</small></td>'+
 sensors.slice(0,3).map(s=>'<td data-label="'+tr(s.id)+'">'+val(r[s.key],s)+'</td>').join('')+
 '<td><span class="pumpTag '+(r.pump_on?'on':'')+'">'+tr(r.pump_on?'on':'off')+'</span></td></tr>').join('') || '<tr><td class="noData" colspan="5">'+emptyLabel()+'</td></tr>';
 $('pager').hidden=!logView||!rows.length;
 $('span').textContent=(start+1)+'–'+end+' / '+rows.length;
 $('next').disabled=end>=rows.length;$('previous').disabled=page===0;
}

function downloadCSV(lines,name){
 const url=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='SmartFarm-'+name+'.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function exportRows(){
 const rows=rowsNow();
 if(!rows.length)return;
 const lines=['received_utc,received_myt,device_id,soil_pct,temperature_c,humidity_pct,pump_on'];
 const device=source==='cloud'?cloud.device_id:rehearsal?'ESP8266-DEMO':'local-board';
 for(const r of rows)lines.push([r.timestamp,formatTime(r.timestamp,'full'),device,r.soil_pct,r.temperature_c,r.humidity_pct,r.pump_on].join(','));
 downloadCSV(lines,source+'-'+formatTime(rows.at(-1).timestamp,'full').slice(0,10));
}
function validRow(r){
 return typeof r?.timestamp==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(r.timestamp)&&Number.isFinite(Date.parse(r.timestamp))&&
 Number.isInteger(r.soil_pct)&&r.soil_pct>=0&&r.soil_pct<=100&&
 (r.temperature_c===null||Number.isFinite(r.temperature_c))&&(r.humidity_pct===null||Number.isFinite(r.humidity_pct))&&typeof r.pump_on==='boolean';
}

function initChart(){
 for(const id of ['signals','windows','logWindows'])$(id).setAttribute('aria-label',tr(id==='signals'?'trend':'span'));
 $('signals').innerHTML=sensors.slice(0,3).map((s,j)=>'<button data-sensor="'+j+'" aria-pressed="'+(metric===j)+'"><i style="background:'+s.c+'"></i>'+tr(j===1?'air':s.id)+'</button>').join('');
 $('signals').onclick=e=>{
  const b=e.target.closest('[data-sensor]');if(!b)return;
  metric=+b.dataset.sensor;
  for(const el of $('signals').children)el.setAttribute('aria-pressed',+el.dataset.sensor===metric);
  drawChart();
 };
 $('next').onclick=()=>{page++;drawTable()};$('previous').onclick=()=>{page--;drawTable()};
 $('export').onclick=exportRows;
}
