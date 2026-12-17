"use strict";
const parseTime=(s)=>Date.parse(s.slice(0,10)+'T'+s.slice(11,19)+s.slice(20,25))/1000;
const stamp=(t,sec=true)=>new Date(t*1000).toTimeString().slice(0,sec?8:5);
const day=t=>{let d=new Date(t*1000);return `${d.getMonth()+1}月${d.getDate()}日`};
const span=t=>{t=Math.round(t);return [Math.floor(t/3600)+'小时',Math.floor(t%3600/60)+'分',t%60+'秒'].filter(x=>!x.startsWith("0")).join(' ')||'0秒'};
function analyze(log){
 let sessions=[], current, blockers=[], last, skipped=0;
 function close(t,final){
  let a=current; current=null;
  if(!a || t<=a.start)return;
  if(t-a.start<10&&!a.events.some(e=>e.kind==='sleep'||e.kind==='failure')){skipped++;return}
  a.end=t;a.total=t-a.start;a.final=final;
  a.segs=[];a.dark=0;a.sleep=0;a.longest=0;a.wakes=[];a.failures=[];
  let phase={kind:'wait',t:a.start};
  function add(end){
   let e={...phase,len:end-phase.t};
   if(e.len<0)return;
   if(e.len)a.segs.push(e);
   if(e.kind==='sleep'){a.sleep+=e.len;a.longest=Math.max(a.longest,e.len)}
   if(e.kind==='dark')a.dark+=e.len;
   if(['dark','full'].includes(e.kind))a.wakes.push(e);
  }
  for(let e of a.events){
   if(e.kind==='failure'){a.failures.push(e);continue}
   if(e.kind==='sleep'&&!a.first)a.first=e.t;
   if(phase.kind==='sleep'&&e.kind==='sleep')continue;
   add(e.t); phase=e;
  }
  add(t);
  a.wait=(a.first||a.end)-a.start;
  a.eff=100*a.sleep/a.total;
  a.count=a.wakes.filter(e=>e.kind==='dark').length;
  a.full=a.wakes.length-a.count;
  a.power=a.events.concat(final||[]).map(e=>e.raw.match(/Using (AC|Batt\w*)\s*\(Charge:\s*(\d+)%/i)).filter(Boolean).map(m=>[m[1],+m[2]]);
  sessions.push(a);last=a;
 }
 for(let raw of log.split('\n')){
  if(!/^\d{4}-/.test(raw))continue;
  let t=parseTime(raw);if(!Number.isFinite(t))continue;
  if(/Start powerd|ShutdownCause|System boot/.test(raw)){current=last=null;continue}
  if(raw.includes('Display is turned off')){
   current??={start:t,events:[]};last=null;continue;
  }
  if(raw.includes('Display is turned on')){
   if(current){
    let e=current.events.at(-1);
    if(e?.kind==='full'&&t-e.t<=4){current.events.pop();close(t,e)}
    else close(t);
   }continue;
  }
  let m=raw.match(/PID \d+\(([^)]+)\).*?(PreventUserIdleSystemSleep|PreventSystemSleep\b|NoIdleSleepAssertion).*?(\d+):(\d\d):(\d\d)\s+id:/);
  if(m){
   let len=+m[3]*3600+ +m[4]*60+ +m[5];
   if(len>=10&&!raw.includes("Prevent sleep while display is on"))blockers.push({start:t-len,t,name:m[1],raw});continue;
  }
  let kind=raw.includes('Entering Sleep')?'sleep':/\sDarkWake\s+DarkWake from/.test(raw)?'dark':/\sWake\s+(DarkWake to FullWake|Wake from)/.test(raw)?'full':/Sleep Failure|Sleep prevented/.test(raw)?'failure':null;
  if(!kind)continue;
  let e={t,kind,raw:raw.trim()};
  if(kind==='full'&&last&&!last.final&&t-last.end<=4&&t>=last.end){
    sessions.pop();current=last;close(t,e); continue;
  }
  if(current&&t>=current.start)current.events.push(e);
 }
 for(let a of sessions){
  let b=new Map();
  for(let x of blockers){
    let overlap=Math.min(x.t,a.start+a.wait)-Math.max(x.start,a.start);
    if(overlap>=10&&overlap>(b.get(x.name)?.overlap||0))b.set(x.name,{...x,overlap});
  }
  a.blocks=[...b.values()].sort((x,y)=>y.overlap-x.overlap);
 }
 return {sessions:sessions.reverse(),skipped};
}
function radioIndex(log){
 let idx={};
 for(let l of log.split('\n')){
  let m=l.match(/^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d).*?(reasonWasBluetooth:[01]|Wake reason<[^>]+>)/);
  if(m){let t=Date.parse(m[1].replace(' ','T'))/1000;(idx[t]??=[]).push(m[2])}
 }return idx;
}
function reason(e,idx={}){
 let r=e.raw.split('due to ').pop().split(' Using')[0];
 let signals=[];
 let wireless=/wifibt|airport|wlan|bluetooth|wi-fi/i.test(r);
 if(wireless)for(let d of [0,1,-1,2])for(let code of idx[e.t+d]||[])signals.push(code);
 let sig=signals.join(' · ');
 let make=(id,title,note,color,level='电源日志')=>({id,title,note,color,level,sig});
 let wifi=sig.includes("Wake reason<E_"),bt=sig.includes('reasonWasBluetooth:1');
 if(wifi&&bt)return make('mixed','多个无线信号','Wi-Fi 和蓝牙均有记录，无法区分先后。建议每次只断开一类设备做对照。','#9575cf','多种线索');
 if(bt||(/bluetooth|BTHID|BT\.HID/i.test(r)&&!wifi&&!sig.includes('reasonWasBluetooth:0')))return make('bt','蓝牙活动','可能来自蓝牙外设或连接变化。先关闭闲置鼠标、键盘，保留可用的输入方式。','#527ee7',bt?'蓝牙服务':'电源日志');
 if(sig.includes('E_TKO_NO_RESPONSE'))return make('tcp','TCP 保活无响应','Wi-Fi 驱动报告连接保活未获响应。可先退出 VPN 或代理做对照，无法据此定位到 Clash Verge 或某个应用。','#e48253','驱动记录');
 if(sig.includes('E_RX_IP_PACKET'))return make('ip','Wi-Fi 收到数据包','驱动记录了入站 IP 数据包。可排查共享、局域网访问和长连接，包的来源未知。','#477bcd','驱动记录');
 if(wifi||/network|magicpacket|en0|airport|wlan|wi-fi/i.test(r))return make('net','网络活动','可能与网络访问或无线连接变化有关。可检查共享、远程访问与代理。','#4287be',wifi?'驱动记录':'电源日志');
 if(wireless)return make('radio','无线活动待确认',sig.includes('reasonWasBluetooth:0')?'蓝牙服务未报告自己触发本次唤醒。缺少对应的 Wi-Fi 原因码，可优先排查网络。':'wifibt 是共享标记。可分别测试退出代理、断开蓝牙外设，再比较唤醒次数。','#8271d6','间接线索');
 if(/pwrbtn|lid\b|HID Activity|UserActivity|multi-touch/i.test(r))return make('input',/pwrbtn/.test(r)?'电源键':/lid\b/.test(r)?'开盖活动':'输入或用户活动','可能是按键、鼠标或系统交互。仅凭这条记录无法确认具体设备或手表解锁。','#599c90');
 if(/RTC|Maintenance|SleepService|EC\.Alarm/i.test(r))return make('timer','系统定时维护','系统定时器可能执行同步或维护。短时后台运行很常见，可在当前状态查看计划任务。','#36a592');
 if(/USB|XHC|Thunderbolt/i.test(r))return make('usb','USB 或扩展坞','可能与外接设备或供电变化有关。请先安全推出存储设备再做对照。','#be7aab');
 if(/Notification|Push/i.test(r))return make('push','通知活动','可能是系统或应用通知，可检查睡眠时的通知设置。','#d99a47');
 if(/voice_trigger/i.test(r))return make('voice','语音触发','可能与语音唤醒有关，可检查 Siri 的监听设置。','#c08c53');
 return make('unknown','来源未明','没有可识别的独立原因码。查看原始日志，并与当时的外设和系统活动对照。','#8792a9','线索不足');
}
function groups(a,idx){
 let result=new Map;
 for(let e of a.wakes){
  let cause=reason(e,idx),key=e.kind+cause.id+cause.title;
  if(!result.has(key))result.set(key,{...cause,key,kind:e.kind,items:[],duration:0});
  let g=result.get(key);g.items.push({...e,cause});g.duration+=e.len;
 }
 return [...result.values()].sort((u,v)=>v.items.length-u.items.length);
}
