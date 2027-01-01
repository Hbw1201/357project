"use strict";
let pending=false,activeForm='',editMode=2,dirty=false,action=null,noticeTimer;
const events=[];
const modeLabel=n=>tr(['auto','schedule','manual'][n]);
const pad=n=>String(n).padStart(2,'0');
const elapsed=n=>pad(Math.floor(n/60))+':'+pad(n%60);
const snapshot=s=>[host,s.mode,s.cdry,s.cwet,s.cgap,s.cmax,s.start,s.dur,s.lv,s.rly].join('|');
const configMap={cdry:'dry',cwet:'wet',cmax:'max',cgap:'gap',start:'start',dur:'dur',rly:'rly',lv:'level',mode:'mode'};
function invalidateForm(){activeForm='';dirty=false;$('pass').value='';$('ssid').value='';$('networks').replaceChildren()}
function loadSettings(){
 if(!board)return;
 for(const [key,id] of Object.entries(configMap)){
  if(id==='level')$('level').checked=!!board[key];
  else if(id==='mode')editMode=board.mode;
  else $(id).value=board[key];
 }
 activeForm=snapshot(board);dirty=false;
}
function describeMode(n){
 if(n===2)return say('Starts only when you press Start pump.','仅收到手动开泵指令后启动。');
 if(n===1)return say('Daily at ','每天 ')+board.start+say(' for ',' 启动，持续 ')+board.dur+' s'+(board.time==='--:--:--'?say(' · Waiting for clock',' · 等待时钟同步'):'');
 return say('Start below ','低于 ')+board.cdry+say('%, stop at ','% 启动，达到 ')+board.cwet+say('%.','% 关闭。');
}
function updateControls(){
 const ready=!!board&&!pending, off=ready&&!board.pump,manual=off&&board.mode===2,maintenance=manual&&!rehearsal;
 if(board&&(!activeForm||(!dirty&&activeForm!==snapshot(board))))loadSettings();
 const changed=board&&activeForm!==snapshot(board);
 $('parameters').disabled=!off;$('save').disabled=!!changed;
 $('on').disabled=!manual||!!board?.fault;
 $('off').disabled=!ready||(!board.pump&&!board.fault);
 $('off').classList.toggle('danger',!!board?.pump);
 $('quickStop').hidden=!board?.pump||viewId==='overview';$('quickStop').disabled=!ready;
 $('pumpState').classList.toggle('running',!!board?.pump);
 setText('pumpText',tr(board?board.pump?'on':'off':'unknown'));setText('run',board?elapsed(board.run):'--:--');
 setText('fault',board?.fault===1?say('Low water','缺水保护'):board?.fault===2?say('Timed out','超时保护'):'');
 for(const id of ['modes','formModes']){
  $(id).setAttribute('aria-label',tr('mode'));
  for(const b of $(id).children){
   b.setAttribute('aria-pressed',String(!!board&&+b.dataset.mode===(id==='modes'?board.mode:editMode)));
   b.disabled=!off;
  }
 }
 let hint=board?describeMode(board.mode):tr(checking?'connecting':'checkBoard');
 if(board?.mode===0&&board.pause)hint=say('Automatic watering paused for ','自动灌溉暂停，还剩 ')+elapsed(board.pause);
 if(board?.fault)hint=say('Check the equipment, then press Stop pump to clear the fault.','请检查设备，按关闭水泵清除故障。');
 if(pending)hint=say('Waiting for a response…','等待设备响应…');
 setText('controlHint',hint);
 setText('limits',board?say('Run limit ','上限 ')+elapsed(board.cmax)+say('   ·   Interval ','   ·   间隔 ')+board.cgap+' s':say('No command available','控制不可用'));
 setText('formNote',changed?say('Board settings changed. Reset edits to reload.','板端参数已变更，请撤销修改以重新载入。'):board?.pump?say('Stop the pump to edit settings.','请先关泵再编辑参数。'):say('Each restart returns to manual mode with the pump off.','每次重启后恢复仅手动并关泵。'));
 setText('modeHint',!board?tr('offline'):editMode===0?say('The moisture thresholds control the pump.','根据下方湿度阈值控制水泵。'):editMode===1?say('The schedule uses the board clock.','使用开发板时钟执行每日定时。'):describeMode(2));
 $('host').disabled=pending||rehearsal||!!board?.pump;
 $('connect').disabled=$('host').disabled;
 for(const id of ['restart','calDry','calWet','saveWifi','saveHardware','scan','ssid','pass','rly','level'])$(id).disabled=!maintenance;
 $('saveHardware').disabled=!maintenance||!!changed;
 $('setupNote').hidden=maintenance;
 setText('setupNote',rehearsal?say('Hardware setup is locked in rehearsal.','离线预演中不允许修改硬件设置。'):tr('setupLock'));
 setText('adc',board?.adc??'—');
 $('details').replaceChildren();
 for(const [label,value] of [[say('Firmware','固件版本'),board?.ver],[say('Wi-Fi signal','信号强度'),board?.rssi!=null?board.rssi+' dBm':null],[say('Board time','板端时间'),board?.time],[tr('mode'),board?modeLabel(board.mode):null]]){
  const dt=document.createElement('dt'),dd=document.createElement('dd');
  dt.textContent=label;dd.textContent=value??'—';$('details').append(dt,dd);
 }
 if(viewId==='activity')renderEvents();
}
function showNotice(msg,error=false){
 const n=$('notices');n.textContent=msg;n.className=error?'error':'';
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>n.replaceChildren(),error?10500:5200);
}
function openDialog(title,body,label,fn){
 setText('dialogTitle',title);setText('detailBody',body);
 $('confirmBar').hidden=!fn;action=fn||null;
 setText('confirm',label||'');$('detail').showModal();$(fn?'cancel':'dismiss').focus();
}
function confirmAction(label,msg,fn){
 if(!board||pending)return;
 const expected=snapshot(board), pump=board.pump, fault=board.fault;
 openDialog(label,(rehearsal?tr('demoNote')+'\n\n':'')+msg,label,()=>{
  if(!board||snapshot(board)!==expected||board.pump!==pump||board.fault!==fault||(!rehearsal&&Date.now()-lastBoard>7000)){
   showNotice(say('Board state changed. Check it again.','板端状态已变化，请重新确认。'),true);poll();return;
  }
  fn();
 });
}
function actionError(code){
 const map={
  invalid:['Check the address and parameter ranges.','请检查地址和参数范围。'],
  offline:['Board unreachable. Check the IP and firmware version (0.1.1 or 0.1.2).','无法连接开发板，请检查 IP 和固件版本（0.1.1 或 0.1.2）。'],
  blocked:['Command blocked. Check the mode, pump and water level.','指令被阻止，请检查模式、水泵和水位。'],
  busy:['The board is busy. Check its state first.','设备忙，请先核对状态。'],
  forbidden:['Use the local launcher to access controls.','请通过本机启动脚本访问控制。'],
  storage:['Could not save the board address.','无法保存板端地址。'],
  unconfirmed:['No confirmation. Check the board directly before trying again.','未收到确认，请先在板端核实状态，勿重复发送。']
 };
 return say(...(map[code]||map.unconfirmed));
}
function record(key,result,data){
 const label=key==='pump'?data.on?'startPump':'stop':key==='cal'?data.which==='dry'?'calDry':'calWet':key==='config'?Object.hasOwn(data,'rly')?'hardware':'watering':key;
 events.unshift({at:new Date().toISOString(),label:label==='host'?'connect':label,result,mode:board?.mode,pump:board?.pump});
 if(events.length>150)events.pop();
}
function outcome(e){
 return e.result==='ok'?say('Confirmed','已确认'):e.result==='sim'?tr('sim'):e.result==='ack'?say('Acknowledged','已接收'):actionError(e.result);
}
function renderEvents(){
 $('downloadEvents').disabled=!events.length;$('events').replaceChildren();
 if(!events.length)setText('events',say('No actions yet.','暂无操作。'));
 for(const e of events){
  const row=document.createElement('div');
  for(const txt of [formatTime(e.at,'full'),tr(e.label),outcome(e),e.mode==null?'—':modeLabel(e.mode)]){
   const el=document.createElement('span');el.textContent=txt;row.appendChild(el);
  }
  $('events').appendChild(row);
 }
}
let startTime=0;
function simulate(key,data){
 if(key==='config'){
  for(const [k,id] of Object.entries(configMap))if(Object.hasOwn(data,id))board[k]=data[id];
 }else if(key==='pump'){
  startTime=data.on?Date.now():0;board.pump=data.on;board.run=0;
 }else throw Error('blocked');
 return {ok:true,status:board};
}
async function send(key,data){
 if(pending||(!board&&key!=='host'))return;
 if(rehearsal&&!['config','pump'].includes(key))return;
 pending=true;pollVersion++;updateControls();
 try{
  const r=rehearsal?simulate(key,data):await getJSON('/local/'+key,{method:'POST',
    headers:{'Content-Type':'application/json','X-SmartFarm':'1','X-Board-Host':host},body:JSON.stringify(data)},16000);
  if(!r.ok)throw Error('unconfirmed');
  let msg=rehearsal?say('Simulated. No device command sent.','已模拟，未向设备发送指令。'):say('Confirmed by the board.','开发板已确认。');
  if(r.status&&!rehearsal)acceptBoard(r.status,r.host);
  if(key==='config'){
   loadSettings();
   if('rly' in data)msg=say('Keep pump power disconnected. Restart and verify the relay.','请保持水泵断电，重启开发板并检查继电器。');
  }
  if(key==='scan'){
   $('networks').replaceChildren(...r.networks.filter(n=>n.s).map(n=>new Option(n.r+' dBm',n.s)));
   msg=say('Choose a network in the name field.','在网络名称栏选择 Wi-Fi。');$('ssid').value='';
  }
  if(key==='cal')msg=say('Calibration acknowledged. Verify the current ADC and moisture.','板端已响应标定，请核对 ADC 和湿度。');
  if(['restart','wifi'].includes(key)){
   board=null;invalidateForm();msg=say('Restart requested. Check the new IP on the OLED.','已请求重启，请查看板载屏幕上的新 IP。');
  }
  if(key==='pump'&&!data.on&&board?.mode!==2)msg=say('Stopped. Select Manual to prevent automatic restarts.','已关泵。请切换为仅手动以防自动重启。');
  record(key,rehearsal?'sim':['restart','wifi','cal'].includes(key)?'ack':'ok',data);showNotice(msg);
 }catch(e){
  const code=['offline','invalid','blocked','busy','storage','forbidden'].includes(e.message)?e.message:'unconfirmed';
  let msg=actionError(code);
  if(key==='host'){
   if(host){
    $('host').value=host;
    msg+=say(' Previous address restored: ',' 已恢复原地址：')+host;
   }
   board=null;
  }else if(!rehearsal&&['offline','unconfirmed'].includes(code))board=null;
  record(key,code,data);showNotice(msg,true);
 }finally{
  pending=false;render();if(key==='scan')$('ssid').focus();
 }
}

function ruleWarning(n){
 if(n===2)return say('Switch to manual control. The next restart will also use manual mode.','切换为仅手动。下次重启后仍为手动关泵。');
 return say('The pump may start immediately. Check the water supply and outlet. This mode lasts until the next restart.','水泵可能立即启动。请检查供水和出水口。此模式持续至下次重启。');
}
function initControls(){
 $('dismiss').onclick=$('cancel').onclick=()=>$('detail').close();
 $('detail').onclose=()=>{action=null};
 $('confirm').onclick=()=>{const fn=action;action=null;$('detail').close();fn?.()};
 $('system').onclick=()=>openDialog(tr('details'),say(
  'ESP8266 → Local dashboard · 2.5 s checks\nESP8266 → MQTT → Google Cloud → MongoDB · 30 s reports\n\nThe pump status is a relay command. Water flow is not measured. Cloud records cannot control the pump.',
  'ESP8266 → 本机仪表盘，每 2.5 秒轮询\nESP8266 → MQTT → Google Cloud → MongoDB，每 30 秒上报\n\n水泵显示继电器指令，系统没有测量实际流量。云端记录不会触发开泵。'));
 $('about').onclick=()=>openDialog(tr('calibration'),say(
  'The leaf illustration responds to soil moisture. Hot or dry air makes the leaves droop further. They recover as readings improve. Grey leaves mean no signal. This illustration does not diagnose plant health or control watering.\n\nThe recorded test used ADC 1018 in air and 435 with a damp tissue. A probe in air can also read 0%. The thresholds follow the board settings.',
  '插画以土壤湿度为主。土壤越干，叶片越黄、越低垂。高温或干燥空气会加重下垂。读数改善后，叶片逐渐恢复。灰色表示暂无读数。插画仅供直观演示，不诊断植物健康，也不控制水泵。\n\n实测干点为空气中 ADC 1018，湿点为湿纸巾中 ADC 435。探头悬空也可能显示 0%。阈值取自板端设置。'));
 $('on').onclick=()=>confirmAction(tr('startPump'),say('Check the water supply and outlet. The manual command bypasses cooldown. Maximum run time is ','请确认供水和出水口。手动开泵将跳过冷却，最长运行 ')+board.cmax+' s.',()=>send('pump',{on:1}));
 $('off').onclick=$('quickStop').onclick=()=>send('pump',{on:0});
 $('modes').onclick=e=>{
  const b=e.target.closest('[data-mode]');if(!b||!board)return;
  const mode=+b.dataset.mode;if(mode===board.mode)return;
  confirmAction(modeLabel(mode),describeMode(mode)+'\n\n'+ruleWarning(mode),()=>send('config',{dry:board.cdry,wet:board.cwet,mode}));
 };
 $('formModes').onclick=e=>{
  const b=e.target.closest('[data-mode]');if(!b)return;
  editMode=+b.dataset.mode;dirty=true;updateControls();
 };
 for(const id of ['automation','hardware'])$(id).oninput=()=>{dirty=true};
 $('resetForm').onclick=()=>{loadSettings();updateControls()};
 $('automation').onsubmit=e=>{
  e.preventDefault();if(!board||activeForm!==snapshot(board))return;
  const d={dry:+$('dry').value,wet:+$('wet').value,max:+$('max').value,gap:+$('gap').value,
    dur:+$('dur').value,start:$('start').value};
  if(editMode!==board.mode)d.mode=editMode;
  if(d.dry>=d.wet){showNotice(say('Start threshold must be lower than stop.','启动阈值必须低于停止阈值。'),true);return}
  const summary=modeLabel(editMode)+' · '+d.dry+'–'+d.wet+'%\n'+tr('maxRun')+' '+d.max+' s  ·  '+tr('minGap')+' '+d.gap+' s\n'+tr('dailyAt')+' '+d.start+' · '+d.dur+' s';
  confirmAction(tr('apply'),summary+'\n\n'+(editMode===2?say('The pump stays off.','水泵保持关闭。'):ruleWarning(editMode)),()=>send('config',d));
 };
 $('addressForm').onsubmit=e=>{e.preventDefault();send('host',{host:$('host').value.trim()})};
 $('scan').onclick=()=>send('scan',{});
 for(const which of ['dry','wet']){
  const key=which==='dry'?'calDry':'calWet';
  $(key).onclick=()=>confirmAction(tr(key),tr('calHint')+'\n\n'+tr('calNote'),()=>send('cal',{which}));
 }
 $('restart').onclick=()=>confirmAction(tr('restart'),say('Restart with current Wi-Fi and calibration settings. The pump will start in manual mode, switched off.','保留 Wi-Fi 和标定数据重启，启动后仅手动并关泵。'),()=>send('restart',{}));
 $('wifiForm').onsubmit=e=>{
  e.preventDefault();
  const ssid=$('ssid').value,pass=$('pass').value;$('pass').value='';
  confirmAction(tr('saveWifi'),tr('wifiHint')+'\n\n'+ssid,()=>send('wifi',{ssid,pass}));
 };
 $('hardware').onsubmit=e=>{
  e.preventDefault();if(!board||activeForm!==snapshot(board))return;
  const d={dry:board.cdry,wet:board.cwet,rly:+$('rly').value,level:Number($('level').checked)};
  confirmAction(say('Pump unplugged · Apply','已断开水泵电源，保存'),tr('hardwareHint')+'\n\n'+tr(d.rly?'low':'high')+' · D7 '+tr(d.level?'on':'off'),()=>send('config',d));
 };
 $('downloadEvents').onclick=()=>downloadCSV(['timestamp_utc,action,result,mode,pump_command',...events.map(e=>[e.at,e.label,e.result,e.mode,e.pump].join(','))],rehearsal?'rehearsal-actions':'local-actions');
 if(rehearsal)setInterval(()=>{
  if(!board?.pump)return;
  board.run=Math.floor((Date.now()-startTime)/1000);
  if(board.run>=board.cmax){board.run=0;board.pump=0;record('pump','sim',{on:0})}
  updateControls();
 },500);
}
