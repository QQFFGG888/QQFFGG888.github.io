const {data,issues,plans}=JSON.parse(seed.textContent), key='hengzhun-workbench-v2';
let state=JSON.parse(localStorage.getItem(key)||'{"id":"OPP-101","books":{}}');
const ops=data.opportunities, id=o=>o.opportunity_id, current=()=>ops.find(o=>id(o)===state.id);
const account=o=>data.accounts.find(a=>a.account_id===o.account_id).name,person=k=>data.contacts.find(x=>x.contact_id===k)?.name||k;
const book=(k=state.id)=>state.books[k]??={notes:[],logs:[],tasks:{},pick:0};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tone=t=>{t=String(t??'');if(/客户亲口/.test(t))return 'cust';if(/未接受|待核实|待复核/.test(t))return 'warn';if(/确认下一步|验收通过|签约凭据|已完成/.test(t))return 'ok';if(/销售转述|转述|草稿|意向/.test(t))return 'mid';if(/内部/.test(t))return 'int';if(/待/.test(t))return 'run';return 'info'};
const tag=(t,cls='')=>'<span class="tag t-'+tone(t)+(cls?' '+cls:'')+'">'+esc(t)+'</span>';
const stageTag=o=>'<span class="tag t-stage p'+phase(o)+'">'+esc(o.stage)+'</span>';
const money=n=>'¥'+(n/10000).toLocaleString('zh-CN')+' 万';
const names=['仪表盘','商机','商机详情','我的待办','Agent 协作','承诺台账','转化漏斗'];
const icons=['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','M3 7h18v14H3zM8 7V3h8v4M3 12h18M12 11v3','M5 2h10l4 4v16H5zM9 10h6M9 15h6','M4 4h16v16H4zM7 12l3 3 7-7','M4 4h16v13H9l-5 4zM8 9h8M8 13h4','M5 3h14v18H5zM9 3v18M12 8h4','M2 4h20l-8 9v6l-4 2v-8z'];
const icon=i=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="'+icons[i]+'"/></svg>';
const risk=['部署周期与数据边界待澄清','门店验收代表未指定','安全问卷与备份位置待核对','回放字段缺失','评分标准尚未认可','费用估算缺少依据','赠送交付未经商务批准','决策人及复会时间未定','组织看板权限待解释','样本与专家未落实'];
const phase=o=>/商务|谈判/.test(o.stage)?3:/需求|技术选型/.test(o.stage)?1:2;
const stages=['发现','需求 / 选型','验证 / 评审','商务','签约'];
const me=()=>role.value.split(' ')[0], colleague=()=>role.selectedIndex>1;
let view=0,tab=0,filter='全部',agent=0,channel='全部';
role.value=state.role||'林乔 · 销售';
function persist(){localStorage.setItem(key,JSON.stringify(state))}
function go(v,k=state.id,t=0){view=v;state.id=k;tab=t;channel='全部';filter='全部';hits.innerHTML='';searchBox.value='';render();work.scrollTop=0}
function changeRole(v){state.role=v;go(colleague()?3:0)}
function log(msg,b=book()){b.logs.unshift(new Date().toLocaleString()+' · '+me()+' · '+msg)}
function popup(title,html){modal.innerHTML='<button class="close" onclick="modal.close()">关闭</button><h2>'+esc(title)+'</h2>'+html;if(!modal.open)modal.showModal()}
function records(k){
 const a=[],add=(type,r,who,text,time,tag)=>a.push({type,r,who,text,time,tag});
 for(const m of data.feishu_messages)if(m.opportunity_id===k)add('飞书',m.message_id,person(m.author_id),m.text,m.sent_at,m.author_id.startsWith('C')?'客户亲口':'内部发言');
 for(const m of data.feishu_meetings)if(m.opportunity_id===k)for(const q of m.transcript_excerpt)add('会议',q.excerpt_id,person(q.speaker_id),q.text,m.start_at,q.speaker_id.startsWith('C')?'客户亲口':'内部发言');
 for(const m of data.sales_followups)if(m.opportunity_id===k)add('CRM',m.followup_id,m.channel,m.note,m.recorded_at,'销售转述');
 for(const m of data.artifacts)if(m.opportunity_id===k)add('CRM',m.artifact_id,m.name,m.summary,'',m.status);
 for(const [rid,v] of Object.entries(book(k).att||{}))a.push({type:'附件',r:rid,who:v.who,text:v.text,time:v.time,tag:v.tag});
 return book(k).notes.map((text,i)=>({type:'补录',r:'NEW-'+(i+1),who:'销售录入',text,time:'',tag:'待核实'})).concat(a.sort((x,y)=>y.time.localeCompare(x.time)))}
function cite(r,k=state.id){let m=records(k).find(x=>x.r===r);if(m)popup(m.r+' · '+m.type,tag(m.tag)+' '+esc(m.who)+'<p>'+esc(m.text)+'</p><small>'+k+'　'+esc(m.time)+'</small>')}
const refs=rs=>rs.map(r=>'<button class="link" data-ref="'+esc(r)+'" onclick="cite(this.dataset.ref)">'+esc(r)+'</button>').join('');
function allTasks(){return ops.flatMap(o=>Object.entries(book(id(o)).tasks).map(([key,t])=>({...t,key,oid:id(o)})))}
function myTasks(){return allTasks().filter(t=>!colleague()||t.owner.includes(me()))}
function searchAll(){const q=searchBox.value.trim().toLowerCase(),res=[];
 if(q)for(const o of ops){const k=id(o);
 if([k,o.name,account(o)].join(' ').toLowerCase().includes(q))res.push([k,o.name,'go(2,\''+k+'\')']);
 for(const m of records(k))if((m.r+m.text+m.who).toLowerCase().includes(q))res.push([k,m.r+' '+m.text,"go(2,'"+k+"');cite('"+m.r+"')"]);
 for(const t of Object.values(book(k).tasks))if((t.owner+t.action).toLowerCase().includes(q))res.push([k,t.action,"go(2,'"+k+"',2)"])}
 hits.innerHTML=q?res.map(([k,v,fn])=>'<button onclick="'+fn+'">'+k+'　'+esc(v.slice(0,45))+'</button>').join('')||'<p>没有匹配记录</p>':''}
document.addEventListener('click',e=>{if(!e.target.closest('.search'))hits.innerHTML=''});
function table(rows){return '<div class="scroll"><table><tr><th>商机 / 客户</th><th>阶段</th><th>金额</th><th>负责人</th></tr>'+rows.map(o=>'<tr><td><button class="link" onclick="go(2,\''+id(o)+'\')">'+esc(o.name)+'</button><small>'+id(o)+' · '+account(o)+'</small></td><td>'+stageTag(o)+'</td><td>'+money(o.amount_cny)+'</td><td>'+person(o.owner_contact_id)+'</td></tr>').join('')+'</table></div>'}
function health(o){if(Object.values(book(id(o)).tasks).some(t=>t.status==='待复核'))return 0;return [0,6,8].includes(ops.indexOf(o))?1:2}
function dashboard(){
 const sorted=[...ops].sort((a,b)=>health(a)-health(b)||b.amount_cny-a.amount_cny);
 return '<div class="heading"><h1>'+ (role.selectedIndex===1?'团队管道概览':me()+'的工作台')+'</h1></div><div class="metrics">'+[['在推商机',ops.length,1,''],['管道总额',money(ops.reduce((s,o)=>s+o.amount_cny,0)),6,''],['待办任务',myTasks().filter(t=>t.status!=='已完成').length,3,'accent'],['待复核',allTasks().filter(t=>t.status==='待复核').length,5,'warn']].map(([a,b,i,c])=>'<button class="'+(c&&b?'m-'+c:'')+'" onclick="go('+i+')">'+a+'<b>'+b+'</b></button>').join('')+'</div><div class="split"><section><h2>优先处理的阻碍</h2>'+sorted.slice(0,4).map(o=>'<button class="row" onclick="go(2,\''+id(o)+'\',1)"><em>'+id(o)+'</em><b>'+risk[ops.indexOf(o)]+'</b><small>'+account(o)+' · '+money(o.amount_cny)+'</small></button>').join('')+'</section><section><h2>管道健康</h2>'+['待复核','承诺风险','业务待跟进'].map((s,i)=>{let n=ops.filter(o=>health(o)===i).length;return '<p>'+s+'　'+n+' 笔</p><div class="bar"><i style="width:'+n*10+'%"></i></div>'}).join('')+'<small>先看待复核任务，再看交付、商务和权限风险，同级按金额排序。</small></section></div><section><h2>在推商机 <button class="link" onclick="go(1)">查看全部</button></h2>'+table(ops.slice(0,4))+'</section>'}
function tabs(arr,active,fn){return '<div class="tabs">'+arr.map((n,i)=>'<button class="'+(active===i?'active':'')+'" onclick="'+fn+'('+i+')">'+n+'</button>').join('')+'</div>'}
function deals(){let arr=['全部','我负责','承诺风险','验证 / 评审'];window.filterDeal=i=>{filter=arr[i];render()};return '<h1>商机</h1><section>'+tabs(arr,arr.indexOf(filter),'filterDeal')+table(ops.filter(o=>filter==='全部'||(filter==='我负责'?person(o.owner_contact_id)===me():filter==='承诺风险'?health(o)<=1:phase(o)===2)))+'</section>'}
function changeTab(i){tab=i;render()}
function chooseIssue(i){book().pick=i;setAgent(0);render();feed.scrollTop=0}
function detail(){const o=current(),b=book(),k=state.id,other=ops.find(x=>x!==o&&x.account_id===o.account_id);
 let body='';
 if(tab===0){const channels=['全部','飞书','会议','CRM','补录'];window.setChannel=i=>{channel=channels[i];render()};
 body=tabs(channels,channels.indexOf(channel),'setChannel')+b.logs.map(l=>'<p class="log">'+esc(l)+'</p>').join('')+records(k).filter(m=>channel==='全部'||m.type===channel).map(m=>'<button class="event" onclick="cite(\''+m.r+'\')"><small>'+m.time.slice(5,16).replace('T',' ')+'　'+m.type+' · '+esc(m.who)+'　'+tag(m.tag)+'</small><span>'+esc(m.text)+'</span></button>').join('')}
 if(tab===1)body=k==='OPP-101'?issues.map((v,i)=>'<section class="'+(b.pick===i?'selected':'')+'"><button class="link" onclick="chooseIssue('+i+')">'+v.title+'</button><p><span class="ulabel">未回答</span>'+v.unknown+'</p>'+refs(v.refs)+'</section>').join(''):'<h3>'+risk[ops.indexOf(o)]+'</h3>'+o.crm_latest_note;
 if(tab===2)body=outline()+tasks(allTasks().filter(t=>t.oid===k));
 if(tab===3)body=data.contacts.filter(c=>o.primary_contact_ids.includes(c.contact_id)||c.contact_id===o.owner_contact_id||Object.values(b.tasks).some(t=>t.owner===c.name)).map(c=>'<p class="log"><b>'+c.name+'</b>　'+c.title+'<small>'+esc(c.opportunity_roles?.find(r=>r.opportunity_id===k)?.role_note||'内部协作')+'</small></p>').join('');
 return '<small>'+k+'　/　'+account(o)+'　/　'+o.business_unit+'</small><h1>'+o.name+'</h1><p>'+stageTag(o)+'　'+money(o.amount_cny)+' · '+person(o.owner_contact_id)+'　预计 '+o.expected_close_date+'</p><small>'+o.amount_basis+' · '+o.expected_close_date_source+'</small>'+(other?'<button class="link" onclick="go(2,\''+id(other)+'\')">同客户 · '+id(other)+' '+other.business_unit+'</button>':'')+'<div class="steps">'+stages.map((s,i)=>'<span class="'+(i===phase(o)?'here':'')+'">'+s+'</span>').join('')+'</div><button class="primary" onclick="noteForm()">补充记录</button> <button onclick="resultForm()">登记进展</button> '+(b.outcome?'<span class="tag t-ok">'+esc(b.outcome)+'</span>':'')+'<section>'+tabs(['动态与沟通','阻碍卡点','方案与承诺','团队分工'],tab,'changeTab')+body+'</section>'}
function render(){persist();nav.innerHTML=names.map((n,i)=>(i===0?'<small>工作台</small>':i===4?'<small>协作</small>':i===6?'<small>分析</small>':'')+'<button class="'+(view===i?'active':'')+'" onclick="go('+i+')">'+icon(i)+n+'</button>').join('')+'<small>数据来源<br>CRM · 飞书</small>';
 work.innerHTML=[dashboard,deals,detail,()=>'<h1>我的待办</h1>'+tasks(myTasks()),()=>'<h1>Agent 协作</h1><small>'+state.id+' · '+current().name+'</small>'+insight()+outline()+impact(),()=>'<h1>承诺台账</h1>'+tasks(allTasks()),funnel][view]();paintChat()}
function funnel(){return '<h1>转化漏斗</h1><section><h2>在推商机阶段分布</h2>'+stages.map((s,i)=>{let rows=ops.filter(o=>phase(o)===i);return '<p>'+s+'　'+rows.length+' 笔　'+money(rows.reduce((v,o)=>v+o.amount_cny,0))+'</p><div class="bar"><i style="width:'+rows.length*10+'%"></i></div>'}).join('')+'<small>按 CRM 当前阶段归组。历史流转和结案记录未接入，暂不计算转化率与平均转化周期。</small></section>'}

