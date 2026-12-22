"use strict";

const paths = {
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z',
  clock:'M3 11a9 9 0 1 1 2.5 7M3 5v6h6m3-4v6l4 2',
  settings:'M9.5 3 10 1.8h4l.6 2.5L17 5.7l2.5-.6 2 3.4-1.9 2v3l1.9 2-2 3.4-2.5-.6-2.4 1.4L14 22h-4l-.6-2.3L7 18.3l-2.5.6-2-3.4 1.9-2v-3l-1.9-2 2-3.4 2.5.6 2.4-1.4ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  film:'M3 6h13v12H3zM16 10l5-3v10l-5-3',
  wifi:'M2 8q10-9 20 0M5 12q7-7 14 0M8.5 15.5q3.5-3.5 7 0M12 19h.1',
  play:'M6 4v16l13-8z',stop:'M5 5h14v14H5z',check:'m4 12 5 5L20 6',
  calendar:'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4',

  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2c-6 6-6 14 0 20 6-6 6-14 0-20Z',
  refresh:'M20 6v5h-5M4 18v-5h5M20 11a8.1 8.1 0 0 0-15-3M4 13a8.1 8.1 0 0 0 15 3',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  chip:'M5 5h14v14H5zm4 4h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3',
  soil:'M12 21v-7C9 7 4 10 2 7c0 7 4 9 10 8M12 14c-1-8 4-10 10-11-1 7-2 10-10 11Zm-7 7h14',
  temp:'M15 13.3V5a3 3 0 1 0-6 0v8.3a5 5 0 1 0 6 0ZM12 9v8m0-1a1 1 0 1 0 .01 0M18 6h3m-3 4h2',
  rh:'M12 2C10 6 4 11 5 16a7.2 7.2 0 0 0 14 0c1-5-5-10-7-14ZM9 15a3 3 0 0 0 3 3',
  pump:'M5 20h14M8 20v-3m8 3v-3M4 9h10a5 5 0 0 1 0 10H4zM2 11h2m-2 5h2M17 9V4h5m0 4h-2v5M8 9V5m-3 0h6M9 12v4m3-4v4',
  arrow:'M4 12h16m-6-6 6 6-6 6',close:'M6 6l12 12M6 18 18 6',
  cloud:'M6 18a4 4 0 1 1 0-8 6 6 0 0 1 12-.5A4.3 4.3 0 1 1 18 18Z',
  db:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0M4 6v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6M12 7v.2',
};
const icon = k => '<svg class="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));

const words={
 skip:['Skip to readings','跳到读数'],workspace:['Workspace','工作区'],overview:['Overview','概览'],irrigation:['Irrigation','灌溉设置'],log:['Data log','数据记录'],activity:['Activity','操作记录'],system:['System','系统'],details:['System info','系统信息'],deviceSettings:['Device settings','设备设置'],
 home:['Irrigation overview','灌溉概览'],export:['Export CSV','导出 CSV'],trend:['Sensor trends','传感器趋势'],refresh:['Refresh readings','刷新读数'],span:['Time range','时间范围'],close:['Close','关闭'],prev:['Previous','上一页'],next:['Next','下一页'],view:['View all','查看全部'],latest:['Recent readings','最近读数'],all:['Sensor readings','传感器读数'],stamp:['Time (MYT)','时间（马来西亚）'],
 soil:['Soil moisture','土壤湿度'],temp:['Air temperature','空气温度'],air:['Temperature','温度'],rh:['Humidity','空气湿度'],pump:['Pump command','水泵指令'],sample:['Samples','样本数'],min:['Minimum','最低值'],max:['Maximum','最高值'],avg:['Average','平均值'],noValue:['No reading','暂无读数'],dht:['DHT11 sensor','DHT11 传感器'],dry:['Dry','干燥'],wet:['Wet','湿润'],normal:['In range','范围内'],
 on:['On','开启'],off:['Off','关闭'],idle:['Stopped','已停止'],running:['Running','运行中'],offline:['Board offline','开发板离线'],online:['Board online','开发板在线'],connecting:['Connecting','连接中'],unavailable:['Unavailable','不可用'],unknown:['Unknown','未知'],
 session:['Session','本次采集'],cloud:['Cloud','云端'],archive:['Recorded test','实测记录'],loadCloud:['Load cloud records','读取云端记录'],cloudOff:['Cloud unavailable','云端不可用'],cloudOk:['Cloud connected','云端已连接'],cloudStale:['Last update over 90 seconds ago','云端超过 90 秒未更新'],noCloud:['Cloud not queried','未查询云端'],cloudError:['Cloud history unavailable. Try Session for live readings.','云端历史暂不可用，切回本次采集可查看实时曲线。'],
 loading:['Loading readings…','正在加载读数…'],nodata:['No readings in this period','所选时段内没有读数'],noSession:['Connect the board to start a live chart.','连接开发板后开始绘制实时曲线。'],noReplay:['Could not open the recorded test.','无法打开实测记录。'],hover:['Sensor history. Use the arrow keys to explore.','使用左右方向键查看各次采样。'],
 setup:['Set board IP','设置开发板 IP'],checkBoard:['Board offline. Check power and Wi-Fi. Controls are locked.','开发板离线，控制已锁定。请检查供电和 Wi-Fi。'],rehearse:['Rehearse offline','离线预演'],demoNote:['Rehearsal · Recorded sensor data, simulated controls. No commands sent.','离线预演 · 显示实测记录，控制仅为模拟，不向开发板发送指令。'],exitDemo:['Exit rehearsal','退出预演'],demo:['Rehearsal','离线预演'],sim:['Simulation','模拟控制'],selectSample:['Select recorded sample','选择实测采样点'],noLink:['Hardware isolated','未连接实板'],
 board:['Board connection','开发板连接'],address:['Board IPv4 address','开发板 IPv4 地址'],connect:['Connect','连接'],hostHint:['Use the IP shown on the board. Check that both devices are on the same trusted Wi-Fi.','填写板载屏幕显示的 IP。电脑与板子需接入同一个可信 Wi-Fi。'],restart:['Restart board','重启开发板'],calibration:['Soil calibration','土壤标定'],calHint:['For dry, wipe both prongs and leave them in air. For wet, press a damp tissue around both metal prongs. Keep the connector dry.','标定干点时擦干两根金属叉并悬空。标定湿点时让湿纸巾贴紧两侧，接线端保持干燥。'],calNote:['Calibration replaces the selected reference on the board. The ADC shown is the current reading.','标定会覆盖板上选中的参考点。此处 ADC 为当前读数。'],calDry:['Set dry point','标定干点'],calWet:['Set wet point','标定湿点'],raw:['Current ADC','当前 ADC'],
 wifi:['Wi-Fi setup','Wi-Fi 配置'],ssid:['Network name','网络名称'],scan:['Scan','扫描'],pass:['Password','密码'],wifiHint:['Leave blank only for an open network. The board receives credentials over local HTTP and restarts. Check its new IP.','仅开放网络可留空。凭据经局域网 HTTP 明文发送，保存后开发板重启，请核对新 IP。'],saveWifi:['Save Wi-Fi and restart','保存 Wi-Fi 并重启'],
 hardware:['Relay and water level','继电器与水位'],relay:['Relay trigger','继电器触发方式'],high:['Active high','高电平触发'],low:['Active low','低电平触发'],level:['Float switch installed on D7','已在 D7 接入浮球开关'],hardwareHint:['Disconnect pump power before changing the relay trigger. Restart the board and check the off level before reconnecting.','切换触发方式前必须断开水泵电源。保存后重启开发板，确认继电器关闭再接回。'],setupLock:['Use manual mode with the pump off for device maintenance.','设备维护需切换为仅手动并关闭水泵。'],
 control:['Pump control','水泵控制'],command:['Relay command','继电器指令'],runtime:['Run time','已运行'],mode:['Control mode','控制模式'],manual:['Manual','仅手动'],auto:['Automatic','湿度自动'],schedule:['Schedule','每日定时'],startPump:['Start pump','启动水泵'],stop:['Stop pump','关闭水泵'],cancel:['Cancel','取消'],watering:['Watering rules','灌溉规则'],dryAt:['Start below','低于此湿度启动'],wetAt:['Stop at or above','达到此湿度停止'],maxRun:['Maximum run time','单次运行上限'],minGap:['Minimum interval','最短启动间隔'],duration:['Watering duration','定时时长'],dailyAt:['Daily start (MYT)','每日启动（马来西亚时间）'],apply:['Save and apply','保存并应用'],discard:['Reset edits','撤销修改'],events:['Control history','控制历史'],eventNote:['Actions from this tab only. Relay commands do not measure water flow.','仅记录当前页面的操作。继电器指令无法证明实际出水。'],
};
let cn=localStorage.getItem('sfLanguage')==='zh';
const tr=k=>words[k][cn?1:0];
const say=(en,zh)=>cn?zh:en;
const rehearsal=new URLSearchParams(location.search).get('rehearsal')==='1';
let viewId='overview', source=rehearsal?'archive':'session', board=null,host='', checking=!rehearsal;
let live=[],archive=[],cloud=null, sampleIndex=7, hours=1, loading=false, failed=false, replayFailed=false;
let lastBoard=0, cloudRequest=0, cloudChecked=0, lastCloudAt=0;
const sourceRows=()=>source==='archive'?archive:source==='cloud'?(cloud?.readings||[]):live;
function rowsNow(){
 const rows=sourceRows();
 return source==='session'?rows.filter(r=>r.ms>=Date.now()-hours*3600000):rows;
}
const emptyLabel=()=>source==='cloud'&&loading?tr('loading'):source==='session'?tr('noSession'):replayFailed?tr('noReplay'):tr('nodata');
function setText(id,v){if($(id).textContent!==String(v))$(id).textContent=v}
function language(){
 document.documentElement.lang=cn?'zh-CN':'en';
 document.querySelectorAll('[data-i]').forEach(el=>el.textContent=tr(el.dataset.i));
 setText('locale',cn?'EN':'中文');
 for(const [id,key] of Object.entries({sync:'refresh',configure:'irrigation',about:'calibration',plot:'hover',dismiss:'close'})){
  $(id).setAttribute('aria-label',tr(key));$(id).title=tr(key);
 }
 $('lang').setAttribute('aria-label',cn?'Switch to English':'切换至中文');
 $('replay').hidden=!rehearsal;$('preview').hidden=rehearsal;$('sync').hidden=rehearsal;
 initChart();sourceControls();view();
}
function view(){
 viewId=['irrigation','history','activity','device'].includes(location.hash.slice(1))?location.hash.slice(1):'overview';
 document.querySelectorAll('[data-page]').forEach(el=>el.hidden=!el.dataset.page.split(' ').includes(viewId));
 document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+viewId?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 const heading=tr(({overview:'home',history:'log',device:'deviceSettings'})[viewId]||viewId);
 setText('title',heading);document.title='SmartFarm · '+heading;
 $('export').hidden=!['overview','history'].includes(viewId);
 $('viewLog').hidden=viewId!=='overview';document.querySelector('.historyTools').hidden=viewId!=='history';
 $('configure').hidden=viewId==='irrigation';
 setText('tableName',tr(viewId==='overview'?'latest':'all'));
 render();
}

function sourceControls(){
 for(const id of ['sources','logSources']){
  $(id).hidden=rehearsal;
  $(id).innerHTML=['session','cloud'].map(k=>'<button data-source="'+k+'" aria-pressed="'+(source===k)+'">'+tr(k)+'</button>').join('');
  $(id).onclick=e=>{
   const k=e.target.closest('button')?.dataset.source;
   if(!k||k===source||rehearsal)return;
   source=k;page=0;hours=1;cloud=null;failed=false;cloudRequest++;loading=false;
   sourceControls();if(k==='cloud')readCloud();render();
  };
 }
 for(const id of ['windows','logWindows']){
  const s=$(id);
  s.setAttribute('aria-label',tr(rehearsal?'selectSample':'span'));
  if(rehearsal)$('plot').style.cursor='pointer';
  if(rehearsal){
   s.innerHTML=archive.map((r,i)=>'<option value="'+i+'">'+formatTime(r.timestamp)+' · '+r.soil_pct+'%</option>').join('');
   s.value=sampleIndex;
  }else{
   s.innerHTML=(source==='cloud'?[1,6,24,168]:[1/12,1/4,1]).map(n=>'<option value="'+n+'">'+
     (n<1?n*60+say(' min',' 分钟'):n===168?say('7 days','7 天'):n+say(n===1?' hour':' hours',' 小时'))+'</option>').join('');
   s.value=hours;
  }
  s.onchange=()=>{
   if(rehearsal){sampleIndex=+s.value;useSample()}
   else {hours=+s.value;page=0;if(source==='cloud'){cloud=null;readCloud()}}
   sourceControls();render();
  };
 }
}
function render(){
 const status=rehearsal?'sim':checking?'connecting':board?'online':'offline';
 setText('station',tr(status));$('boardLed').className=board&&!rehearsal?'ok':rehearsal?'test':'';
 const stale=cloud&&(!cloud.latest||Date.parse(cloud.now)-Date.parse(cloud.latest.timestamp)>90000);
 const cloudKey=rehearsal?'noLink':failed?'cloudOff':cloud?stale?'cloudStale':'cloudOk':loading?'connecting':'noCloud';
 setText('cloudStatus',tr(cloudKey));$('cloudLed').className=cloudKey==='cloudOk'?'ok':failed||stale?'test':'';
 $('connection').hidden=!!board||checking||rehearsal;setText('connectText',tr('checkBoard'));
 const stamp=rehearsal?archive[sampleIndex]?.timestamp:lastBoard?new Date(lastBoard).toISOString():null;
 $('meta').innerHTML='<i class="'+(rehearsal?'test':board?'ok':'')+'"></i>'+tr(rehearsal?'archive':status)+
   (stamp?' <em></em> '+formatTime(stamp,'full')+' MYT':'');
 const cloudNotice=source==='cloud'?(failed?tr('cloudError'):loading&&!cloud?tr('loading'):stale?tr('cloudStale'):''):'';
 $('cloudNote').hidden=!cloudNotice;setText('cloudNote',cloudNotice);
 setText('foot',say('Malaysia time · UTC+8','马来西亚时间 · UTC+8'));
 $('export').disabled=!rowsNow().length;
 if(viewId==='overview'){
  const recent=rehearsal?archive.slice(0,sampleIndex+1):live.slice(-60);
  const v=board?.soil;
  const condition=v==null?'unknown':v<board.cdry?'dry':v>=board.cwet?'wet':'normal';
  setText('soilValue',v??'—');setText('soilWord',tr(condition==='unknown'?'noValue':condition));
  updatePlant(board,condition);
  setText('soilNote',board?board.cdry+'–'+board.cwet+'% '+say('target','目标区间'):'');
  for(const [k,std,n] of [['temp','temp',1],['rh','hum',2]]){
    const value=board?.dht?board[std]:null,s=sensors[n];
    setText(k+'Value',shown(value,s));
    const vals=recent.map(r=>r[s.key]).filter(x=>x!=null);
    setText(k+'Note',value==null?tr('noValue'):vals.length<2?tr('dht'):(say('Avg ','均值 ')+(vals.reduce((x,y)=>x+y,0)/vals.length).toFixed(1)+s.u));
    $(k+'Spark').innerHTML=vals.length>1&&value!=null?sparkline(recent,s):'';
  }
  drawChart();
 }
 if(viewId==='overview'||viewId==='history'){
  setText('tableName',tr(viewId==='overview'?'latest':'all')+' · '+tr(source));
  drawTable();
 }
 updateControls();
}
async function getJSON(url,options={},ms=5500){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),ms);
 try{
  const r=await fetch(url,{...options,signal:ctrl.signal,cache:'no-store',redirect:'error'});
  const data=await r.json();
  if(!r.ok)throw Error(data.error||'failed');
  return data;
 }finally{clearTimeout(timer)}
}
async function readCloud(){
 if(source!=='cloud'||rehearsal)return;
 const token=++cloudRequest;
 loading=true;cloudChecked=Date.now();render();
 try{
  const result=await getJSON('/api/readings?hours='+hours,{},26000);
  if(token!==cloudRequest)return;
  if(typeof result.device_id!=='string'||!/^ESP8266-[0-9A-F]{6}$/.test(result.device_id)||!Number.isFinite(Date.parse(result.now))||!Array.isArray(result.readings)||
     !result.readings.every(validRow)||(result.latest!==null&&!validRow(result.latest)))throw Error('data');
  result.readings.forEach(r=>r.ms=Date.parse(r.timestamp));
  cloud=result;failed=false;lastCloudAt=Date.now();
 }catch{if(token===cloudRequest)failed=true}
 finally{if(token===cloudRequest){loading=false;render()}}
}
function acceptBoard(s,ip){
 if(host!==ip){
  live=[];host=ip;$('host').value=ip;invalidateForm();
 }
 checking=false;board=s;
 if(!s)return;
 const now=Date.now();lastBoard=now;
 if(now-(live.at(-1)?.ms||0)<1700&&live.at(-1)?.pump_on===!!s.pump)return;
 live.push({timestamp:new Date(now).toISOString(),ms:now,soil_pct:s.soil,temperature_c:s.dht?s.temp:null,humidity_pct:s.dht?s.hum:null,pump_on:!!s.pump});
 while(live.length&&live[0].ms<now-3600000)live.shift();
}
let polling=false,pollVersion=0;
async function poll(){
 if(rehearsal||polling||pending)return;
 polling=true;
 const version=++pollVersion;
 try{
  const r=await getJSON('/local/status');
  if(version===pollVersion)acceptBoard(r.online?r.status:null,r.host);
 }catch{if(version===pollVersion)acceptBoard(null,host)}
 finally{polling=false;if(version===pollVersion)render()}
}
function useSample(){
 const s=archive[sampleIndex];if(!s)return;
 board={...(board||{mode:2,pump:0,run:0,cdry:20,cwet:99,cmax:600,cgap:60,start:'20:41',dur:600,lv:0,rly:0,pause:0,cool:0,fault:0}),
   dht:1,soil:s.soil_pct,temp:s.temperature_c,hum:s.humidity_pct,time:formatTime(s.timestamp)};
}
async function openArchive(){
 try{
  const res=await fetch('/evidence/soil-response-2026-12-20.csv',{cache:'no-store'});
  if(!res.ok)throw Error('archive');
  archive=(await res.text()).trim().split(/\r?\n/).slice(1).map(line=>{
   const [timestamp,,device,soil,temp,rh,pump]=line.split(',');
   const row={timestamp,ms:Date.parse(timestamp),soil_pct:+soil,temperature_c:+temp,humidity_pct:+rh,pump_on:pump==='true'};
   if(device!=='ESP8266-DEMO'||!validRow(row))throw Error('archive');
   return row;
  });
  if(!archive.length)throw Error('empty');
  sampleIndex=Math.min(sampleIndex,archive.length-1);useSample();
 }catch{replayFailed=true;archive=[]}
 sourceControls();render();
}
$('lang').onclick=()=>{cn=!cn;localStorage.setItem('sfLanguage',cn?'zh':'en');language()};
$('sync').onclick=async()=>{
 $('sync').disabled=true;$('sync').classList.add('busy');
 await Promise.all([poll(),readCloud()]);
 $('sync').disabled=false;$('sync').classList.remove('busy');
};
window.addEventListener('hashchange',()=>{page=0;view();window.scrollTo(0,0)});
new ResizeObserver(()=>{if(viewId==='overview')render()}).observe($('plot'));
initControls();language();
if(rehearsal)openArchive();
else{
 poll();
 setInterval(()=>{
  if(document.hidden)return;
  poll();
  if(!loading&&Date.now()-cloudChecked>=(hours===168?60000:15000))readCloud();
 },2500);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){poll();if(!loading)readCloud()}});
}
