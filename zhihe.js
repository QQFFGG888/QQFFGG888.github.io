/* 知禾 Copilot：洞察 / 方案 / 协调 三个 Agent，会话管理，多模态输入 */
const modes=['洞察','方案','协调'];
const MODE_INFO={'洞察':'提取条件与证据','方案':'接续洞察写 PoC','协调':'评估新记录影响'};
const pending=new Set(), drafts=new Map();
let drawerOpen=false, toastTimer;

const svg=(p,w=16)=>'<svg width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
const ICONS={
 洞察:'<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.6"/>',
 方案:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
 协调:'<circle cx="6" cy="5" r="2.2"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="12" r="2.2"/><path d="M6 7.2v9.6M8.4 5H12a4 4 0 0 1 4 4v.8M8.4 19H12a4 4 0 0 0 4-4v-.8"/>',
 impact:'<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
 extract:'<path d="M4 5h16l-6 7.2V19l-4 2v-8.8L4 5Z"/>',
 poc:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
 blockers:'<path d="M6 21V4M6 4h11l-2.2 4 2.2 4H6"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
 image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m21 16-5-5-8 9"/>',
 file:'<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>',
 camera:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.2"/>',
 link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
 x:'<path d="M6 6l12 12M18 6 6 18"/>'
};

const PRESETS=[
 {icon:'impact',agent:'协调',title:'影响分析',desc:'客户补充了新记录，看哪些结论要重看、哪些可沿用',q:()=>'客户刚补充了一条新记录。请对照 '+state.id+'「'+current().name+'」当前的阻碍和已派任务，按需重看、可沿用、请同事确认三类分析影响，并列出可派单动作。'},
 {icon:'extract',agent:'洞察',title:'提取条件',desc:'客户在意的条件、证据来源和还没回答的问题',q:()=>'请从 '+state.id+' 的沟通记录里提取客户在意的条件和尚未回答的问题，重点围绕「'+focusTitle()+'」。'},
 {icon:'poc',agent:'方案',title:'PoC 大纲',desc:'接续当前阻碍，生成下次客户演示的路径和验收条件',q:()=>'请接续阻碍「'+focusTitle()+'」，为 '+state.id+' 写一份下次客户演示的 PoC 大纲，包含目标、路径、验收条件和待确认事项。'},
 {icon:'blockers',agent:'协调',title:'阻碍汇总',desc:'汇总当前阻碍卡点，形成待确认事项与可派单动作',q:()=>'请汇总 '+state.id+'「'+current().name+'」当前的阻碍卡点，按需要请同事确认的事项和可派单动作整理出来。'}
];

function uid(){return crypto.randomUUID?crypto.randomUUID():'t-'+Date.now()+'-'+Math.random().toString(36).slice(2)}
function short(s,n){s=String(s??'');return s.length>n?s.slice(0,n)+'…':s}
function mkThread(a){return {id:uid(),title:'新会话',agent:a,turns:[],at:Date.now()}}
function addThread(b,a){b.threads=b.threads.filter(t=>t.turns.length);const nt=mkThread(a);b.threads.unshift(nt);b.current=nt.id;return nt}
function focusTitle(){return state.id==='OPP-101'?issues[book().pick].title:risk[ops.indexOf(current())]}

function thread(b){
 if(!Array.isArray(b.threads))b.threads=[];
 if(!b.threads.length&&Array.isArray(b.chat)&&b.chat.length){b.threads.push({id:uid(),title:'商机沟通',agent:'洞察',at:Date.parse(b.chat[0].time||'')||0,turns:b.chat});b.current=b.threads[0].id}
 delete b.chat;
 if(!b.threads.length){const t=mkThread(modes[agent]||'洞察');b.threads=[t];b.current=t.id}
 for(const t of b.threads){
  if(!Array.isArray(t.turns))t.turns=[];
  if(!modes.includes(t.agent))t.agent=modes.includes(t.turns[0]?.mode)?t.turns[0].mode:'洞察';
  if(!t.at)t.at=t.turns.length?Date.parse(t.turns[0].time||'')||0:0;
 }
 let t=b.threads.find(x=>x.id===b.current);
 if(!t){t=b.threads[0];b.current=t.id}
 return t;
}

function toast(msg){const el=document.getElementById('toast');if(!el)return;el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2400)}

/* ---------- 会话与 Agent ---------- */
function setAgent(i){
 if(!modes[i])return;
 const b=book(),t=thread(b);
 agent=i;drawerOpen=false;
 if(t.agent===modes[i])return;
 if(!t.turns.length){t.agent=modes[i];t.draft='';drafts.delete(t.id);return}
 addThread(b,modes[i]);
}
function switchAgent(i){setAgent(i);paintChat()}
function newThread(){
 const b=book(),t=thread(b);
 if(!t.turns.length){drawerOpen=false;toggleHistory(false);focusInput();return}
 addThread(b,modes[agent]);drawerOpen=false;paintChat();focusInput();
}
function toggleHistory(open){
 drawerOpen=open===undefined?!drawerOpen:!!open;
 const d=document.getElementById('drawer');if(d)d.classList.toggle('open',drawerOpen);
}
function openThread(id){const b=book();if(!b.threads.some(x=>x.id===id))return;b.current=id;drawerOpen=false;paintChat()}
function delThread(ev,id){
 ev.stopPropagation();const b=book(),i=b.threads.findIndex(x=>x.id===id);if(i<0)return;
 const [gone]=b.threads.splice(i,1);
 if(b.current===id){
  const next=b.threads.find(x=>x.agent===gone.agent)||b.threads[0];
  if(next)b.current=next.id;else addThread(b,gone.agent);
 }
 toast('已删除会话「'+short(gone.title,10)+'」');persist();paintChat();
}
function toggleChat(open){state.chat=!!open;document.querySelector('main').classList.toggle('chat-off',!open);persist();if(open){paintChat();focusInput()}}

/* ---------- 渲染 ---------- */
function chatHead(){
 const o=current();
 return '<div class="chead"><img src="知禾.svg" alt=""><div class="cn"><b>知禾 · AI Copilot</b><small>'+esc(state.id)+' · '+esc(account(o))+'</small></div><div class="cbtns"><button type="button" onclick="newThread()" title="新建会话">新建</button><button type="button" onclick="toggleHistory()" title="历史会话">历史</button><button type="button" onclick="toggleChat(false)" title="收起 Copilot">收起</button></div></div>';
}
function capsHtml(){
 return '<div class="capwrap"><div class="caps" role="tablist" aria-label="切换 Agent">'+modes.map((m,i)=>'<button type="button" role="tab" aria-selected="'+(i===agent)+'" class="'+(i===agent?'on':'')+'" title="'+m+' Agent · '+MODE_INFO[m]+'" onclick="switchAgent('+i+')">'+svg(ICONS[m],15)+m+'</button>').join('')+'</div></div>';
}
function welcomeHtml(){
 return '<div class="welcome"><div class="wava"><img src="知禾.svg" width="36" alt=""></div><b>你好，'+esc(me())+'</b><p>我是知禾，已接入 '+esc(state.id)+' · '+esc(account(current()))+' 的沟通记录。点一张卡片，或直接问我。</p><div class="presets">'+PRESETS.map((p,i)=>'<button type="button" class="preset" onclick="preset('+i+')"><i class="pic">'+svg(ICONS[p.icon],16)+'</i><b>'+p.title+'</b><span class="pd">'+p.desc+'</span><em>'+p.agent+' Agent</em></button>').join('')+'</div></div>';
}
function provHint(r){
 if(r.mode==='方案')return r.focus?'接续阻碍「'+short(r.focus,14)+'」':'接续洞察生成';
 if(r.mode==='协调')return r.usedNotes?'对照 '+r.usedNotes+' 条补充记录':'影响复核';
 return r.focus?'聚焦「'+short(r.focus,14)+'」':'证据洞察';
}
function attChipSent(x){
 if(x.kind==='link')return '<a class="bchip" href="'+esc(x.url)+'" target="_blank" rel="noopener" title="'+esc(x.url)+'">'+svg(ICONS.link,12)+'<span>'+esc(short(x.url.replace(/^https?:\/\//,''),30))+'</span></a>';
 return '<span class="bchip" title="'+esc(x.name)+'">'+svg(ICONS[x.kind==='image'?'image':'file'],12)+'<span>'+esc(short(x.name,18))+'</span></span>';
}
function competitorHtml(comp){
 if(!comp)return '';
 const obs=comp.observed||[],ver=comp.verified||[];
 if(!obs.length&&!ver.length)return '';
 let h='<div class="comp"><div class="ch"><b>竞品对照</b><small>客户观察与独立核实分开列示</small></div>';
 if(obs.length)h+='<div class="crow"><span class="clabel cobs">客户观察</span><div class="ctext">'+obs.map(o=>'<p>'+esc(o.text)+' '+refs([o.ref])+'</p>').join('')+'</div></div>';
 h+='<div class="crow"><span class="clabel cver">独立核实</span><div class="ctext">'+(ver.length?ver.map(v=>'<p>'+esc(v.fact)+'<span class="src">'+esc(v.source)+' · '+esc(v.checked_at)+' 核实 · <a href="'+esc(v.url)+'" target="_blank" rel="noopener">查看来源 ↗</a></span></p>').join(''):'<p>没有可引用的公开资料，先按客户说法记录，不作为已核实事实。</p>')+'</div></div></div>';
 return h;
}
function turnHtml(r,i){
 const mode=modes.includes(r.mode)?r.mode:'洞察',a=r.analysis,atts=r.atts||[];
 let h='<div class="bubble"><span class="btext">'+esc(r.question)+'</span>';
 if(atts.length)h+='<div class="batt">'+atts.map(attChipSent).join('')+'</div>';
 h+='</div>';
 if(r.error)return h+'<div class="rerr">'+esc(r.error)+'</div>';
 if(!r.reply)return h;
 h+='<div class="reply"><div class="rhead"><span class="agtag ag-'+mode+'">'+mode+'</span><b>知禾</b><small>'+esc(provHint(r))+'</small></div>';
 h+='<div class="rmsg">'+esc(r.reply.message)+'</div>';
 const rs=(a?.refs||[]).filter(x=>x!=='PHOTO');
 if(rs.length){let row=refs(rs.slice(0,6));if(rs.length>6)row+='<button type="button" class="link more" onclick="this.nextElementSibling.hidden=false;this.remove()">+'+(rs.length-6)+' 条</button><span class="refs-rest" hidden>'+refs(rs.slice(6))+'</span>';h+='<div class="refs"><small>引用</small>'+row+'</div>'} 
 if(a)h+='<details><summary>判断与未回答问题</summary><p><b>判断</b>　'+esc(a.finding)+'</p><p><b>未回答</b>　'+esc(a.unknown)+'</p></details>';
 h+=competitorHtml(a?.competitor);
 h+='<div class="racts"><button type="button" onclick="turnTask('+i+')">转为任务</button>'+(mode==='方案'?'<button type="button" onclick="go(2,\''+state.id+'\',2)">查看方案工作区</button>':'')+'</div></div>';
 return h;
}
function feedHtml(t){
 if(!t.turns.length)return welcomeHtml();
 return t.turns.map(turnHtml).join('')+(pending.has(t.id)?'<div class="typing"><img src="知禾.svg" alt="">知禾正在核对资料<span>•••</span></div>':'');
}
function bottomHtml(t){
 const atts=drafts.get(t.id)||[],m=modes[agent]||'洞察';
 return '<div id="bottom">'
 +(atts.length?'<div class="attbar">'+atts.map((a,i)=>'<span class="chip">'+svg(ICONS[a.kind==='link'?'link':a.kind==='image'?'image':'file'],13)+'<span class="cnm">'+esc(a.kind==='link'?a.url.replace(/^https?:\/\//,''):a.name)+'</span><button type="button" onclick="removeAtt('+i+')" aria-label="移除附件" title="移除">×</button></span>').join('')+'</div>':'')
 +'<form id="compose" autocomplete="off">'
 +'<textarea id="msg" rows="1" maxlength="1800" placeholder="问知禾任何关于这笔商机的问题…" aria-label="输入问题">'+esc(t.draft||'')+'</textarea>'
 +'<div class="cbar"><button type="button" class="tbtn" id="plusBtn" title="添加附件" aria-label="添加附件" aria-expanded="false">'+svg(ICONS.plus,17)+'</button>'
 +'<span class="aind" id="agentInd" title="'+m+' Agent · '+MODE_INFO[m]+'"><i></i>'+m+' Agent · '+MODE_INFO[m]+'</span><span class="spacer"></span>'
 +'<button type="button" class="tbtn" id="micBtn" title="语音输入" aria-label="语音输入">'+svg(ICONS.mic,16)+'</button>'
 +'<button type="submit" class="send" id="sendBtn"'+(pending.has(t.id)?' disabled':'')+'>'+(pending.has(t.id)?'思考中':'发送')+'</button></div>'
 +'<div id="plusMenu" class="plusmenu" hidden>'
 +'<button type="button" class="pm-item" onclick="pickAtt(\'img\')"><span class="pic">'+svg(ICONS.image,16)+'</span><span><b>图片</b><small>PNG / JPG / WebP，可多选</small></span></button>'
 +'<button type="button" class="pm-item" onclick="pickAtt(\'doc\')"><span class="pic">'+svg(ICONS.file,16)+'</span><span><b>文件（PDF·文档）</b><small>PDF / Word / TXT / MD / CSV</small></span></button>'
 +'<button type="button" class="pm-item" onclick="pickAtt(\'cam\')"><span class="pic">'+svg(ICONS.camera,16)+'</span><span><b>拍照</b><small>用相机拍摄白板或纸质材料</small></span></button>'
 +'<button type="button" class="pm-item" onclick="openLinkBox()"><span class="pic">'+svg(ICONS.link,16)+'</span><span><b>链接</b><small>附上网页或文档链接</small></span></button>'
 +'<div class="pmlink" id="pmLink" hidden><input id="linkInput" type="url" placeholder="粘贴 https:// 链接" aria-label="链接地址"><button type="button" onclick="addLink()">添加</button></div></div>'
 +'<input type="file" id="fileImg" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>'
 +'<input type="file" id="fileDoc" accept=".pdf,.doc,.docx,.txt,.md,.csv,.json,application/pdf" multiple hidden>'
 +'<input type="file" id="fileCam" accept="image/*" capture="environment" hidden>'
 +'</form></div>';
}
function fmtTime(at){if(!at)return '';const d=new Date(at);if(d.toDateString()===new Date().toDateString())return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');return (d.getMonth()+1)+'/'+d.getDate()}
function drawerHtml(b,t){
 const list=b.threads.filter(x=>x.turns.length).sort((a,c)=>(c.at||0)-(a.at||0)),today=new Date().toDateString();
 const isToday=x=>x.at&&new Date(x.at).toDateString()===today;
 const row=x=>'<div class="hrow'+(x.id===t.id?' on':'')+'" role="button" tabindex="0" onclick="openThread(\''+x.id+'\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();openThread(\''+x.id+'\')}"><span class="hag ag-'+x.agent+'">'+x.agent+'</span><b>'+esc(x.title)+'</b><em>'+fmtTime(x.at)+'</em><button type="button" class="del" title="删除会话" aria-label="删除会话" onclick="delThread(event,\''+x.id+'\')">'+svg(ICONS.x,13)+'</button></div>';
 const grp=(name,rows)=>rows.length?'<small class="dgroup">'+name+'</small>'+rows.map(row).join(''):'';
 const td=list.filter(isToday),older=list.filter(x=>!isToday(x));
 return '<div id="drawer" class="drawer'+(drawerOpen?' open':'')+'" aria-label="历史会话"><div class="dhead"><b>历史会话</b><button type="button" class="tbtn" onclick="toggleHistory(false)" aria-label="关闭历史">'+svg(ICONS.x,15)+'</button></div><div class="dbody">'+(list.length?grp('今天',td)+grp('更早',older):'<p class="dempty">还没有会话记录</p>')+'</div></div>';
}

function paintChat(){
 const b=book(),t=thread(b);
 if(modes.includes(t.agent))agent=modes.indexOf(t.agent);
 document.querySelector('main').classList.toggle('chat-off',state.chat===false);
 chat.innerHTML=chatHead()+capsHtml()+'<div id="feed">'+feedHtml(t)+'</div>'+bottomHtml(t)+drawerHtml(b,t);
 bindChat(t);
 if(feed)feed.scrollTop=feed.scrollHeight;
 const m=document.getElementById('msg');if(m&&m.value)autoGrow(m);
}

/* ---------- 输入区 ---------- */
function autoGrow(el){el.style.height='auto';el.style.height=Math.min(el.scrollHeight,140)+'px'}
function focusInput(){const m=document.getElementById('msg');if(!m)return;m.focus();try{m.setSelectionRange(m.value.length,m.value.length)}catch(e){}autoGrow(m)}

function bindChat(t){
 const m=document.getElementById('msg');
 if(m){
  m.oninput=()=>{t.draft=m.value;autoGrow(m)};
  m.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();const f=document.getElementById('compose');if(f)f.requestSubmit?f.requestSubmit():f.dispatchEvent(new Event('submit',{cancelable:true}))}};
  autoGrow(m);
 }
 const c=document.getElementById('compose');if(c)c.onsubmit=sendMessage;
 const pb=document.getElementById('plusBtn'),pm=document.getElementById('plusMenu');
 if(pb&&pm)pb.onclick=e=>{e.stopPropagation();pm.hidden=!pm.hidden;pb.setAttribute('aria-expanded',String(!pm.hidden))};
 const mi=document.getElementById('fileImg');if(mi)mi.onchange=()=>{const fs=Array.from(mi.files);mi.value='';handleFiles(fs,'image')};
 const md=document.getElementById('fileDoc');if(md)md.onchange=()=>{const fs=Array.from(md.files);md.value='';handleFiles(fs,'file')};
 const mc=document.getElementById('fileCam');if(mc)mc.onchange=()=>{const fs=Array.from(mc.files);mc.value='';handleFiles(fs,'image')};
 const ml=document.getElementById('linkInput');if(ml)ml.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();addLink()}};
 const mic=document.getElementById('micBtn');if(mic)mic.onclick=()=>toast('语音输入即将上线，先用文字告诉我吧');
}
function pickAtt(kind){
 const el=document.getElementById(kind==='img'?'fileImg':kind==='doc'?'fileDoc':'fileCam');
 const pm=document.getElementById('plusMenu');if(pm)pm.hidden=true;const pb=document.getElementById('plusBtn');if(pb)pb.setAttribute('aria-expanded','false');
 if(el)el.click();
}
function openLinkBox(){const box=document.getElementById('pmLink');if(!box)return;box.hidden=false;const i=document.getElementById('linkInput');if(i)i.focus()}
function addLink(){
 const i=document.getElementById('linkInput');if(!i)return;
 let v=i.value.trim();if(!v)return;
 if(!/^https?:\/\//i.test(v))v='https://'+v;
 let ok=false;try{const u=new URL(v);ok=/^https?:$/.test(u.protocol)&&u.hostname.includes('.');if(ok)v=u.href}catch(e){}
 if(!ok){toast('请输入有效的链接地址');return}
 const t=thread(book()),cur=drafts.get(t.id)||[];
 if(cur.length>=5){toast('最多添加 5 个附件');return}
 if(cur.some(a=>a.kind==='link'&&a.url===v)){toast('这个链接已在附件里');return}
 cur.push({kind:'link',name:v.replace(/^https?:\/\//,''),url:v});drafts.set(t.id,cur);paintChat();focusInput();
}
function readFile(f,as){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);if(as==='text')r.readAsText(f);else r.readAsDataURL(f)})}
async function handleFiles(files,kind){
 const t=thread(book()),cur=drafts.get(t.id)||[];
 for(const f of Array.from(files||[])){
  if(cur.length>=5){toast('最多添加 5 个附件');break}
  if(kind==='image'){
   if(!/^image\/(png|jpeg|webp|gif)$/.test(f.type)){toast('支持 PNG / JPG / WebP / GIF 图片');continue}
   if(f.size>1.9*1024*1024){toast('图片「'+short(f.name,12)+'」超过 1.9 MB');continue}
   if(cur.filter(a=>a.kind==='image').length>=3){toast('一次最多上传 3 张图片');continue}
   const dataUrl=await readFile(f,'dataURL');
   cur.push({kind:'image',name:f.name||'图片',mime:f.type,size:f.size,dataUrl});
  }else{
   const isText=/\.(txt|md|markdown|csv|json|log)$/i.test(f.name)||(f.type||'').startsWith('text/');
   const isDoc=/\.(pdf|docx?)$/i.test(f.name)||f.type==='application/pdf'||f.type==='application/msword'||f.type==='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
   if(isText){
    if(f.size>2*1024*1024){toast('文本文件「'+short(f.name,12)+'」超过 2 MB');continue}
    const text=(await readFile(f,'text')).slice(0,4000);
    cur.push({kind:'file',name:f.name,mime:f.type||'text/plain',size:f.size,text});
   }else if(isDoc){
    if(f.size>10*1024*1024){toast('文档「'+short(f.name,12)+'」超过 10 MB');continue}
    cur.push({kind:'file',name:f.name,mime:f.type||'',size:f.size,text:''});
   }else{toast('支持 PDF、Word 或 TXT / MD / CSV 文件');continue}
  }
  drafts.set(t.id,cur);
 }
 paintChat();focusInput();
}
function removeAtt(i){const t=thread(book()),cur=drafts.get(t.id)||[];cur.splice(i,1);if(cur.length)drafts.set(t.id,cur);else drafts.delete(t.id);paintChat();focusInput()}
function preset(i){
 const p=PRESETS[i];if(!p)return;
 switchAgent(modes.indexOf(p.agent));
 const t=thread(book());t.draft=p.q();paintChat();focusInput();
}
function openAgentAsk(i,text){switchAgent(i);const t=thread(book());t.draft=text;paintChat();focusInput()}
function turnTask(i){const r=thread(book()).turns[i];if(r&&r.reply)taskForm(r.reply.action,r.reply.owner);else toast('还没有可派单的建议')}

async function sendMessage(e){
 e.preventDefault();
 const b=book(),t=thread(b),k=state.id;
 if(pending.has(t.id))return;
 const cur=(drafts.get(t.id)||[]).slice();
 const input=document.getElementById('msg');
 const q=(input?input.value:'').trim()||(cur.length?'请查看我上传的附件，结合这笔商机给出判断。':'');
 if(!q){if(input)input.focus();return}
 const mode=modes[agent],focus=focusTitle();
 b.att=b.att||{};
 const atts=cur.map(a=>{
  const id='ATT-'+((b.attSeq=(b.attSeq||0)+1));
  const desc=a.kind==='link'?a.url:(a.kind==='image'?'图片 '+a.name:(a.text?'文件 '+a.name+'（摘录 '+short(a.text.replace(/\s+/g,' '),80)+'）':'文件 '+a.name+'（正文未解析）'));
  b.att[id]={who:a.kind==='link'?'销售提供':'销售上传',text:desc,tag:a.kind==='link'?'外部链接':a.kind==='image'?'图片附件':'文档附件',time:new Date().toISOString()};
  const out={id,kind:a.kind,name:a.name,mime:a.mime||'',url:a.url||'',text:a.text||''};
  if(a.kind==='image')out.image=a.dataUrl;
  return out;
 });
 const now=Date.now();
 const turn={question:q,mode,focus,usedNotes:(b.notes||[]).length,atts:cur.map((a,i)=>({id:atts[i].id,kind:a.kind,name:a.name,url:a.url||''})),time:new Date(now).toISOString()};
 pending.add(t.id);
 t.turns.push(turn);
 if(!t.title||t.title==='新会话')t.title=short(q.replace(/\s+/g,' '),18);
 t.at=now;t.draft='';drafts.delete(t.id);
 persist();paintChat();
 const history=t.turns.filter(x=>x.reply).slice(-2).map(x=>({question:x.question,answer:x.reply.message}));
 try{
  const res=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:k,question:q,mode,focus,notes:b.notes||[],history,attachments:atts})});
  let r={};try{r=await res.json()}catch(_){}
  if(!res.ok){if((res.status===404||res.status===405)&&!/^(127\.0\.0\.1|localhost)$/.test(location.hostname))throw Error('当前是在线静态版：浏览与本地流程可用，实时模型对话需在本机启动工作台后使用。');throw Error(r.error||(res.status===429?'上一条还在处理中，请稍后再发':'服务繁忙，请稍后重发'))}
  Object.assign(turn,{analysis:r.analysis,reply:r.reply,calls:r.calls,time:r.time||new Date().toISOString()});
  if(mode==='方案'&&r.reply){b.outline=r.reply.message;b.planOwner=r.reply.owner;b.planRefs=r.analysis.refs}
 }catch(err){
  turn.error=(err&&err.message&&err.message!=='Failed to fetch'&&!/NetworkError|Load failed/i.test(err.message))?err.message:(/^(127\.0\.0\.1|localhost)$/.test(location.hostname)?'未获得回复，请确认工作台服务已启动后重发。':'当前是在线静态版：浏览与本地流程可用，实时模型对话需在本机启动工作台后使用。');
 }finally{pending.delete(t.id);persist();render()}
}

/* ---------- 确定性 Agent 工作区（Agent 协作页） ---------- */
function insight(){
 let b=book(),v=issues[b.pick];
 if(state.id!=='OPP-101')return '<section><small class="agline">洞察 Agent · 从记录提取条件</small><span class="tag t-info">CRM 最新记录</span><h3>'+esc(risk[ops.indexOf(current())])+'</h3><p>'+esc(current().crm_latest_note)+'</p><button onclick="noteForm()">补充客户记录</button></section>';
 return '<section><small class="agline">洞察 Agent · 从记录提取条件</small><span class="tag t-warn">AI 判断 · 待核实</span><h3>'+v.title+'</h3><b>客户在意的条件</b><p>'+v.finding+'</p><b>未回答问题</b><p>'+v.unknown+'</p><div class="refs">'+refs(v.refs)+'</div><button class="primary" onclick="makePlan()">生成 PoC 大纲</button></section>';
}
function makePlan(){
 let b=book(),p=plans[b.pick];
 if(b.outline&&!confirm('将当前大纲保存到历史后，按选中的阻碍重新生成？'))return;
 if(b.outline)log('历史大纲 · '+b.outline);
 b.outline='一、复盘目标\n'+issues[b.pick].title+'\n二、演示路径\n从一条获批的脱敏差评追溯调用、版本、人工评分与回归结果。\n三、交付与核对\n'+p.deliverable+'\n四、待客户确认\n'+issues[b.pick].unknown;
 b.planRefs=issues[b.pick].refs;b.planOwner=p.owner;setAgent(1);go(2,state.id,2);
}
function outline(){
 const b=book();
 return '<section><small class="agline">方案 Agent · 接续洞察写 PoC</small><h2>PoC 演示大纲 v'+(b.version||1)+'</h2>'+(b.outline?'<textarea rows="10" oninput="book().outline=this.value;persist()">'+esc(b.outline)+'</textarea><div class="refs">'+refs(b.planRefs||[])+'</div><br><button onclick="confirmPlan()">确认版本</button> <button class="primary" onclick="taskForm(book().outline,book().planOwner)">派单</button>':state.id==='OPP-101'?'<button onclick="makePlan()">接续当前洞察生成大纲</button>':'<button onclick="openAgentAsk(1,\'为 '+state.id+' 写一份 PoC 演示大纲，包含目标、路径、验收条件和待确认事项。\')">请方案 Agent 写演示大纲</button>')+'</section>';
}
function confirmPlan(){let b=book();if(!b.outline.trim())return;(b.versions??=[]).push(b.outline);b.version=b.versions.length;log('已确认大纲 v'+b.version+'　'+b.outline);render()}
function tasks(rows){return rows.length?rows.map(t=>'<section>'+tag(t.status)+' <button class="link" onclick="go(2,\''+t.oid+'\',2)">'+t.oid+'</button><p>'+esc(t.action)+'</p><small>'+esc(t.owner)+' · '+esc(t.due)+'</small><p>'+esc(t.feedback)+'</p><button data-key="'+esc(t.key)+'" onclick="editTask(\''+t.oid+'\',this.dataset.key)">复核与反馈</button></section>').join(''):'<section>暂无任务</section>'}
function editTask(k,j){state.id=k;const t=book().tasks[j];render();taskForm(t.action,t.owner,j)}
function taskForm(action,owner='',j=''){
 let b=book(),old=b.tasks[j]||{};
 popup(j?'复核任务':'创建任务','<form id="assign"><label>交付物<textarea required rows="5" id="deliver">'+esc(action)+'</textarea></label><label>负责人<input required list="people" id="worker" value="'+esc(owner)+'"></label><datalist id="people">'+['贺言','邱时','陶遥','林乔','傅琳'].map(n=>'<option>'+n+'</option>').join('')+'</datalist><label>截止日期<input required type="date" id="due" value="'+esc(old.due)+'"></label><label>反馈<input id="feedback" value="'+esc(old.feedback)+'"></label><select id="statusSelect"><option>执行中</option><option>待复核</option><option>已完成</option></select><button class="primary">确认保存</button></form>');
 assign.onsubmit=e=>{e.preventDefault();if(!worker.value.trim()||!deliver.value.trim())return;const task={action:deliver.value,owner:worker.value,due:due.value,feedback:feedback.value,status:statusSelect.value};b.tasks[j||crypto.randomUUID()]=task;log([task.status,task.owner,task.due,task.action,task.feedback].join(' · '));modal.close();go(colleague()?3:5)}
}
function resultForm(){
 popup('登记进展','<form id="result"><select id="kind"><option>口头意向</option><option>客户确认下一步</option><option>PoC 验收通过</option><option>取得签约凭据</option></select><textarea id="proof" required placeholder="确认人、时间与凭据"></textarea><button>保存进展</button></form>');
 result.onsubmit=e=>{e.preventDefault();if(!proof.value.trim())return;book().outcome=kind.value;log(kind.value+' · '+proof.value);modal.close();go(2)}
}
const patterns=[/环境|部署|上线|日志|安全|端点|两周|出境|备份|私有/,/样本|验收|应用|评分|数据集|范围/,/金额|报价|采购|预算|价格|万元/];
function noteForm(){
 popup('补充客户记录','<form id="noteFormEl"><textarea rows="5" required id="raw" placeholder="发言人、时间、客户原话"></textarea><label>确认归属<select id="target">'+ops.map(o=>'<option value="'+id(o)+'">'+id(o)+' · '+o.name+'</option>').join('')+'</select></label><p>勾选需要重新核对的事项</p><div id="choices"></div><button class="primary">保存并分析影响</button></form>');
 target.value=state.id;
 function refresh(){
  const b=book(target.value);
  choices.innerHTML=(target.value==='OPP-101'?issues.map((v,i)=>'<label><input type="checkbox" value="i'+i+'" '+(patterns[i].test(raw.value)?'checked':'')+'>'+v.title+'</label>').join(''):'')+Object.entries(b.tasks).map(([j,t])=>'<label><input type="checkbox" value="t'+esc(j)+'" '+(patterns.some(r=>r.test(t.action)&&r.test(raw.value))?'checked':'')+'>'+esc(t.owner+' · '+t.action.slice(0,40))+'</label>').join('');
 }
 raw.oninput=()=>{let o=ops.find(o=>raw.value.includes(id(o))||raw.value.includes(o.name));target.value=o?id(o):/远岚|门店/.test(raw.value)&&/门店/.test(raw.value)?'OPP-102':state.id;refresh()};
 target.onchange=refresh;refresh();
 noteFormEl.onsubmit=e=>{
  e.preventDefault();if(!raw.value.trim())return;
  const k=target.value,b=book(k),selected=[...choices.querySelectorAll(':checked')].map(x=>x.value);
  b.notes.unshift(raw.value);
  let review=[],keep=[],ask=[];
  if(k==='OPP-101')issues.forEach((v,i)=>{if(selected.includes('i'+i)){review.push(v.title);ask.push({owner:plans[i].owner,action:v.unknown})}else keep.push(v.title)});
  for(let [j,t] of Object.entries(b.tasks)){if(selected.includes('t'+j)){t.status='待复核';review.push(t.action);ask.push({owner:t.owner,action:t.action,key:j})}else keep.push(t.action)}
  b.impact={review,keep,ask};
  log('补充记录 '+raw.value+' · 需重看 '+(review.join('、')||'无')+' · 沿用 '+keep.join('、'),b);
  modal.close();go(2,k,2);setAgent(2);paintChat();
 };
}
function impact(){
 let a=book().impact;
 if(!a)return '<section><small class="agline">协调 Agent · 评估新记录影响</small><p>客户补充新记录后，先确认归属，再看哪些结论和任务要重看、哪些可以沿用、哪些要请同事确认。</p><button onclick="noteForm()">补充客户记录</button></section>';
 return '<section><small class="agline">协调 Agent · 评估新记录影响</small><h3>需重看</h3>'+esc(a.review.join('、')||'无')+'<h3>可沿用</h3>'+esc(a.keep.join('、')||'无')+'<h3>请同事确认</h3>'+a.ask.map((t,i)=>'<p>'+esc(t.owner+' · '+t.action)+'</p><button onclick="dispatchImpact('+i+')">'+(t.key?'复核原任务':'生成派单')+'</button>').join('')+'</section>';
}
function dispatchImpact(i){let t=book().impact.ask[i];taskForm('请确认：'+t.action,t.owner,t.key)}

document.addEventListener('click',e=>{
 const pm=document.getElementById('plusMenu');
 if(pm&&!pm.hidden&&!e.target.closest('#plusMenu')&&!e.target.closest('#plusBtn')){pm.hidden=true;const pb=document.getElementById('plusBtn');if(pb)pb.setAttribute('aria-expanded','false')}
});

render();
