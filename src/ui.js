const $=s=>document.querySelector(s), esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const post=(op,args={})=>window.webkit.messageHandlers.native.postMessage({op,...args});
const paths={
 moon:'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10ZM17 2v6m-3-3h6',
 stats:'M3 19V5m0 14h18M7 14l5-6 4 4 5-7',
 pulse:'M2 12h5l3-9 4 18 3-9h5',
 refresh:'M20 11a8 8 0 1 0-2 7M20 5v6h-6',
 save:'M12 15V2m-5 8 5 5 5-5M4 15v6h16v-6',
 info:'M12 11v5m0-9v.1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
 clock:'M12 6v6l4 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
 wake:'M12 2v5M5 5a10 10 0 0 0 14 0',
 bolt:'M13 2 4 14h7l-1 8 10-12h-8Z',
 close:'M6 6l12 12M18 6 6 18',stop:'M5 2v20M19 2v20M5 12h14',
 monitor:'M3 4h18v13H3zM8 21h8m-4-4v4'
};
const icon=(name,n=17,cl='')=>`<svg class="${cl}" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const logo=`<svg width="42" height="42" viewBox="0 0 42 42"><defs><linearGradient id="logo" x2=".7" y2="1"><stop stop-color="#a098ff"/><stop offset="1" stop-color="#4d40ba"/></linearGradient></defs><rect fill="url(#logo)" width="42" height="42"/><path d="M20 8A13 13 0 1 0 34 22A11 11 0 0 1 20 8" fill="#fff"/><path d="M28 6Q28 12 34 12Q28 12 28 18Q28 12 22 12Q28 12 28 6" fill="#ffe6b8"/></svg>`;
function landscape(){
 let seed=6221,rand=()=>((seed=seed*16807%2147483647)/2147483647);
 let stars='',trees='',water='';
 for(let i=0;i<102;i++){let x=rand()*990,y=rand()*127,r=rand()*1.2+.25; stars+=`<circle cx="${x}" cy="${y}" r="${r}" opacity="${.25+rand()*.6}"/>`}
 for(let i=0;i<43;i++){let y=158+rand()*34,x=789+(rand()-.5)*(y-143)*4;water+=`<path d="M${x} ${y}h${rand()*33+3}" opacity="${rand()*.65}"/>`}
 for(let i=0;i<95;i++){
 let x=852+rand()*156,y=188-(x-850)*.42,h=5+rand()*40*(x-840)/170;
 trees+=`<path transform="translate(${x} ${y}) scale(${h/30})" d="M0 -30 -4 -18 -2 -19 -6 -11 -3 -12 -8 0H8L3 -12 6 -11 2 -19 4 -18Z"/>`
 }
 return `<svg class="sky" viewBox="0 0 1000 255" preserveAspectRatio="none"><defs>
 <linearGradient id="night" x2=".1" y2="1"><stop stop-color="#383678"/><stop offset=".36" stop-color="#7967c6"/><stop offset=".61" stop-color="#f4b1bb"/><stop offset=".67" stop-color="#ad8cdc"/><stop offset="1" stop-color="#524c9b"/></linearGradient>
 <linearGradient id="veil"><stop stop-color="#20224f"/><stop offset=".46" stop-color="#34336adc"/><stop offset=".76" stop-color="#52469400"/></linearGradient>
 <radialGradient id="glow"><stop stop-color="#fff4d8" stop-opacity=".5"/><stop offset="1" stop-color="#ffdbbc" stop-opacity="0"/></radialGradient></defs>
 <path fill="url(#night)" d="M0 0H1000V255H0Z"/><g fill="white">${stars}</g>
 <circle cx="802" cy="72" r="85" fill="url(#glow)"/><path fill="#fff1d5" d="M806 40A33 33 0 1 0 834 85A34 34 0 0 1 806 40"/>
 <path fill="#9f82cd" d="M420 158 529 111 590 129 642 103 706 133 744 123 811 149 884 115 944 131 1000 88V158Z"/>
 <path fill="#7665b5" d="M350 155 520 89 568 100 596 94 731 156 795 156 861 144 943 101 1000 120V158Z"/>
 <path fill="#544f9c" d="M380 159 488 78 590 120 624 116 723 159ZM830 158 899 129 935 125 1000 90V158Z"/>
 <g stroke="#ffcfbb">${water}</g><g fill="#302f69"><path d="M0 255V99L330 72 506 120 573 139 665 156 770 196 850 184 1000 119V255Z"/>${trees}</g>
 <path fill="url(#veil)" d="M0 0H1000V255H0Z"/></svg>`;
}
let data={},sessions=[],selected,screen='report',skipped=0,loading=true,idxs={},pending,errors={},refreshed=0,timer;
const pages={report:['睡眠报告','moon'],trend:['近期趋势','stats'],live:['当前状态','pulse']};
const short=t=>new Date(t*1000).toLocaleDateString('zh-CN',{month:'2-digit',day:'2-digit'}).replace('月','/').replace('日','');
const dateLine=a=>`${new Date(a.start*1000).getFullYear()}年${day(a.start)}  ${stamp(a.start)} — ${day(a.end)!=day(a.start)?day(a.end)+' ':''}${stamp(a.end)}`;
const status=a=>!a.first?'未见入睡':a.eff<60?'睡眠不足':a.eff<85?'多段清醒':a.count>=5&&a.count*3600/a.total>12?'唤醒偏频繁':'睡眠平稳';
const dot=c=>`<i class="dot" style="--c:${c}"></i>`;
function toast(s){clearTimeout(timer);$('#toast').hidden=false;$('#toast').textContent=s;timer=setTimeout(()=>$('#toast').hidden=true,4500)}
function receive(event,d){
 if(event==='loading'){loading=true;$('#refresh')?.classList.add('spinner');return}
 if(event==='report'){
 loading=false;if(d.failed&&sessions.length){toast('读取失败，仍显示上次的记录。');$('#refresh')?.classList.remove('spinner');return}
 const open=Array.from(document.querySelectorAll('#analysis details[open]'),d=>d.id),keep=selected?.start;
 let old=sessions[0]?.start;data=d;refreshed=Math.floor(Date.now()/1000);
 ({sessions,skipped}=analyze(d.log));
 selected=sessions.find(a=>a.start===selected?.start&&selected?.start!==old)||sessions[0];render();if(keep===selected?.start)document.querySelectorAll('#analysis details').forEach(d=>d.open=open.includes(d.id));return
 }
 if(event==='radio'){
 if(d.start===selected?.start&&$('dialog').open&&$('#go'))toast('无线线索已更新，重新打开方案可查看最新建议。');
 if(pending===d.start)pending=null;
 idxs[d.start]=radioIndex(d.log||'');errors[d.start]=d.error;
 if(selected?.start===d.start&&screen==='report'){
 let node=$('#analysis');if(node){let open=[...node.querySelectorAll('details[open]')].map(x=>x.id);node.innerHTML=analysis(selected);node.querySelectorAll('details').forEach(x=>x.open=open.includes(x.id))}
 }return
 }
 if(event==='settings'){data.settings=d;plan();return}
 if(event==='done'){$('dialog').close();data.settings=d.settings;toast(d.message);render();return}
 if(event==='toast')toast(d)
}
function show(page,id){
 $("#tip").hidden=true;
 screen=page;if(id)selected=sessions.find(a=>a.start===id);render();window.scrollTo(0,0)
}
function render(){
 let scroll=$('.history')?.scrollTop||0,a=selected;
 $('aside').innerHTML=`<div class="brand">${logo}安睡</div><nav>${Object.entries(pages).map(([k,[name,i]])=>`<button class="${screen===k?'active':''}" onclick="show('${k}')">${icon(i,19)}${name}</button>`).join('')}</nav>
 <div class="label space"><span>最近记录</span><span>${sessions.length} 段</span></div><div class="history">${sessions.map((x,i)=>`<button title="${dateLine(x)}" class="session ${a===x&&screen==='report'?'active':''}" onclick="show('report',${x.start})">${dot(x.eff<60?'#e68073':x.eff<85?'#efa354':'#6d64d7')}<span class="grow">${day(x.start)}${i===0?' · 最新':day(x.start)!==day(x.end)?' · 跨夜':''}<small>${stamp(x.start,x.total<60)}${x.total<60?' · '+span(x.total):' – '+stamp(x.end,false)}</small></span><span>${x.first?(x.eff<1?'＜1%':Math.round(x.eff)+'%'):'未入睡'}</span></button>`).join('')}</div>
 <div class="foot muted">${dot('#52b498')}<span class="grow">${refreshed?'更新于 '+stamp(refreshed):'读取本机日志中'}</span><button title="计算与隐私说明" onclick="about()">${icon('info')}</button></div>`;
 $('.history').scrollTop=scroll;
 $('header').innerHTML=`<div><h1>${pages[screen][0]}</h1><div class="muted">${screen==='report'&&a?dateLine(a):screen==='live'?'本次刷新时的系统快照':'本机电源日志 · '+sessions.length+' 段记录'}</div></div><div class="actions"><button title="刷新 ⌘R" onclick="post('load')"><span id="refresh" class="${loading?'spinner':''}">${icon('refresh',18)}</span></button>${a&&screen==='report'?`<button class="outline" onclick="exportFile()">${icon('save')}导出</button>`:''}<button class="primary" onclick="post('refreshSettings')">${icon('moon',18)}一键安睡</button></div>`;
 $('#content').innerHTML=screen==='live'?live():!a?`<div class="panel empty"><h2>${loading?'正在分析本机睡眠记录…':data.failed?'无法读取电源日志':'还没有完整的熄屏记录'}</h2>${loading?'首次读取可能需要几秒钟。':'亮屏后刷新重试。仅统计能配对的熄屏和亮屏记录。'}</div>`:screen==='trend'?trend():report(a);
 if(a&&screen==='report'&&needs(a)&&!idxs[a.start]&&pending!==a.start)scan(a);
}
function needs(a){return a.wakes.some(e=>/wifibt|airport|wlan|bluetooth|wi-fi/i.test(e.raw))}
function scan(a,force=false){pending=a.start;delete idxs[a.start];$('#analysis').innerHTML=analysis(a);post('radio',{start:a.start,end:a.end,force})}
function power(a){
 let p=a.power;if(!p.length)return '缺少电量采样';
 let types=new Set(p.map(x=>x[0]));
 return (types.size>1?'供电切换':p[0][0]==='AC'?'接入电源':'电池供电')+' · '+p[0][1]+'%'+(p.length>1?' → '+p.at(-1)[1]+'%':'')
}
function report(a){
 let sub=a.first?`首次入睡 ${stamp(a.first)}　·　熄屏 ${span(a.total)}`:`熄屏 ${span(a.total)}　·　未检测到系统睡眠`;
 let stats=[['clock','入睡等待',a.first?span(a.wait):'未入睡'],['wake','后台唤醒',a.count+' 次'],['pulse','后台清醒',span(a.dark)],['moon','最长连续睡眠',span(a.longest)]];
 let names={wait:'入睡等待',sleep:'系统睡眠',dark:'后台唤醒',full:'完全唤醒'};
 return `<div class="hero">${landscape()}<div class="top"><div class="ring"><svg width="128" height="128" viewBox="0 0 128 128"><circle cx="64" cy="64" r="57" stroke="#ffffff28" stroke-width="9" fill="none"/><circle cx="64" cy="64" r="57" stroke="#c5bbff" stroke-width="9" fill="none" stroke-linecap="round" stroke-dasharray="${3.5814*a.eff} 359" transform="rotate(-90 64 64)"/></svg><div><strong>${a.eff.toFixed(1)}<em>%</em></strong><small>睡眠效率</small></div></div>
 <div><div class="row">实际睡眠 <span class="tag">${status(a)}</span></div><div class="big">${span(a.sleep).replace(/([^\d ]+)/g,'<span>$1</span>')}</div><small>${sub}</small></div></div>
 <div class="stats">${stats.map(([i,l,v])=>`<div><small>${icon(i,15)}${l}</small><b>${v}</b></div>`).join('')}</div></div>
 <section class="panel"><div class="space"><h2>睡眠时间线</h2><div class="legend">${Object.entries(names).filter(([k])=>a.segs.some(e=>e.kind===k)).map(([k,n])=>`<span>${dot('var(--'+k+')')}${n}</span>`).join('')}</div></div>
 <div class="chart"><div class="track">${a.segs.map(e=>`<div class="bar" style="background:var(--${e.kind});left:${(e.t-a.start)*100/a.total}%;width:${100*e.len/a.total}%;top:${({sleep:49,dark:14,wait:5,full:5})[e.kind]}px;height:${e.kind==='sleep'?35:29}px" data-tip="${stamp(e.t)} – ${stamp(e.t+e.len)}　${names[e.kind]} · ${span(e.len)}"></div>`).join('')}</div><div class="ticks">${Array.from({length:6},(_,i)=>`<span>${stamp(a.start+Math.round(i*a.total/5),a.total<600)}</span>`).join('')}</div></div>
 <div class="meta space"><span>${icon('monitor',15)}　中途完全唤醒 ${a.full} 次　·　结束时${a.final?'可能为'+reason(a.final).title:'检测到亮屏'}</span><span>${icon('bolt',14)} ${power(a)}</span></div></section>
 <div id="analysis">${analysis(a)}</div>
 <div class="space muted" style="margin-top:13px"><span>根据 macOS 电源事件估算 · 悬停时间线查看分段</span><button class="link" onclick="about()">计算说明</button></div>`
}
function analysis(a){
 const g=groups(a,idxs[a.start]), sorted=[...a.wakes].sort((x,y)=>y.len-x.len),worst=sorted[0];
 let waiting=needs(a)&&!idxs[a.start];
 let blocks=a.blocks.map(b=>{
 let note=/bluetooth/i.test(b.name)?'蓝牙连接或扫描可能延迟自动睡眠。可先断开闲置设备。':/audio/i.test(b.name)?'音频服务可能保持系统清醒。可暂停音频或退出会议应用后再试。':/storage|disk/i.test(b.name)?'存储服务可能正在工作。先等待备份或传输结束，再安全推出外置盘。':'此进程曾请求保持清醒。可保存工作、退出相关应用后复测。';
 return `<details id="b${a.blocks.indexOf(b)}"><summary>${dot('#9b90dc')}<b class="grow">${esc(b.name)}</b><span class="muted">单条最长重叠 ${span(b.overlap)}</span></summary><p class="explain">${note} 记录仅说明请求时间重叠，不能单独认定因果。</p><div class="raw">${esc(b.raw)}</div></details>`
 }).join('');
 let delay=a.blocks.length>0||a.wait>=60||!a.first||a.failures.length;
 return (delay?`<section class="panel"><h2>${a.first?'入睡等待分析':'熄屏期间未见入睡记录'}</h2><div class="notice">${a.first?'等待 '+span(a.wait)+' 后进入系统睡眠。':'熄屏本身不能证明系统睡眠。'} ${blocks?'以下进程在等待期间有阻止睡眠的请求。':'没有找到持续至少 10 秒的相关请求，可检查是否只执行了锁屏，或系统日志是否完整。'}</div>${blocks}${a.failures.map(f=>`<div class="raw">睡眠异常　${esc(f.raw)}</div>`).join('')}</section>`:'')+
 `<section class="panel"><div class="space"><div class="row"><h2>唤醒分析</h2><span class="tag">${a.wakes.length} 次</span></div><div class="row muted">${waiting?`${icon('refresh',14,'spinner')} 正在核对无线驱动…`:needs(a)?`${errors[a.start]?'驱动日志不可用':Object.keys(idxs[a.start]).length?'已核对无线日志':'未匹配到驱动日志'}<button class="link" onclick="scan(selected,true)">重查</button>`:''}${g.length?'<button class="link" onclick="fold(this)">全部展开</button>':''}</div></div>
 ${!g.length?`<p class="muted" style="margin-top:10px">${a.first?'没有检测到中途唤醒。':'未记录到唤醒，无法据此判断睡眠质量。'}</p>`:`
 <div class="summary">${g.map(x=>`<span data-tip="${x.title} · ${x.items.length} 次" style="width:${100*x.items.length/a.wakes.length}%;background:${x.color}"></span>`).join('')}</div>
 <div class="muted">最常见的线索为「${g[0].title}」，占 ${Math.round(g[0].items.length/a.wakes.length*100)}%。${worst.len>=60?`最长一次在 ${stamp(worst.t)}，持续 ${span(worst.len)}。`:''}</div>
 ${g.map(x=>`<details class="group" id="${x.key}"><summary>${dot(x.color)}<b>${x.title}</b><span class="tag">${x.items.length} 次</span><span class="muted grow">${x.kind==='full'?'完全唤醒':'后台唤醒'}</span><span class="muted">累计 ${span(x.duration)}</span></summary>
 <div class="explain">${x.note}</div>${x.items.map(e=>`<div class="item"><div class="space"><b>${stamp(e.t)} – ${stamp(e.t+e.len)}　${span(e.len)}</b><span class="muted">${e.cause.title} · ${e.cause.level}</span></div>
 <div class="raw">${esc(e.raw)}${e.cause.sig?'<br>'+esc(e.cause.sig):''}</div></div>`).join('')}</details>`).join('')}`}
 ${a.final?`<details id="end"><summary>${icon('wake',15)}<span class="grow">结束唤醒 · ${reason(a.final).title}</span><small>单独列出</small></summary><div class="explain">${reason(a.final).note}</div><div class="raw">${esc(a.final.raw)}</div></details>`:''}</section>`
}
function fold(b){const open=!!document.querySelector('#analysis details:not([open])');document.querySelectorAll('#analysis details').forEach(x=>x.open=open);b.textContent=open?'全部收起':'全部展开'}
function trend(){
 let sum=k=>sessions.reduce((x,a)=>x+a[k],0),s=sessions;
 return `<section class="panel"><div class="tiles"><div>累计系统睡眠<b>${span(sum('sleep'))}</b></div><div>总体睡眠效率<b>${(100*sum('sleep')/sum('total')).toFixed(1)}%</b></div><div>后台唤醒<b>${sum('count')} 次</b></div></div></section>
 <section class="panel"><div class="space"><h2>每段睡眠效率</h2><span class="muted">从早到晚 · 点选柱形查看报告</span></div>
 <div class="trend">${[...s].reverse().map(a=>`<button data-tip="${short(a.start)} ${stamp(a.start)} · ${a.eff.toFixed(1)}%" style="height:${Math.max(2,a.eff)}%;${a.eff<60?'background:#ee9482':''}" onclick="show('report',${a.start})"></button>`).join('')}</div><div class="space muted"><span>${day(s.at(-1).start)}</span><span>${day(s[0].end)}</span></div></section>
 <section class="panel"><h2>记录对比</h2><div class="tr muted"><span>熄屏时间</span><span>实际睡眠</span><span>入睡等待</span><span>后台唤醒</span><span>效率</span></div>${s.map(a=>`<button class="tr" onclick="show('report',${a.start})"><span>${short(a.start)}　${stamp(a.start)}</span><span>${span(a.sleep)}</span><span>${a.first?span(a.wait):'未入睡'}</span><span>${a.count} 次</span><span>${a.eff.toFixed(1)}%</span></button>`).join('')}</section>`
}
function live(){
 let s=data.live||'',items=s.split('\n').filter(l=>l.includes('pid ')&&/PreventUserIdleSystemSleep|PreventSystemSleep\b|NoIdleSleepAssertion/.test(l)&&!l.includes('Prevent sleep while display is on'));
 return `<section class="panel"><div class="space"><h2>正在请求保持清醒</h2><button class="link" onclick="post('load')">立即检查</button></div><p class="muted">已排除亮屏期间系统自身的常规请求。请求可能推迟自动入睡，主动睡眠仍可能成功。</p>
 ${items.map((l,i)=>`<details><summary>${dot('#f2a16a')}<b class="grow">${esc(l.match(/\((.*?)\)/)?.[1]||'系统进程')}</b>${esc(l.match(/\d+:\d+:\d+/)?.[0]||'')}</summary><div class="raw">${esc(l)}</div></details>`).join('')||`<div class="explain">${s?'未检测到其他保持清醒请求。':'暂时无法读取。'}</div>`}</section>
 ${[['供电状态',data.battery],['计划唤醒与电源任务',data.sched],['系统请求与外设详情',s]].map(([k,v])=>`<section class="panel"><h2>${k}</h2><pre>${esc(v||'无可用记录')}</pre></section>`).join('')}`
}
function dialog(title,body){
 let d=$('dialog');d.innerHTML=`<div class="space"><h2>${title}</h2><button aria-label="关闭" onclick="this.closest('dialog').close()">${icon('close')}</button></div>${body}`;if(!d.open)d.showModal()
}
function about(){
 dialog('安睡 · 计算说明',`<p>自动读取本机 pmset 保留的完整熄屏到亮屏区间。相距 4 秒内的结束唤醒视作同一次亮屏，优先使用稍后的唤醒时间。过滤了 ${skipped} 段不足 10 秒且无入睡或失败记录的闪屏。缺失边界、系统重启、时间调整或日志清理都可能造成误差。</p>
 <p>实际睡眠为进入 Sleep 到下一次唤醒之间的累计时间。效率为实际睡眠除以整个熄屏区间。DarkWake 代表后台运行，完全唤醒单独计数。电量取首尾可用采样，接电时不能推算功耗。</p>
 <p>效率低于 60% 和 85% 分级提示。后台唤醒至少 5 次且每小时超过 12 次会提示频繁。均为本应用的观察阈值。系统定时维护可能正常。</p>
 <p>无线线索来自本机统一日志，匹配事件前 1 秒至后 2 秒的驱动和蓝牙标记。无法证明某个应用或设备直接造成唤醒。阻止睡眠请求按进程展示最长单条重叠。</p>
 <p>仅在本机分析。亮屏后刷新，窗口处于前台时每 3 分钟更新。退出后系统继续记录。应用只保存待恢复的电源项，历史取决于系统保留时长。导出含时间和事件原文，分享前请检查隐私。</p>`)
}
function plan(profile){
 let {values:v,saved}=data.settings,a=selected,g=a?groups(a,idxs[a.start]):[];
 let ac=Object.keys(v).some(k=>k.startsWith('c.')),bat=Object.keys(v).some(k=>k.startsWith('b.'));
 profile=profile||(ac&&(!bat||!data.battery?.includes("from 'Battery Power'"))?'c':'b');
 let has=k=>g.some(x=>k.includes(x.id)),tcp=has(['tcp']),net=has(['ip','net']),maint=g.some(x=>x.id==='timer'&&x.items.length>=3),bt=has(['bt','mixed'])||a?.blocks.some(x=>x.name==='bluetoothd');
 let choices=[['womp','关闭网络访问唤醒','可能影响局域网共享和远程唤醒。未必能抑制 TCP 保活。',net],['powernap','关闭 Power Nap','可能延后邮件、备份或同步。仍可能有定时维护。',maint],['tcpkeepalive','关闭睡眠时 TCP 保活','可能影响「查找」、消息推送和网络连接。请权衡后手动选择。',tcp]];
 dialog('一键安睡',`<p>${a?short(a.start)+' '+stamp(a.start)+' · '+(g.length?g.slice(0,3).map(x=>x.title+' '+x.items.length+' 次').join('，'):'无中途唤醒'): '尚无睡眠记录'}。${a&&needs(a)&&!idxs[a.start]?'无线日志仍在核对，当前建议仅参考电源日志。':''}${tcp?'建议先退出代理或 VPN 做对照。':''}${bt?'建议断开闲置蓝牙设备。':''}</p>
 <div class="row"><button class="link" onclick="post('bluetooth')">蓝牙设置 ↗</button><button class="link" onclick="post('network')">网络设置 ↗</button></div>
 <div class="space" style="margin-top:10px"><b>选择要调整的项目</b><select onchange="plan(this.value)">${ac?`<option value="c" ${profile==='c'?'selected':''}>接入电源</option>`:''}${bat?`<option value="b" ${profile==='b'?'selected':''}>使用电池</option>`:''}</select></div>
 ${choices.map(([k,t,n,recommend])=>{
 let f=profile+'.'+k,on=v[f]===1;
 return `<label><input type="checkbox" value="${f}" ${!on?'disabled':recommend&&k!=='tcpkeepalive'?'checked':''}><div>${t} ${!on?`<small style="display:inline">${v[f]===0?'已关闭':'不可用'}</small>`:recommend?'<span class="tag">相关线索</span>':''}<small>${n}</small></div></label>`}).join('')}
 <label><input id="now" type="checkbox" checked><div>立即让 Mac 睡眠<small>取消上方全部勾选可只发送睡眠请求。</small></div></label>
 <p>电源调整需管理员授权，持续生效直至恢复。只能减少部分唤醒，无法阻止全部系统活动。</p>
 <div class="actions">${saved.length?`<button class="link" onclick="post('restore')">恢复全部原值 (${saved.length})</button>`:''}<button class="outline" onclick="this.closest('dialog').close()">取消</button><button class="primary" id="go">确认方案</button></div>`);
 $('dialog').onchange=()=>{if($('#go'))$('#go').textContent='确认方案'};
 $('#go').onclick=()=>{
 let fields=[...document.querySelectorAll('dialog input:checked:not(#now)')].map(x=>x.value),sleep=$('#now').checked;
 if(!fields.length&&!sleep){$('#go').textContent='请先选择项目';return}
 post('apply',{fields,sleep})
 };
}
function exportFile(){post('export',{html:exportHTML()})}
function exportHTML(){
 let root=$('#content').cloneNode(true);
 root.querySelectorAll('button').forEach(b=>b.remove());root.querySelectorAll('details').forEach(d=>d.open=d.querySelectorAll('.item').length<=3);root.lastElementChild.remove();
 root.querySelectorAll('.spinner').forEach(x=>x.parentElement.textContent='导出时尚未完成无线日志核对');

 return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>安睡 · ${dateLine(selected)}</title><style>${$('style').textContent}body{padding:28px;max-width:1150px;min-width:760px;margin:auto}</style><h1>安睡 · 睡眠报告</h1><p style="margin:6px 0 18px">${dateLine(selected)}</p>${root.innerHTML}<p class="muted" style="margin-top:15px">实际睡眠 ÷ 熄屏区间 = 睡眠效率。无线线索为同时段日志推断，无法证明具体应用或设备是触发源。生成于 ${new Date().toLocaleString('zh-CN')}。</p>`
}
document.addEventListener('mousemove',e=>{
 let t=e.target.closest('[data-tip]'),tip=$('#tip');tip.hidden=!t;
 if(t){tip.textContent=t.dataset.tip;tip.style.left=Math.min(e.clientX+12,window.innerWidth-tip.offsetWidth-12)+'px';tip.style.top=(e.clientY>window.innerHeight-70?e.clientY-50:e.clientY+15)+'px'}
});
document.addEventListener('scroll',()=>$('#tip').hidden=true);
render();post('load')
