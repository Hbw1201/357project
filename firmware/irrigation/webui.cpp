#include "webui.h"
#include "settings.h"
#include "sensor.h"
#include "dht11.h"
#include "pump.h"
#include "scheduler.h"
#include "netmgr.h"

#include <ESP8266WebServer.h>
#include <ESP8266WiFi.h>

static ESP8266WebServer s_http(80);

/* ----------------------------- 网页（前端） ----------------------------- */
static const char PAGE[] PROGMEM = R"HTML(<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>自动灌溉控制器</title>
<style>
:root{--bg:#0f1720;--card:#182430;--line:#24384a;--txt:#e8f1f8;--dim:#8fa8bd;--ok:#2fd18a;--warn:#ffb02e;--bad:#ff5d5d}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--txt);font:15px/1.5 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
.wrap{max-width:760px;margin:0 auto;padding:16px}
h1{font-size:19px;margin:6px 0 14px;font-weight:600}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px}
.k{color:var(--dim);font-size:12px;letter-spacing:.5px}
.v{font-size:26px;font-weight:600;margin-top:2px}
.v small{font-size:13px;font-weight:400;color:var(--dim);margin-left:4px}
.row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
button{flex:1;min-width:110px;padding:11px 12px;border-radius:10px;border:1px solid var(--line);background:#20313f;color:var(--txt);font-size:15px;cursor:pointer}
button:active{transform:translateY(1px)}
button.on{background:#1c6b4a;border-color:#2fd18a}
button.off{background:#6b2b2b;border-color:#ff5d5d}
button.ghost{background:transparent}
h2{font-size:15px;margin:22px 0 8px;color:var(--dim);font-weight:600}
label{display:block;font-size:13px;color:var(--dim);margin:8px 0 4px}
input,select{width:100%;padding:9px 10px;border-radius:9px;border:1px solid var(--line);background:#101c26;color:var(--txt);font-size:15px}
.f2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.msg{min-height:18px;color:var(--warn);font-size:13px;margin-top:8px}
.bar{height:6px;border-radius:3px;background:#0b131b;margin-top:8px;overflow:hidden}
.bar i{display:block;height:100%;background:linear-gradient(90deg,#ff5d5d,#ffb02e,#2fd18a);width:0}
</style></head><body><div class="wrap">
<h1>ESP8266 自动灌溉</h1>
<div class="grid">
  <div class="card"><div class="k">土壤湿度</div><div class="v"><span id="soil">--</span><small>%</small></div><div class="bar"><i id="soilbar"></i></div></div>
  <div class="card"><div class="k">环境温度</div><div class="v"><span id="temp">--</span><small>°C</small></div></div>
  <div class="card"><div class="k">空气湿度</div><div class="v"><span id="hum">--</span><small>%</small></div></div>
  <div class="card"><div class="k">水泵</div><div class="v" id="pump">--</div><div class="k" id="pumpinfo"></div></div>
</div>
<div class="row">
  <button class="on" onclick="setPump(1)">手动开泵</button>
  <button class="off" onclick="setPump(0)">关泵</button>
</div>
<div class="msg" id="msg"></div>
<div class="k" id="net" style="margin-top:8px"></div>

<h2>运行参数</h2>
<div class="f2">
  <div><label>干点阈值 %（低于即开泵）</label><input id="dry" type="number" min="1" max="99"></div>
  <div><label>湿点阈值 %（达到即停泵）</label><input id="wet" type="number" min="2" max="100"></div>
  <div><label>单次最长运行（秒）</label><input id="max" type="number" min="5" max="3600"></div>
  <div><label>两次启动间隔（秒）</label><input id="gap" type="number" required min="0" max="65535"></div>
  <div><label>工作模式</label><select id="mode"><option value="0">湿度自动</option><option value="1">每日定时</option><option value="2" selected>仅手动</option></select></div>
  <div><label>定点启动时间</label><input id="start" type="time"></div>
  <div><label>定时时长（秒）</label><input id="dur" type="number" min="5" max="3600"></div>
  <div><label>缺水浮球互锁</label><label style="color:#e8f1f8;font-size:14px"><input id="lv" type="checkbox" style="width:auto;vertical-align:-2px"> 已接浮球（D7 接 GND）</label></div>
  <div><label>继电器触发方式</label><select id="rly"><option value="1">低电平触发</option><option value="0" selected>高电平触发</option></select></div>
</div>
<p>上电或重启后，水泵关闭，模式恢复为仅手动。要启用自动或定时，请重新选择并保存参数。</p>
<div class="row">
  <button id="saveParams" disabled onclick="saveCfg()">保存参数</button>
  <button class="ghost" onclick="cal('dry')">标定干点</button>
  <button class="ghost" onclick="cal('wet')">标定湿点</button>
</div>

<h2>WiFi</h2>
<div class="f2">
  <div><label>名称 SSID</label><input id="ssid" placeholder="家里/大棚的 WiFi"></div>
  <div><label>密码</label><input id="pass" type="password" placeholder="留空表示开放网络"></div>
</div>
<div class="row">
  <button onclick="scanWifi()">扫描附近 WiFi</button>
  <button onclick="saveWifi()">保存并重启</button>
</div>
<div class="msg" id="scanbox"></div>

<script>
const $=id=>document.getElementById(id);
let loadedMode=null,loadedRelay=null;
function fmt(sec){sec=sec|0;if(sec>=3600)return (sec/3600|0)+"时"+((sec%3600)/60|0)+"分";if(sec>=60)return (sec/60|0)+"分"+(sec%60)+"秒";return sec+"秒";}
async function tick(){
  try{
    const s=await (await fetch('/api/status')).json();
    $('soil').textContent=s.soil; $('soilbar').style.width=s.soil+'%';
    $('temp').textContent=s.dht? s.temp.toFixed(1):'--';
    $('hum').textContent=s.dht? s.hum.toFixed(0):'--';
    $('pump').textContent=s.pump?'运行中':'停止';
    $('pump').style.color=s.pump?'#2fd18a':'#8fa8bd';
    $('pumpinfo').textContent = s.pump ? ('已运行 '+fmt(s.run)+' / 上限 '+fmt(s.max)) : (s.pause>0 ? ('手动暂停 '+fmt(s.pause)) : (s.cool>0 ? ('冷却中 '+fmt(s.cool)+' 后可启动') : '可启动'));
    const f=s.fault; $('msg').textContent = f==1?'缺水保护已触发':(f==2?'超时保护已触发':'');
    $('net').textContent='IP '+s.ip+(s.ap?'（配网模式）':'')+'  RSSI '+s.rssi+'dBm  模式 '+['自动','定时','手动'][s.mode]+'  '+s.time;
    if(loadedMode!==s.mode){
      $('dry').value=s.cdry;$('wet').value=s.cwet;$('max').value=s.cmax;$('gap').value=s.cgap;
      $('mode').value=s.mode;$('start').value=s.start;$('dur').value=s.dur;$('lv').checked=(s.lv==1);$('rly').value=s.rly;
      loadedMode=s.mode;loadedRelay=s.rly;$('saveParams').disabled=false;}
  }catch(e){loadedMode=null;$('saveParams').disabled=true;$('msg').textContent='连接失败';}
}
setInterval(tick,2000); tick();
async function setPump(on){await fetch('/api/pump?on='+(on?1:0),{method:'POST'});tick();}
async function saveCfg(){
  if(!$('gap').reportValidity())return;
  if(Number($('rly').value)!==loadedRelay){
    if(loadedMode!==2||$('mode').value!=='2')return alert('请先保存为仅手动模式并关泵。');
    if(!confirm('修改继电器触发方式前，请关泵并拔下水泵 USB。确认已断开水泵电源？'))return;
  }
  const b=new URLSearchParams({dry:$('dry').value,wet:$('wet').value,max:$('max').value,gap:$('gap').value,
    start:$('start').value,dur:$('dur').value,level:$('lv').checked?1:0,rly:$('rly').value});
  if(Number($('mode').value)!==loadedMode)b.set('mode',$('mode').value);
  const r=await (await fetch('/api/config',{method:'POST',body:b})).json();
  if(!r.ok)return alert(r.err==='blocked'?'仅可在手动关泵状态下更改继电器触发方式。':'请检查参数范围。');
  $('msg').textContent='参数已保存'; loadedMode=null; $('saveParams').disabled=true; tick();
}
async function cal(w){await fetch('/api/cal?which='+w,{method:'POST'});$('msg').textContent='已标定'+(w=='dry'?'干点':'湿点');}
async function scanWifi(){
  $('scanbox').textContent='扫描中...';
  const list=await (await fetch('/api/scan')).json();
  $('scanbox').innerHTML=list.map(a=>`<div style="margin:4px 0">${a.s} <span style="color:#8fa8bd">${a.r}dBm</span> <a href="#" onclick="document.getElementById('ssid').value='${a.s}';return false" style="color:#2fd18a">选它</a></div>`).join('');
}
async function saveWifi(){
  const b=new URLSearchParams({ssid:$('ssid').value,pass:$('pass').value});
  await fetch('/api/wifi',{method:'POST',body:b});
  $('msg').textContent='已保存，正在重启…';
}
</script></div></body></html>)HTML";

/* ----------------------------- 处理函数 ----------------------------- */
static String statusJson() {
  String j = "{";
  j += "\"soil\":" + String(soilPct()) + ",";
  j += "\"adc\":" + String(soilAdc()) + ",";
  j += "\"dht\":" + String(dhtValid() ? 1 : 0) + ",";
  j += "\"temp\":" + String(dhtValid() ? dhtTempC() : 0, 1) + ",";
  j += "\"hum\":" + String(dhtValid() ? dhtHumPct() : 0, 0) + ",";
  j += "\"pump\":" + String(pumpOn() ? 1 : 0) + ",";
  j += "\"run\":" + String((unsigned long)pumpRunSec()) + ",";
  j += "\"off\":" + String((unsigned long)pumpOffSec()) + ",";
  j += "\"max\":" + String(g_cfg.maxRunSec) + ",";
  j += "\"gap\":" + String(g_cfg.minGapSec) + ",";
  j += "\"fault\":" + String(pumpFault()) + ",";
  j += "\"mode\":" + String(g_cfg.mode) + ",";
  j += "\"cdry\":" + String(g_cfg.dryPct) + ",";
  j += "\"cwet\":" + String(g_cfg.wetPct) + ",";
  j += "\"cmax\":" + String(g_cfg.maxRunSec) + ",";
  j += "\"cgap\":" + String(g_cfg.minGapSec) + ",";
  char t[8];
  snprintf(t, sizeof(t), "%02u:%02u", g_cfg.schedStartMin / 60, g_cfg.schedStartMin % 60);
  j += "\"start\":\"" + String(t) + "\",";
  j += "\"dur\":" + String(g_cfg.schedDurSec) + ",";
  j += "\"ip\":\"" + netIp() + "\",";
  j += "\"ap\":" + String(netApMode() ? 1 : 0) + ",";
  j += "\"rssi\":" + String(netRssi()) + ",";
  j += "\"time\":\"" + clockStr() + "\",";
  j += "\"lv\":" + String(g_cfg.useLevel) + ",";
  j += "\"rly\":" + String(g_cfg.relayActiveLow) + ",";
  j += "\"pause\":" + String((unsigned long)pumpAutoPauseLeftSec()) + ",";
  j += "\"cool\":" + String((unsigned long)pumpCooldownLeftSec()) + ",";
  j += "\"ver\":\"" + String(FW_VERSION) + "\"";
  j += "}";
  return j;
}

static void handleRoot()   { s_http.send_P(200, "text/html; charset=utf-8", PAGE); }
static void handleStatus() { s_http.send(200, "application/json", statusJson()); }

static void handlePump() {
  bool on = s_http.hasArg("on") && s_http.arg("on").toInt() != 0;
  String r = "{\"ok\":true}";
  if (on) {
    pumpSetAutoPause(0);
    if (!pumpStartForce("manual")) r = "{\"ok\":false,\"err\":\"blocked\"}";
  } else {
    pumpStop();
    pumpClearFault();
    pumpSetAutoPause(10UL * 60UL * 1000UL);   /* 手动关泵后 10 分钟不自动重启 */
  }
  s_http.send(200, "application/json", r);
}

static void handleConfig() {
  const String mode = s_http.arg("mode");
  const String relay = s_http.arg("rly");
  uint16_t gap = g_cfg.minGapSec;
  if (!s_http.hasArg("dry") ||
      (s_http.hasArg("mode") && mode != "0" && mode != "1" && mode != "2") ||
      (s_http.hasArg("rly") && relay != "0" && relay != "1") ||
      (s_http.hasArg("gap") && !parseGapSeconds(s_http.arg("gap").c_str(), gap))) {
    s_http.send(400, "application/json", "{\"ok\":false}");
    return;
  }
  const uint8_t nextMode = s_http.hasArg("mode") ? mode.toInt() : g_cfg.mode;
  if (s_http.hasArg("rly") && !pumpSetPolarity(relay == "1", nextMode)) {
    s_http.send(200, "application/json", "{\"ok\":false,\"err\":\"blocked\"}");
    return;
  }

  if (s_http.hasArg("dry"))   g_cfg.dryPct    = constrain(s_http.arg("dry").toInt(), 1, 99);
  if (s_http.hasArg("wet"))   g_cfg.wetPct    = constrain(s_http.arg("wet").toInt(), 2, 100);
  if (s_http.hasArg("max"))   g_cfg.maxRunSec = constrain(s_http.arg("max").toInt(), 5, 3600);
  g_cfg.minGapSec = gap;
  g_cfg.mode = nextMode;
  if (s_http.hasArg("dur"))   g_cfg.schedDurSec = constrain(s_http.arg("dur").toInt(), 5, 3600);
  if (s_http.hasArg("level")) g_cfg.useLevel = (s_http.arg("level").toInt() != 0) ? 1 : 0;

  if (s_http.hasArg("start")) {
    String t = s_http.arg("start");            /* "HH:MM" */
    int c = t.indexOf(':');
    if (c > 0) {
      int hh = t.substring(0, c).toInt();
      int mm = t.substring(c + 1).toInt();
      if (hh >= 0 && hh < 24 && mm >= 0 && mm < 60) g_cfg.schedStartMin = hh * 60 + mm;
    }
  }

  if (g_cfg.wetPct <= g_cfg.dryPct) {          /* 滞回区间至少 2% */
    g_cfg.wetPct = min(100, g_cfg.dryPct + 2);
  }

  cfgSave();
  s_http.send(200, "application/json", "{\"ok\":true}");
}

static void handleCal() {
  String w = s_http.arg("which");
  if (w == "dry") sensorCalibrateDry();
  else if (w == "wet") sensorCalibrateWet();
  s_http.send(200, "application/json", "{\"ok\":true}");
}

static void handleScan() {
  int n = WiFi.scanNetworks();
  String j = "[";
  for (int i = 0; i < n && i < 20; i++) {
    if (i) j += ",";
    String s = WiFi.SSID(i);
    s.replace("\\", "\\\\");
    s.replace("\"", "\\\"");
    j += "{\"s\":\"" + s + "\",\"r\":" + String(WiFi.RSSI(i)) + "}";
  }
  j += "]";
  WiFi.scanDelete();
  s_http.send(200, "application/json", j);
}

static void handleWifi() {
  String ssid = s_http.arg("ssid");
  String pass = s_http.arg("pass");
  ssid.trim();
  if (ssid.length() > 0) {
    snprintf(g_cfg.ssid, sizeof(g_cfg.ssid), "%s", ssid.c_str());
    snprintf(g_cfg.pass, sizeof(g_cfg.pass), "%s", pass.c_str());
    cfgSave();
  }
  s_http.send(200, "application/json", "{\"ok\":true}");
  delay(600);
  ESP.restart();
}

void webInit() {
  s_http.on("/",            HTTP_GET,  handleRoot);
  s_http.on("/api/status",  HTTP_GET,  handleStatus);
  s_http.on("/api/pump",    HTTP_POST, handlePump);
  s_http.on("/api/config",  HTTP_POST, handleConfig);
  s_http.on("/api/cal",     HTTP_POST, handleCal);
  s_http.on("/api/scan",    HTTP_GET,  handleScan);
  s_http.on("/api/wifi",    HTTP_POST, handleWifi);
  s_http.onNotFound([]() {
    s_http.send(404, "text/plain", "not found");
  });
  s_http.begin();
  Serial.println("[WEB] http://" + netIp() + "/");
}

void webTick() {
  s_http.handleClient();
}
