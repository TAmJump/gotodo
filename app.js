
(function(){
  var START=new Date(2026,9,1), END=new Date(2027,9,31), DAY=86400000, PX=3;
  var HOLI={"2026-11-03": "文化の日", "2026-11-23": "勤労感謝の日", "2027-01-01": "元日", "2027-01-11": "成人の日", "2027-02-11": "建国記念の日", "2027-02-23": "天皇誕生日", "2027-03-21": "春分の日", "2027-03-22": "振替休日", "2027-04-29": "昭和の日", "2027-05-03": "憲法記念日", "2027-05-04": "みどりの日", "2027-05-05": "こどもの日", "2027-07-19": "海の日", "2027-08-11": "山の日", "2027-09-20": "敬老の日", "2027-09-23": "秋分の日", "2027-10-11": "スポーツの日", "2027-11-03": "文化の日", "2027-11-23": "勤労感謝の日"};
  function offDay(k){var d=pd(k);return !!HOLI[k]||d.getDay()===0||d.getDay()===6;}
  function prevWork(k){var d=pd(k);while(offDay(ymd(d)))d=new Date(d.getFullYear(),d.getMonth(),d.getDate()-1);return ymd(d);}
  var GCOL={oasis:'#00A040',sakae:'#0050FF',goto:'#7A00E6',gotokitei:'#B400FF',npo:'#FF7A00',kumiai:'#00A8A8',gms:'#E6007E',gmskitei:'#FF3399',site:'#FFC800',migrate:'#00B8F0',mimoto:'#E60012'};
  var PAL=['#00A040','#0050FF','#7A00E6','#FF7A00','#00A8A8','#E6007E','#FFC800','#E60012'];
  function gc(id){if(GCOL[id])return GCOL[id];var o=(groups[id]&&groups[id].o)||0;return PAL[o%PAL.length];}
  function ownerTag(t){return t.owner?'<span class="owner">'+esc(t.owner)+'</span>':'';}
  var STATUS={none:'未着手',prep:'準備中',revenue:'売上あり',profit:'黒字化'};
  var groups={}, tasks={}, notes={}, budgets=[], actuals={}, goals={}, canWrite=false, TOKEN='';
  var API=String(window.GOTODO_API||'').replace(/\/$/,''), ME='';
  lss('gotodo-pass',''); lss('gotodo-name','');
  function lsg(k){try{return localStorage.getItem(k)||'';}catch(e){return '';}}
  function lss(k,v){try{if(v)localStorage.setItem(k,v);else localStorage.removeItem(k);}catch(e){}}
  var app=document.getElementById('app'), statusEl=document.getElementById('status');
  var calMonth=null, editing=null, delArmed=false;
  var today=new Date(); today.setHours(0,0,0,0);
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function pd(s){if(!s)return null;var p=s.split('-');return new Date(+p[0],+p[1]-1,+(p[2]||1));}
  function ymd(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
  function short(s){if(!s)return '';var p=s.split('-');return p[1]+'/'+p[2];}
  function state(t){if(t.done)return 'done';var d=pd(t.d);if(!d)return '';var n=Math.round((d-today)/DAY);return n<0?'late':(n<=7?'soon':'');}
  function setStatus(m,err){statusEl.textContent=m||'';statusEl.className='status'+(err?' err':'');}
  function sortedGroups(){return Object.keys(groups).map(function(k){return Object.assign({id:k},groups[k]);}).sort(function(a,b){return (a.o||0)-(b.o||0);});}
  function filtered(gid){
    var fg=document.getElementById('fgroup').value, q=document.getElementById('fq').value.trim().toLowerCase();
    return Object.keys(tasks).map(function(k){return Object.assign({id:k},tasks[k]);}).filter(function(t){
      if(gid&&t.g!==gid)return false; if(fg&&t.g!==fg)return false;
      if(q&&((t.t||'')+' '+(t.n||'')+' '+(t.owner||'')).toLowerCase().indexOf(q)<0)return false; return true;
    }).sort(function(a,b){return (a.d||'').localeCompare(b.d||'')||(a.o||0)-(b.o||0);});
  }
  function view(){var h=(location.hash||'').slice(1);return ['list','gantt','calendar','goal','nerima','profit','log','map'].indexOf(h)>=0?h:'list';}
  function render(){
    var all=Object.keys(tasks).length, done=Object.keys(tasks).filter(function(k){return tasks[k].done;}).length;
    document.getElementById('ovbar').style.width=(all?done/all*100:0)+'%';
    document.getElementById('ovcount').textContent=all?('完了 '+done+' / '+all):'タスクはまだありません';
    document.querySelectorAll('nav.tabs a').forEach(function(a){if(a.dataset.view===view())a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
    var fg=document.getElementById('fgroup'), cur=fg.value;
    fg.innerHTML='<option value="">すべての事業</option>'+sortedGroups().map(function(g){return '<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>';}).join('');
    fg.value=cur;
    document.getElementById('addTask').disabled=!canWrite||!sortedGroups().length;
    if(!sortedGroups().length){app.innerHTML='<div class="empty">まだ事業とタスクが登録されていません。データが登録されると、ここに一覧が表示されます。</div>';return;}
    var tl=document.querySelector('.tools');if(tl)tl.style.display=(view()==='goal'||view()==='nerima'||view()==='map')?'none':'';
    ({list:rList,gantt:rGantt,calendar:rCal,goal:rGoal,nerima:rNerima,profit:rProfit,log:rLog,map:rMap})[view()]();
  }
  function taskLi(t){
    var st=state(t);
    return '<li class="task '+(t.done?'done':'')+'"><input type="checkbox" data-tg="'+esc(t.id)+'"'+(t.done?' checked':'')+(canWrite?'':' disabled')+' aria-label="完了：'+esc(t.t)+'">'
      +'<div class="t" data-edit="'+esc(t.id)+'"><b>'+esc(t.t)+'</b>'+(t.owner?'<span class="owner">'+esc(t.owner)+'</span>':'')+((notes[t.id]||[]).length?'<span class="ncount">記録 '+notes[t.id].length+'</span>':'')+(t.n?'<span class="n">'+esc(t.n)+'</span>':'')+'</div>'
      +'<div class="dates">'+(t.s?'<span class="range">'+short(t.s)+'→</span>':'')+'<span class="due '+st+'">'+esc(t.d?t.d.slice(2).replace(/-/g,'/'):'期限なし')+'</span></div></li>';
  }
  function rList(){
    var fg=document.getElementById('fgroup').value, html='';
    sortedGroups().forEach(function(g){
      if(fg&&g.id!==fg)return;
      var ts=filtered(g.id), allg=Object.keys(tasks).filter(function(k){return tasks[k].g===g.id;}), dg=allg.filter(function(k){return tasks[k].done;}).length;
      html+='<section class="g" style="border-top:4px solid '+gc(g.id)+'"><div class="gh"><h2>'+esc(g.name)+'</h2>'+(g.tag?'<span class="tag">'+esc(g.tag)+'</span>':'')+(g.goal?'<span class="goal">利益化目標 '+esc(g.goal.replace('-','/'))+'</span>':'')+'<span class="gc">'+dg+' / '+allg.length+'</span>'
        +(canWrite?'<button class="btn ghost add" type="button" data-add="'+esc(g.id)+'">＋ 追加</button>':'')+(g.note?'<p class="gnote">'+esc(g.note)+'</p>':'')+'</div><ul>'+ts.map(taskLi).join('')+'</ul></section>';
    });
    app.innerHTML=html||'<div class="empty">条件に合うタスクはありません。</div>';
  }
  function x(d){return Math.max(0,Math.round((d-START)/DAY))*PX;}
  function rGantt(){
    var tw=x(END)+PX, lw=window.innerWidth<640?150:280, fg=document.getElementById('fgroup').value;
    var months='', m=new Date(START);
    while(m<=END){var nx=new Date(m.getFullYear(),m.getMonth()+1,1);months+='<div class="mcell" style="left:'+x(m)+'px;width:'+(x(nx)-x(m))+'px"></div>';m=nx;}
    var mh='';m=new Date(START);
    while(m<=END){mh+='<span class="mlabel" style="left:'+x(m)+'px">'+(m.getMonth()===0||+m===+START?String(m.getFullYear()).slice(2)+'/':'')+(m.getMonth()+1)+'月</span>';m=new Date(m.getFullYear(),m.getMonth()+1,1);}
    var rows='<div class="grow ghead"><div class="glabel">事業・タスク</div><div class="gtrack" style="height:30px">'+months+mh+'</div></div>';
    sortedGroups().forEach(function(g){
      if(fg&&g.id!==fg)return;
      var ts=filtered(g.id); if(!ts.length&&!g.goal)return;
      var s=null,e=null; ts.forEach(function(t){var a=pd(t.s)||pd(t.d),b=pd(t.d);if(a&&(!s||a<s))s=a;if(b&&(!e||b>e))e=b;});
      var gl=g.goal?pd(g.goal+'-01'):null; if(gl){gl=new Date(gl.getFullYear(),gl.getMonth()+1,0);}
      rows+='<div class="grow gsec"><div class="glabel" title="'+esc(g.name)+'" style="box-shadow:inset 5px 0 0 '+gc(g.id)+'">'+(canWrite?'<button type="button" class="gadd" data-add="'+esc(g.id)+'" aria-label="'+esc(g.name)+'にタスクを追加" title="この事業にタスクを追加">＋</button>':'')+esc(g.name)+'</div><div class="gtrack">'+months
        +(s&&e?'<div class="gspan" style="background:'+gc(g.id)+';left:'+x(s)+'px;width:'+Math.max(6,x(e)-x(s)+PX)+'px"></div>':'')
        +(gl?'<div class="diamond" style="left:'+x(gl)+'px" title="利益化目標 '+esc(g.goal)+'"></div>':'')+'</div></div>';
      ts.forEach(function(t){
        var a=pd(t.s)||pd(t.d), b=pd(t.d); if(!b)return; if(a>b)a=b;
        rows+='<div class="grow '+(t.done?'done':'')+'"><div class="glabel" data-edit="'+esc(t.id)+'" title="'+esc(t.t)+(t.owner?'（担当：'+esc(t.owner)+'）':'')+'" style="box-shadow:inset 5px 0 0 '+gc(t.g)+'">'+ownerTag(t)+esc(t.t)+'</div><div class="gtrack">'+months
          +'<div class="gbar '+state(t)+'" data-edit="'+esc(t.id)+'" style="--gc:'+gc(t.g)+';left:'+x(a)+'px;width:'+Math.max(6,x(b)-x(a)+PX)+'px" title="'+esc(t.t)+'（'+short(t.s)+'〜'+short(t.d)+(t.owner?'／担当：'+esc(t.owner):'')+'）"></div></div></div>';
      });
    });
    var tl=today>=START&&today<=END?'<div class="today" style="left:'+(lw+x(today))+'px"><span>今日</span></div>':'';
    app.innerHTML='<div class="gwrap"><div class="gantt" style="--lw:'+lw+'px;--tw:'+tw+'px">'+rows+tl+'</div></div>'
      +'<div class="legend"><span>バーの色は事業ごと</span><span><i style="background:var(--surface);border:2px solid var(--warn)"></i>期限7日以内</span><span><i style="background:var(--surface);border:2px solid var(--late)"></i>期限切れ</span><span><i style="background:var(--line)"></i>完了</span><span><i style="background:var(--gold);transform:rotate(45deg);width:10px"></i>利益化目標</span></div>';
    var gw=app.querySelector('.gwrap'); if(gw&&!gw.dataset.scrolled){gw.scrollLeft=Math.max(0,x(today)-120);gw.dataset.scrolled='1';}
  }
  function rCal(){
    if(!calMonth){calMonth=new Date(Math.min(Math.max(today,START),END));calMonth=new Date(calMonth.getFullYear(),calMonth.getMonth(),1);}
    var ts=filtered(), strip='', m=new Date(START);
    while(m<=END){
      var key=m.getFullYear()+'-'+String(m.getMonth()+1).padStart(2,'0');
      var mt=ts.filter(function(t){return (t.d||'').slice(0,7)===key;}), md=mt.filter(function(t){return t.done;}).length;
      strip+='<button type="button" class="mbtn" data-month="'+key+'" aria-pressed="'+(+m===+calMonth)+'"><b>'+(m.getMonth()===0||+m===+START?String(m.getFullYear()).slice(2)+'/':'')+(m.getMonth()+1)+'月</b><span>'+md+'/'+mt.length+'件</span></button>';
      m=new Date(m.getFullYear(),m.getMonth()+1,1);
    }
    var first=new Date(calMonth), lead=(first.getDay()+6)%7, d0=new Date(first.getTime()-lead*DAY), cells='';
    ['月','火','水','木','金','土','日'].forEach(function(w){cells+='<div class="wd">'+w+'</div>';});
    var last=new Date(calMonth.getFullYear(),calMonth.getMonth()+1,0), total=Math.ceil((lead+last.getDate())/7)*7;
    for(var i=0;i<total;i++){
      var d=new Date(d0.getFullYear(),d0.getMonth(),d0.getDate()+i), k=ymd(d), dt=ts.filter(function(t){return t.d===k;});
      cells+='<div class="cell'+(d.getMonth()!==calMonth.getMonth()?' out':'')+(offDay(k)?' off':'')+(+d===+today?' is-today':'')+'"><div class="dn">'+d.getDate()+(HOLI[k]?' <span class="hn">'+HOLI[k]+'</span>':'')+'</div>'
        +dt.map(function(t){return '<button type="button" class="chip '+state(t)+'" data-edit="'+esc(t.id)+'" title="'+esc(t.t)+(t.owner?'（担当：'+esc(t.owner)+'）':'')+'" style="box-shadow:inset 4px 0 0 '+gc(t.g)+'">'+(t.owner?'['+esc(t.owner)+'] ':'')+esc(t.t)+'</button>';}).join('')
        +(dt.length?'<span class="cnt">'+dt.length+'件</span>':'')+'</div>';
    }
    var mk=calMonth.getFullYear()+'-'+String(calMonth.getMonth()+1).padStart(2,'0');
    var ag=ts.filter(function(t){return (t.d||'').slice(0,7)===mk;});
    app.innerHTML='<div class="mstrip">'+strip+'</div><div class="cal">'+cells+'</div>'
      +'<div class="agenda"><h3>'+calMonth.getFullYear()+'年'+(calMonth.getMonth()+1)+'月が期限のタスク（'+ag.length+'件）</h3><ul>'+(ag.length?ag.map(taskLi).join(''):'<li class="task"><span></span><span class="t">この月が期限のタスクはありません。</span></li>')+'</ul></div>';
  }

  var BP0='2027-01', BP1='2028-12', budOpen={}, note=null;
  var BRANGES={y1:['2027-01','2027-12','1年目（2027年1月〜12月）'],y2:['2028-01','2028-12','2年目（2028年1月〜12月）'],all:['2027-01','2028-12','2年合計（2027年1月〜2028年12月）']}, bsel='y1';
  try{bsel=localStorage.getItem('todo-bsel')||'y1';if(!BRANGES[bsel])bsel='y1';}catch(e){}
  function yen(v){return (v<0?'▲':'')+Math.abs(Math.round(v)).toLocaleString('ja-JP');}
  function num1(v){return (Math.round(v*10)/10).toLocaleString('ja-JP',{maximumFractionDigits:1});}
  function ymN(s){var a=String(s).split('-');return (+a[0])*12+(+a[1])-1;}
  function ymS(n){return Math.floor(n/12)+'-'+String(n%12+1).padStart(2,'0');}
  function MONTHS(){var R=BRANGES[bsel],r=[];for(var i=ymN(R[0]);i<=ymN(R[1]);i++)r.push(ymS(i));return r;}
  function inM(l,m){var x=ymN(m);return x>=ymN(l.from)&&x<=ymN(l.to);}
  function memb(l,m){var c=+l.c0||0,x=null;for(var i=ymN(l.from);i<=ymN(m);i++){var ym=ymS(i),st=c,nw=+l.cnew||0,sp=(l.cstopFrom&&ymN(ym)>=ymN(l.cstopFrom))?Math.min(st,+l.cstop||0):0;c=st+nw-sp;x={start:st,nw:nw,stop:sp,net:nw-sp,end:c};}return x||{start:0,nw:0,stop:0,net:0,end:+l.c0||0};}
  function netM(l,m){if(l.bill){var x=memb(l,m);return (+l.m||0)*(l.bill==='new'?x.nw:x.start);}return (+l.m||0)+(+l.inc||0)*Math.max(0,ymN(m)-ymN(l.from));}
  function gross(l,m){return netM(l,m)*(l.tax?1.1:1);}
  function lineYear(l){return MONTHS().reduce(function(s,m){return s+(inM(l,m)?gross(l,m):0);},0);}
  function ctax(b,m){var v=b.lines.reduce(function(s,l){return s+(l.tax&&inM(l,m)?(l.k==='rev'?1:-1)*netM(l,m)*0.1:0);},0);return Math.max(0,v);}
  function ymJ(s){var a=String(s).split('-');return a[0]+'年'+(+a[1])+'月';}
  function per(l){return (l.from===BP0&&l.to===BP1)?'全期間':(l.from===l.to?ymJ(l.from)+'のみ':ymJ(l.from)+'〜'+ymJ(l.to));}
  function budTotals(b){var r=0,e=0;b.lines.forEach(function(l){if(l.k==='rev')r+=lineYear(l);else e+=lineYear(l);});MONTHS().forEach(function(m){e+=ctax(b,m);});return {r:r,e:e,p:r-e};}
  function budMonth(b,k,m){return b.lines.reduce(function(s,l){return s+(l.k===k&&inM(l,m)?gross(l,m):0);},0)+(k==='exp'?ctax(b,m):0);}
  function budNums(t){return '<div class="bnums"><div><span>期間売上</span><b>'+yen(t.r)+'</b></div><div><span>期間支出</span><b>'+yen(t.e)+'</b></div><div class="'+(t.p<0?'neg':'pos')+'"><span>損益</span><b>'+yen(t.p)+'</b></div><div><span>月平均売上</span><b>'+yen(t.r/MONTHS().length)+'</b></div></div>';}
  function qtyM(l,m){return (+l.qty||0)+(+l.qinc||0)*Math.max(0,ymN(m)-ymN(l.from));}
  function hasQty(l){return !l.bill&&((+l.qty||0)>0||(+l.qinc||0)>0);}
  function hrsM(b,m){return b.lines.reduce(function(s,l){if(!inM(l,m))return s;if(l.bill){var x=memb(l,m);return s+(l.bill==='base'?x.end*(+l.hpu||0):x.nw*(+l.hpnew||0));}return s+(hasQty(l)?qtyM(l,m)*(+(l.hpq||l.hpu)||0):0);},0);}
  function act(b,m){return actuals[b.id+'|'+m];}
  function actDone(b,ms){return ms.filter(function(m){var a=act(b,m);return a&&(a.rev!=null||a.exp!=null);});}
  function actSum(b,ms,k){return ms.reduce(function(s,m){var a=act(b,m);return s+(a&&a[k]!=null?+a[k]:0);},0);}
  function yojitsu(b){var ms=actDone(b,MONTHS());if(!ms.length)return null;
    var br=ms.reduce(function(s,m){return s+budMonth(b,'rev',m);},0),be=ms.reduce(function(s,m){return s+budMonth(b,'exp',m);},0);
    var ar=actSum(b,ms,'rev'),ae=actSum(b,ms,'exp');return {n:ms.length,br:br,be:be,ar:ar,ae:ae};}
  function yjLine(y){if(!y)return '<div class="byj none">実績：未入力</div>';
    var rate=y.br?Math.round(y.ar/y.br*100):0,d=(y.ar-y.ae)-(y.br-y.be);
    return '<div class="byj">実績（入力済み '+y.n+'か月）：売上 <b>'+yen(y.ar)+'</b>（予算比 '+rate+'%）／損益 <b class="'+(y.ar-y.ae<0?'neg':'')+'">'+yen(y.ar-y.ae)+'</b>（予算との差 <b class="'+(d<0?'neg':'')+'">'+(d>=0?'+':'')+yen(d)+'</b>）</div>';}
  function budTable(b){
    var ms=MONTHS();
    var head='<tr><th class="bn">事業</th>'+ms.map(function(m){var a=m.split('-');return '<th class="n">'+(a[1]==='01'||m===BP0?a[0].slice(2)+'/':'')+(+a[1])+'月</th>';}).join('')+'<th class="n">期間計</th><th></th></tr>';
    function rows(k){return b.lines.filter(function(l){return l.k===k;}).map(function(l){
      var sm=(l.bill?(l.bill==='new'?'新規1人あたり ':'利用者1人あたり 月')+(+l.m||0).toLocaleString('ja-JP',{maximumFractionDigits:2})+'万円':'月'+num1(gross(l,l.from))+'万円'+(l.tax?'（税抜'+num1(+l.m||0)+'）':'')+(+l.inc?'から毎月'+num1(+l.inc)+'万円ずつ増加':''))+'／'+per(l);
      return '<tr><td class="bn"><div class="bline"><span class="btxt"><b title="'+esc(l.n)+'">'+esc(l.n)+'</b><small title="'+esc(sm+(l.note?'／'+l.note:''))+'">'+esc(sm)+(l.note?'／'+esc(l.note):'')+'</small></span><button type="button" class="binfo" data-binfo="'+esc(b.id)+'" data-line="'+esc(l.id)+'" aria-label="説明を見る">i</button></div></td>'
        +ms.map(function(m){return '<td class="n'+(inM(l,m)?'':' off')+'">'+(inM(l,m)?num1(gross(l,m)):'–')+'</td>';}).join('')
        +'<td class="n"><b>'+num1(lineYear(l))+'</b></td>'
        +'<td class="bact">'+(canWrite?'<button type="button" class="bbtn" data-bed="'+esc(b.id)+'" data-line="'+esc(l.id)+'">修正</button><button type="button" class="bbtn" data-bcp="'+esc(b.id)+'" data-line="'+esc(l.id)+'">複製</button>':'')+'</td></tr>'
      +(l.bill==='base'?[['既存（月初）','start'],['新規','nw'],['利用中止','stop'],['純増','net'],['利用者（月末）','end']].map(function(r){return '<tr class="bqty'+(r[1]==='end'?' bend':'')+'"><td class="bn">'+r[0]+'（人）</td>'+ms.map(function(m){if(!inM(l,m))return '<td></td>';var v=memb(l,m)[r[1]];return '<td class="n">'+(r[1]==='net'&&v>0?'+':'')+(r[1]==='stop'&&v?'▲':'')+v+'</td>';}).join('')+'<td></td><td></td></tr>';}).join(''):'')
      +(l.bill==='new'?'<tr class="bqty"><td class="bn">新規（人）</td>'+ms.map(function(m){return '<td class="n">'+(inM(l,m)?memb(l,m).nw:'')+'</td>';}).join('')+'<td></td><td></td></tr>':'')
      +(hasQty(l)?'<tr class="bqty"><td class="bn">'+esc(l.qlabel||'人数')+'（'+esc(l.unit||'人')+'）'+(+(l.hpq||l.hpu)?'／稼働 '+num1(+(l.hpq||l.hpu))+'時間・'+esc(l.unit||'人')+'あたり':'')+'</td>'+ms.map(function(m){return '<td class="n">'+(inM(l,m)?num1(qtyM(l,m)):'')+'</td>';}).join('')+'<td></td><td></td></tr>':'');}).join('');}
    function sum(lbl,f,cls){return '<tr class="bsum '+(cls||'')+'"><td class="bn">'+lbl+'</td>'+ms.map(function(m){var v=f(m);return '<td class="n'+(v<0?' neg':'')+'">'+(v<0?'▲':'')+num1(Math.abs(v))+'</td>';}).join('')+'<td class="n">'+(function(){var t=ms.reduce(function(s,m){return s+f(m);},0);return (t<0?'▲':'')+num1(Math.abs(t));})()+'</td><td></td></tr>';}
    return '<div class="bscroll"><table class="bmon"><thead><tr class="bsec"><td class="bn" colspan="'+(ms.length+3)+'">売上</td></tr>'+head+'</thead><tbody>'+rows('rev')
      +sum('売上計',function(m){return budMonth(b,'rev',m);},'rev')+'</tbody>'
      +'<tbody><tr class="bsec"><td class="bn" colspan="'+(ms.length+3)+'">支出</td></tr>'+rows('exp')+taxRow(b,ms)
      +sum('支出計',function(m){return budMonth(b,'exp',m);})+'</tbody>'
      +'<tbody>'+sum('損益（予算）',function(m){return budMonth(b,'rev',m)-budMonth(b,'exp',m);},'pl')+'</tbody>'
      +'<tbody><tr class="bsec act"><td class="bn" colspan="'+(ms.length+3)+'">実績（税込・月ごとに入力）</td></tr>'
      +['rev','exp'].map(function(k){return '<tr class="bact-row"><td class="bn">'+(k==='rev'?'売上（実績）':'支出（実績）')+'</td>'+ms.map(function(m){var a=act(b,m),v=a&&a[k]!=null?a[k]:null;return '<td class="n"><button type="button" class="bcell'+(v==null?' empty':'')+'" data-yj="'+esc(b.id)+'" data-ym="'+m+'"'+(canWrite?'':' disabled')+' aria-label="'+ymJ(m)+'の実績を入力">'+(v==null?'＋':num1(+v))+'</button></td>';}).join('')+'<td class="n">'+num1(actSum(b,ms,k))+'</td><td></td></tr>';}).join('')
      +'<tr class="bsum"><td class="bn">損益（実績）</td>'+ms.map(function(m){var a=act(b,m);if(!a)return '<td></td>';var v=(+a.rev||0)-(+a.exp||0);return '<td class="n'+(v<0?' neg':'')+'">'+(v<0?'▲':'')+num1(Math.abs(v))+'</td>';}).join('')+'<td class="n">'+(function(){var v=actSum(b,ms,'rev')-actSum(b,ms,'exp');return (v<0?'▲':'')+num1(Math.abs(v));})()+'</td><td></td></tr>'
      +'<tr class="bsum diff"><td class="bn">予算との差（損益）</td>'+ms.map(function(m){var a=act(b,m);if(!a)return '<td></td>';var v=((+a.rev||0)-(+a.exp||0))-(budMonth(b,'rev',m)-budMonth(b,'exp',m));return '<td class="n'+(v<0?' neg':'')+'">'+(v<0?'▲':'+')+num1(Math.abs(v))+'</td>';}).join('')+'<td></td><td></td></tr></tbody>'
      +(b.lines.some(function(l){return (l.bill&&(+l.hpu||+l.hpnew))||(hasQty(l)&&+(l.hpq||l.hpu));})?'<tbody><tr class="bsum hrs"><td class="bn">稼働時間（月・合計）</td>'+ms.map(function(m){var h=hrsM(b,m);return '<td class="n">'+(h?num1(h):'')+'</td>';}).join('')+'<td class="n">'+num1(ms.reduce(function(s,m){return s+hrsM(b,m);},0))+'</td><td></td></tr></tbody>':'')+'</table></div>';
  }
  function taxRow(b,ms){var t=ms.reduce(function(s,m){return s+ctax(b,m);},0);if(!t)return '';
    return '<tr class="btax"><td class="bn"><b>消費税（納付見込み・自動計算）</b><small>課税売上の10% − 課税支出の10%。実際の納付は中間・確定申告時</small></td>'+ms.map(function(m){var v=ctax(b,m);return '<td class="n'+(v?'':' off')+'">'+(v?num1(v):'–')+'</td>';}).join('')+'<td class="n"><b>'+num1(t)+'</b></td><td></td></tr>';}
  function rBudget(){
    if(!budgets.length)return '';
    var all={r:0,e:0,p:0};budgets.forEach(function(b){var t=budTotals(b);all.r+=t.r;all.e+=t.e;all.p+=t.p;});
    var h='<section class="budget"><h2>予実（会社別の予算と実績）<small>単位：万円（税込）。予算は保守的な見込み、実績は月ごとに入力</small></h2>'
      +'<div class="bsel" role="group" aria-label="表示する期間">'+Object.keys(BRANGES).map(function(k){return '<button type="button" data-bsel="'+k+'" aria-pressed="'+(k===bsel)+'">'+BRANGES[k][2]+'</button>';}).join('')+'</div>'
      +'<div class="bgroup"><h3>グループ全体（予算）</h3>'+budNums(all)+(function(){var Y=budgets.map(yojitsu).filter(Boolean);if(!Y.length)return yjLine(null);var t={n:Math.max.apply(null,Y.map(function(y){return y.n;})),br:0,be:0,ar:0,ae:0};Y.forEach(function(y){t.br+=y.br;t.be+=y.be;t.ar+=y.ar;t.ae+=y.ae;});return yjLine(t);})()+'</div>';
    budgets.forEach(function(b){var t=budTotals(b);
      h+='<details class="bco" data-bco="'+esc(b.id)+'"'+(budOpen[b.id]?' open':'')+'><summary><span class="bname">'+esc(b.name)+'<small>稼働 '+esc(b.staff)+'</small></span>'+(b.purpose?'<span class="bpurp" title="'+esc(b.purpose)+'"><em>目的</em>'+esc(b.purpose)+'</span>':'')+budNums(t)+'<span class="bopen">内訳</span>'+yjLine(yojitsu(b))+'</summary>'
        +'<div class="bdetail">'+(b.purpose?'<p class="bpurp-full"><em>目的</em>'+esc(b.purpose)+'</p>':'')+'<p>'+esc(b.note)+'</p><p class="be">損益分岐に必要な月売上：<b>'+yen(t.e/MONTHS().length)+'</b> 万円（期間平均）'
        +(canWrite?'<button type="button" class="btn primary badd" data-badd="'+esc(b.id)+'">＋ 事業を追加</button>':'')+'</p>'
        +budTable(b)+'</div></details>';});
    return h+'</section><h2 class="ptitle">事業ごとの利益化の目標</h2>';
  }
  function findLine(bid,lid){var b=budgets.filter(function(x){return x.id===bid;})[0];return b?b.lines.filter(function(l){return l.id===lid;})[0]:null;}
  function openNote(bid,line,mode,anchor){
    closeNote();
    var b=budgets.filter(function(x){return x.id===bid;})[0]; if(!b)return;
    var l=line?JSON.parse(JSON.stringify(line)):{k:'rev',n:'',m:'',from:BP0,to:BP1,note:'',tax:true};
    var copyOpts='<option value="">（新しく入力する）</option>'+budgets.map(function(x){return '<optgroup label="'+esc(x.name)+'">'+x.lines.map(function(y){return '<option value="'+esc(x.id+'|'+y.id)+'">'+(y.k==='exp'?'［支出］':'［売上］')+esc(y.n)+'（月'+num1(+y.m||0)+'）</option>';}).join('')+'</optgroup>';}).join('');
    var el=document.createElement('div'); el.className='bnote'; el.setAttribute('role','dialog'); el.setAttribute('aria-label','予算の入力');
    el.innerHTML='<div class="bnote-h"><b>'+(mode==='edit'?'事業を修正':mode==='copy'?'事業を複製して追加':'事業を追加')+'</b><span>'+esc(b.name)+'</span><button type="button" class="bx" data-bclose aria-label="閉じる">×</button></div>'
      +(mode==='edit'?'':'<label>既存の事業からコピー<select data-bf="copy">'+copyOpts+'</select></label>')
      +'<div class="bnote-r"><label>区分<select data-bf="k"><option value="rev">売上</option><option value="exp">支出</option></select></label>'
      +'<label>月額（万円）<input data-bf="m" type="number" step="0.1" inputmode="decimal"></label></div>'
      +'<label>毎月の増加額（万円・任意）<input data-bf="inc" type="number" step="0.1" inputmode="decimal" placeholder="例：契約者が毎月2人増える → 1.1"></label>'
      +'<details class="bmem"'+(l.bill?' open':'')+'><summary>利用者数で計算する（新規・中止・月末人数）</summary>'
      +'<label>計算のしかた<select data-bf="bill"><option value="">使わない（月額をそのまま使う）</option><option value="base">月初の利用者数 × 単価（月額利用料など）</option><option value="new">新規の人数 × 単価（初期費用など）</option></select></label>'
      +'<div class="bnote-r"><label>開始時の利用者（人）<input data-bf="c0" type="number" step="1"></label><label>毎月の新規（人）<input data-bf="cnew" type="number" step="1"></label></div>'
      +'<div class="bnote-r"><label>毎月の利用中止（人）<input data-bf="cstop" type="number" step="1"></label><label>中止を見込む月から<input data-bf="cstopFrom" type="month"></label></div>'
      +'<div class="bnote-r"><label>稼働（時間/利用者・月）<input data-bf="hpu" type="number" step="0.1"></label><label>稼働（時間/新規1人）<input data-bf="hpnew" type="number" step="0.1"></label></div>'
      +'<p class="bprev">このときの「月額」は1人あたりの単価（万円）です</p></details>'
      +'<div class="bnote-r"><label>人数など（開始時）<input data-bf="qty" type="number" step="1" inputmode="numeric"></label><label>毎月の増加<input data-bf="qinc" type="number" step="1" inputmode="numeric"></label></div>'
      +'<div class="bnote-r"><label>単位<input data-bf="unit" type="text" maxlength="10" placeholder="人・件・棟"></label><label>1単位の稼働（時間/月）<input data-bf="hpq" type="number" step="0.1" inputmode="decimal"></label></div>'
      +'<label class="bchk"><input data-bf="tax" type="checkbox"> 消費税10%がかかる（月額は税抜で入力）</label><p class="bprev"></p>'
      +'<label>事業名・相手先<input data-bf="n" type="text" maxlength="200" placeholder="例：医療法人〇〇 訪看コンサル"></label>'
      +'<div class="bnote-r"><label>開始月<input data-bf="from" type="month" min="'+BP0+'" max="'+BP1+'"></label><label>終了月<input data-bf="to" type="month" min="'+BP0+'" max="'+BP1+'"></label></div>'
      +'<label>メモ（前提など）<textarea data-bf="note" rows="2" maxlength="500"></textarea></label>'
      +'<p class="bnote-err" aria-live="polite"></p>'
      +'<div class="bnote-b">'+(mode==='edit'?'<button type="button" class="btn danger" data-bdel>削除</button>':'<span></span>')+'<span><button type="button" class="btn" data-bclose>やめる</button> <button type="button" class="btn primary" data-bsave>保存</button></span></div>';
    function prev(){var m=+el.querySelector('[data-bf=m]').value||0,t=el.querySelector('[data-bf=tax]').checked;el.querySelector('.bprev').textContent=t?'税込 月'+num1(m*1.1)+'万円で表示されます':'入力した金額のまま表示されます';}
    function fill(x){['k','n','m','inc','qty','qinc','unit','hpq','hpu','bill','c0','cnew','cstop','cstopFrom','hpnew','from','to','note'].forEach(function(f){el.querySelector('[data-bf='+f+']').value=x[f]==null||x[f]===0?(f==='m'&&x[f]===0?0:''):x[f];});el.querySelector('[data-bf=tax]').checked=!!x.tax;prev();}
    fill(l);
    if(mode==='copy')el.querySelector('[data-bf=n]').value=l.n+'（コピー）';
    el.addEventListener('input',function(e){if(e.target.dataset.bf==='m'||e.target.dataset.bf==='tax')prev();});
    el.addEventListener('change',function(e){if(e.target.dataset.bf==='tax')prev();});
    var cp=el.querySelector('[data-bf=copy]');
    if(cp)cp.addEventListener('change',function(){if(!cp.value)return;var p=cp.value.split('|'),src=findLine(p[0],p[1]);if(src){fill(src);el.querySelector('[data-bf=n]').select();}});
    document.body.appendChild(el);
    var r=anchor&&anchor.getBoundingClientRect(), w=Math.min(360,window.innerWidth-24);
    el.style.width=w+'px';
    var left=r?Math.min(Math.max(12,r.right-w),window.innerWidth-w-12):(window.innerWidth-w)/2;
    var top=r?r.bottom+8:80; if(top+el.offsetHeight>window.innerHeight-12)top=Math.max(12,(r?r.top:window.innerHeight)-el.offsetHeight-8);
    el.style.left=left+'px'; el.style.top=top+'px';
    note={el:el,bid:bid,lid:mode==='edit'?l.id:null};
    (cp||el.querySelector('[data-bf=n]')).focus();
    el.addEventListener('keydown',function(e){if(e.key==='Escape')closeNote();});
    el.addEventListener('click',async function(e){
      if(e.target.closest('[data-bclose]')){closeNote();return;}
      var del=e.target.closest('[data-bdel]'), save=e.target.closest('[data-bsave]');
      if(!del&&!save)return;
      var lines=b.lines.map(function(x){return JSON.parse(JSON.stringify(x));}), err=el.querySelector('.bnote-err');
      if(del){if(del.dataset.armed!=='1'){del.dataset.armed='1';del.textContent='本当に削除';return;}lines=lines.filter(function(x){return x.id!==note.lid;});}
      else{
        var v={};['k','n','m','from','to','note'].forEach(function(f){v[f]=el.querySelector('[data-bf='+f+']').value.trim();});v.tax=el.querySelector('[data-bf=tax]').checked;v.inc=Math.round((+el.querySelector('[data-bf=inc]').value||0)*10)/10;v.qty=+el.querySelector('[data-bf=qty]').value||0;v.qinc=+el.querySelector('[data-bf=qinc]').value||0;v.unit=el.querySelector('[data-bf=unit]').value.trim();v.hpq=+el.querySelector('[data-bf=hpq]').value||0;v.hpu=+el.querySelector('[data-bf=hpu]').value||0;['bill','cstopFrom'].forEach(function(f){v[f]=el.querySelector('[data-bf='+f+']').value;});['c0','cnew','cstop','hpnew'].forEach(function(f){v[f]=+el.querySelector('[data-bf='+f+']').value||0;});
        if(!v.n){err.textContent='事業名を入力してください';el.querySelector('[data-bf=n]').focus();return;}
        if(v.m===''||isNaN(+v.m)){err.textContent='月額を数字で入力してください';el.querySelector('[data-bf=m]').focus();return;}
        if(!v.from||!v.to||v.from>v.to){err.textContent='開始月と終了月を確認してください';return;}
        v.m=Math.round(+v.m*10)/10;
        if(note.lid){lines=lines.map(function(x){return x.id===note.lid?Object.assign(x,v):x;});}
        else{v.id='bl'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);lines.push(v);}
      }
      try{await api('PUT','/api/budgets/'+bid,{lines:lines});budOpen[bid]=true;closeNote();setStatus('予算を保存しました');await load();}catch(x){fail(x);}
    });
  }
  function openActual(bid,ym,anchor){
    closeNote();var b=budgets.filter(function(x){return x.id===bid;})[0];if(!b)return;var a=act(b,ym)||{};
    var el=document.createElement('div');el.className='bnote';el.setAttribute('role','dialog');el.setAttribute('aria-label','実績の入力');
    el.innerHTML='<div class="bnote-h"><b>'+ymJ(ym)+'の実績</b><span>'+esc(b.name)+'</span><button type="button" class="bx" data-bclose aria-label="閉じる">×</button></div>'
      +'<p class="bprev">予算：売上 '+num1(budMonth(b,'rev',ym))+'万円／支出 '+num1(budMonth(b,'exp',ym))+'万円（税込）</p>'
      +'<div class="bnote-r"><label>売上（万円・税込）<input data-af="rev" type="number" step="0.1" inputmode="decimal"></label><label>支出（万円・税込）<input data-af="exp" type="number" step="0.1" inputmode="decimal"></label></div>'
      +'<label>メモ<textarea data-af="note" rows="2" maxlength="500" placeholder="例：レジデンス 2日分、慈誠会 12月分"></textarea></label>'
      +'<p class="bnote-err" aria-live="polite"></p>'
      +'<div class="bnote-b">'+(a.id?'<button type="button" class="btn danger" data-adel>消す</button>':'<span></span>')+'<span><button type="button" class="btn" data-bclose>やめる</button> <button type="button" class="btn primary" data-asave>保存</button></span></div>';
    el.querySelector('[data-af=rev]').value=a.rev==null?'':a.rev;el.querySelector('[data-af=exp]').value=a.exp==null?'':a.exp;el.querySelector('[data-af=note]').value=a.note||'';
    document.body.appendChild(el);
    var r=anchor.getBoundingClientRect(),w=Math.min(340,window.innerWidth-24);el.style.width=w+'px';
    el.style.left=Math.min(Math.max(12,r.left-w/2),window.innerWidth-w-12)+'px';var top=r.bottom+8;if(top+el.offsetHeight>window.innerHeight-12)top=Math.max(12,r.top-el.offsetHeight-8);el.style.top=top+'px';
    note={el:el,bid:bid,lid:null};el.querySelector('[data-af=rev]').focus();
    el.addEventListener('keydown',function(e){if(e.key==='Escape')closeNote();});
    el.addEventListener('click',async function(e){
      if(e.target.closest('[data-bclose]')){closeNote();return;}
      var del=e.target.closest('[data-adel]'),save=e.target.closest('[data-asave]');if(!del&&!save)return;
      var body={rev:null,exp:null,note:''};
      if(save){var rv=el.querySelector('[data-af=rev]').value.trim(),ev=el.querySelector('[data-af=exp]').value.trim();
        if((rv&&isNaN(+rv))||(ev&&isNaN(+ev))){el.querySelector('.bnote-err').textContent='数字で入力してください';return;}
        body={rev:rv===''?null:+rv,exp:ev===''?null:+ev,note:el.querySelector('[data-af=note]').value.trim()};}
      try{await api('PUT','/api/actuals/'+bid+'/'+ym,body);budOpen[bid]=true;closeNote();setStatus('実績を保存しました');await load();}catch(x){fail(x);}
    });
  }
  function closeNote(){if(note&&note.el)note.el.remove();note=null;}

  /* ---------- 目標ツリー ---------- */
  var PEOPLE=['大下甚','伊藤晋','森久保康希'], gsel='大下甚';
  try{gsel=localStorage.getItem('todo-gsel')||gsel;if(PEOPLE.indexOf(gsel)<0)gsel='大下甚';}catch(e){}
  function goalOf(id){return goals[id]||{id:id,role:'',ideal:'',income:null,year:'',tree:[]};}
  function gnFind(arr,id,par){for(var i=0;i<arr.length;i++){if(arr[i].id===id)return {n:arr[i],arr:arr,i:i,par:par};var r=gnFind(arr[i].kids||[],id,arr[i]);if(r)return r;}return null;}
  function bud(id){return budgets.filter(function(b){return b.id===id;})[0];}
  var gEdit=false;
  function coShort(s){return String(s||'').replace(/^(株式会社|NPO法人|特定非営利活動法人)\s*/,'');}
  function gnLink(n){
    var out='';
    if(n.co==='*'){var t={r:0,e:0,p:0};budgets.forEach(function(b){var x=budTotals(b);t.r+=x.r;t.e+=x.e;t.p+=x.p;});
      out+='<span class="gm"><span class="gco">グループ全体</span>売上 <b>'+yen(t.r)+'</b>万円<i>利益 <b class="'+(t.p<0?'neg':'pos')+'">'+yen(t.p)+'</b>万円</i></span>';}
    else if(n.co){var b=bud(n.co);if(b){
      var who='<span class="gco">'+esc(coShort(b.name))+'</span>';
      if(n.line){var l=b.lines.filter(function(x){return x.id===n.line;})[0];
        if(l)out+='<span class="gm">'+who+(l.k==='exp'?'支出 ':'売上 ')+'<b>'+yen(lineYear(l))+'</b>万円</span>';}
      else{var t2=budTotals(b),y=yojitsu(b);
        out+='<span class="gm">'+who+'売上 <b>'+yen(t2.r)+'</b>万円<i>利益 <b class="'+(t2.p<0?'neg':'pos')+'">'+yen(t2.p)+'</b>万円</i>'+(y?'<i class="ga">実績 '+yen(y.ar)+'（'+y.n+'か月）</i>':'')+'</span>';}
    }}
    if(n.g&&groups[n.g]){var all=Object.keys(tasks).filter(function(k){return tasks[k].g===n.g;}),dn=all.filter(function(k){return tasks[k].done;}).length;
      out+='<span class="gm gt" title="'+esc(groups[n.g].name)+'">TODO <span class="gbarm"><i style="width:'+(all.length?dn/all.length*100:0)+'%"></i></span><b>'+dn+'/'+all.length+'</b></span>';}
    return out;
  }
  function splitPeriod(t){var m=String(t).match(/^(.*?)[（(]([^（()）]*\d{4}[^（()）]*)[）)]\s*$/);return m?{t:m[1],p:m[2]}:{t:t,p:''};}
  var NOWYM=ymd(today).slice(0,7);
  function dueChip(n){if(!n.due)return '';var late=!n.done&&n.due<NOWYM;return '<span class="gdue'+(n.done?' ok':late?' late':'')+'">'+(n.done?'完了 ':late?'期限切れ ':'')+ymJ(n.due)+'</span>';}
  function gGoal(n){return n.goal?'<p class="ggoal"><em>ゴール</em>'+esc(n.goal)+'</p>':'';}
  function gnActs(arr){
    if(!arr||!arr.length)return '';
    return '<ul class="gact">'+arr.map(function(n){var L=gnLink(n);
      return '<li class="'+(n.done?'done':'')+'"><div class="gal">'+dueChip(n)+'<span class="gtt">'+esc(n.t)+'</span>'+(gEdit?gActs(n.id,false):'')+'</div>'
        +(n.goal?'<div class="gag">'+esc(n.goal)+'</div>':'')+(L?'<div class="gms">'+L+'</div>':'')+gnActs(n.kids)+'</li>';}).join('')+'</ul>';
  }
  function gActs(id,step){return '<span class="gacts"><button type="button" data-gn="'+esc(id)+'">修正</button><button type="button" data-gnadd="'+esc(id)+'">＋ '+(step?'追加':'下に追加')+'</button><button type="button" class="del" data-gndel="'+esc(id)+'">削除</button></span>';}
  function incomeTxt(g){return g.income!=null&&g.income!==''?yen(+g.income)+'万円'+(g.year?'（'+esc(g.year)+'年）':''):'未記入';}
  function rGoal(){
    var G=goalOf('_group'), cur=goalOf(gsel), cw=canWrite;
    var h='<section class="goals">'
      +'<div class="gvision"><em>グループの理想</em>'+(cw&&gEdit?'<button type="button" class="gvtxt" data-gperson="_group">':'<p class="gvtxt">')+(G.ideal?esc(G.ideal):'<span class="gnone">未記入</span>')+(cw&&gEdit?'</button>':'</p>')
      +'</div>'
      +'<div class="gpeople" role="tablist">'+PEOPLE.map(function(p){var g=goalOf(p);
        return '<button type="button" role="tab" class="gp" data-gsel="'+esc(p)+'" aria-selected="'+(p===gsel)+'"><span class="gpn">'+esc(p)+(g.role?'<small>'+esc(g.role)+'</small>':'')+'</span>'
          +'<span class="gpi">'+(g.ideal?esc(g.ideal):'目指す姿：未記入')+'</span></button>';}).join('')+'</div>'
      +'<div class="ghero"><div class="ghero-m"><em>'+esc(gsel)+'が目指す姿</em><p>'+(cur.ideal?esc(cur.ideal):'<span class="gnone">未記入</span>')+'</p></div>'
      +'<div class="ghero-y"><em>目標年収</em><b>'+incomeTxt(cur)+'</b></div>'
      +(cw&&gEdit?'<button type="button" class="btn ghost" data-gperson="'+esc(gsel)+'">目指す姿・年収を修正</button>':'')+'</div>'
      +'<div class="gplanh"><h3>そのためにやっていくこと</h3>'+(cw?'<button type="button" class="btn '+(gEdit?'primary':'ghost')+' gedit" data-gedit>'+(gEdit?'編集を終える':'追加・修正・削除する')+'</button>':'')+'<div class="bsel" role="group" aria-label="数字の期間">'+Object.keys(BRANGES).map(function(k){return '<button type="button" data-bsel="'+k+'" aria-pressed="'+(k===bsel)+'">'+BRANGES[k][2].replace(/（.*$/,'')+'</button>';}).join('')+'</div></div>';
    if(!cur.tree.length&&!gEdit)h+='<p class="gempty">まだ入力されていません。'+(cw?'「編集する」から追加できます。':'')+'</p>';
    else{
      h+='<ol class="gsteps">'+cur.tree.map(function(n,i){var sp=splitPeriod(n.t);
        return '<li class="gstep"><button type="button" class="gside" data-ginfo="'+esc(n.id)+'"><span class="gsh"><span class="gno">STEP '+(i+1)+'</span>'+(sp.p?'<span class="gper">'+esc(sp.p)+'</span>':'')+'</span>'
          +'<span class="gst">'+esc(sp.t)+'</span>'+(n.s?'<span class="gone">'+esc(n.s)+'</span>':'')+'<span class="gmore">詳しく</span></button>'
          +'<div class="gtiles">'+(n.kids||[]).map(function(c){var nx=nextDue(c);
            return '<button type="button" class="gtile'+(c.done?' done':'')+'" data-ginfo="'+esc(c.id)+'"><span class="gtn">'+esc(c.t)+'</span>'+(c.s?'<span class="gone">'+esc(c.s)+'</span>':'')+(nx?'<span class="gnext">'+nx+'</span>':'')+'</button>';}).join('')
          +(gEdit?'<button type="button" class="gaddk" data-gnadd="'+esc(n.id)+'">＋ 追加</button>':'')+'</div></li>';}).join('')
        +(gEdit?'<li class="gstep gnew"><button type="button" class="gaddk" data-gnadd="">＋ STEPを追加</button></li>':'')+'</ol>';
    }
    h+='<p class="gfoot">四角を押すと詳しい内容が出ます。数字は予実の'+esc(BRANGES[bsel][2])+'の予算（万円・税込）。</p></section>';
    app.innerHTML=h;
  }
  function flat(n,out){(n.kids||[]).forEach(function(k){if(k.due)out.push(k);flat(k,out);});return out;}
  function nextDue(n){var a=flat(n,[]).filter(function(k){return !k.done;}).sort(function(x,y){return x.due<y.due?-1:1;})[0];if(!a)return '';var late=a.due<NOWYM;return '<em class="'+(late?'late':'')+'">'+(late?'期限切れ':'次')+' '+ymJ(a.due)+'</em>'+esc(a.t);}
  function openGInfo(id,anchor){
    closeNote();var f=gnFind(goalOf(gsel).tree||[],id,null);if(!f)return;var n=f.n,sp=splitPeriod(n.t),L=gnLink(n),cw=canWrite&&gEdit;
    var el=document.createElement('div');el.className='bnote ginfo';el.setAttribute('role','dialog');
    el.innerHTML='<div class="bnote-h"><b>'+esc(sp.t)+'</b>'+(sp.p?'<span>'+esc(sp.p)+'</span>':'')+'<button type="button" class="bx" data-bclose aria-label="閉じる">×</button></div>'
      +'<div class="ginb">'+(n.s?'<p class="gone">'+esc(n.s)+'</p>':'')+gGoal(n)+(n.due?'<p class="gi"><em>期限</em>'+dueChip(n)+'</p>':'')+(L?'<div class="gms">'+L+'</div>':'')
      +(n.note?'<p class="gnote2">'+esc(n.note)+'</p>':'')
      +((n.kids||[]).length?'<h5>やること</h5>'+gnActs(n.kids):'')+'</div>'
      +(cw?'<div class="bnote-b">'+gActs(n.id,false)+'</div>':'');
    document.body.appendChild(el);
    var w=Math.min(440,window.innerWidth-24),r=anchor.getBoundingClientRect();el.style.width=w+'px';
    el.style.left=Math.min(Math.max(12,r.left),window.innerWidth-w-12)+'px';
    var top=r.bottom+6;if(top+el.offsetHeight>window.innerHeight-12)top=Math.max(12,window.innerHeight-el.offsetHeight-12);el.style.top=top+'px';
    note={el:el};el.querySelector('.bx').focus();
    el.addEventListener('keydown',function(e){if(e.key==='Escape')closeNote();});
    el.addEventListener('click',function(e){if(e.target.closest('[data-bclose]')){closeNote();return;}var b=e.target.closest('[data-gn],[data-gnadd],[data-gndel]');if(!b)return;e.stopPropagation();gAction(b);});
  }
  function gAction(b){
    if(b.dataset.gndel!=null&&b.hasAttribute('data-gndel')){
      if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='もう一度押すと削除';return;}
      var tr=JSON.parse(JSON.stringify(goalOf(gsel).tree||[])),fd=gnFind(tr,b.dataset.gndel,null);if(fd){fd.arr.splice(fd.i,1);closeNote();saveGoal(gsel,{tree:tr}).then(function(){setStatus('削除しました');return load();}).catch(fail);}return;}
    if(b.hasAttribute('data-gnadd')){openNode(b.dataset.gnadd,null,b);return;}
    if(b.hasAttribute('data-gn')){openNode(null,b.dataset.gn,b);}
  }
  function placeNote(el,anchor){
    document.body.appendChild(el);
    var r=anchor&&anchor.getBoundingClientRect(), w=Math.min(380,window.innerWidth-24);
    el.style.width=w+'px';
    var left=r?Math.min(Math.max(12,r.left),window.innerWidth-w-12):(window.innerWidth-w)/2;
    var top=r?r.bottom+8:80; if(top+el.offsetHeight>window.innerHeight-12)top=Math.max(12,(r?r.top:window.innerHeight)-el.offsetHeight-8);
    el.style.left=left+'px'; el.style.top=top+'px';
    el.addEventListener('keydown',function(e){if(e.key==='Escape')closeNote();});
  }
  async function saveGoal(id,g){var o=goalOf(id);var body={role:g.role!=null?g.role:o.role,ideal:g.ideal!=null?g.ideal:o.ideal,income:g.income!==undefined?g.income:o.income,year:g.year!=null?g.year:o.year,tree:g.tree||o.tree};
    await api('PUT','/api/goals/'+encodeURIComponent(id),body);}
  function openPerson(id,anchor){
    closeNote(); var g=goalOf(id), grp=id==='_group';
    var el=document.createElement('div'); el.className='bnote'; el.setAttribute('role','dialog');
    el.innerHTML='<div class="bnote-h"><b>'+(grp?'グループの理想':'理想と目標年収')+'</b><span>'+(grp?'':esc(id))+'</span><button type="button" class="bx" data-bclose aria-label="閉じる">×</button></div>'
      +(grp?'':'<label>立場<input data-gf="role" type="text" maxlength="40" placeholder="例：代表・幹部"></label>')
      +'<label>理想（一言）<textarea data-gf="ideal" rows="3" maxlength="300"></textarea></label>'
      +(grp?'':'<div class="bnote-r"><label>目標年収（万円）<input data-gf="income" type="number" step="1" inputmode="numeric"></label><label>達成する年<input data-gf="year" type="number" min="2026" max="2060" step="1" placeholder="例：2030"></label></div>')
      +'<p class="bnote-err" aria-live="polite"></p><div class="bnote-b"><span></span><span><button type="button" class="btn" data-bclose>やめる</button> <button type="button" class="btn primary" data-gsave>保存</button></span></div>';
    ['role','ideal','income','year'].forEach(function(f){var i=el.querySelector('[data-gf='+f+']');if(i)i.value=g[f]==null?'':g[f];});
    placeNote(el,anchor); note={el:el}; el.querySelector('[data-gf=ideal]').focus();
    el.addEventListener('click',async function(e){
      if(e.target.closest('[data-bclose]')){closeNote();return;}
      if(!e.target.closest('[data-gsave]'))return;
      var v={};['role','ideal','income','year'].forEach(function(f){var i=el.querySelector('[data-gf='+f+']');if(i)v[f]=i.value.trim();});
      if(v.year&&!/^\d{4}$/.test(v.year)){el.querySelector('.bnote-err').textContent='達成する年は西暦4桁で入力してください';return;}
      if(v.income==='')v.income=null;
      try{await saveGoal(id,v);closeNote();setStatus('目標を保存しました');await load();}catch(x){fail(x);}
    });
  }
  function openNode(pid,nid,anchor){
    closeNote();
    var g=goalOf(gsel), tree=JSON.parse(JSON.stringify(g.tree||[])), f=nid?gnFind(tree,nid,null):null, n=f?f.n:{t:'',co:'',line:'',g:''};
    var coOpts='<option value="">つなげない</option><option value="*|">グループ全体</option>'+budgets.map(function(b){return '<optgroup label="'+esc(b.name)+'"><option value="'+esc(b.id)+'|">'+esc(b.name)+'（会社全体）</option>'+b.lines.map(function(l){return '<option value="'+esc(b.id+'|'+l.id)+'">'+(l.k==='exp'?'［支出］':'［売上］')+esc(l.n)+'</option>';}).join('')+'</optgroup>';}).join('');
    var gOpts='<option value="">つなげない</option>'+sortedGroups().map(function(x){return '<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>';}).join('');
    var parent=pid?gnFind(tree,pid,null):null;
    var el=document.createElement('div'); el.className='bnote'; el.setAttribute('role','dialog');
    el.innerHTML='<div class="bnote-h"><b>'+(nid?'枝を修正':'枝を追加')+'</b><span>'+esc(parent?'「'+parent.n.t+'」の下':gsel+'の理想の下')+'</span><button type="button" class="bx" data-bclose aria-label="閉じる">×</button></div>'
      +'<label>やること・目標<textarea data-gf="t" rows="2" maxlength="200" placeholder="例：病院コンサルを3件に増やす"></textarea></label>'
      +'<label>表に出す一言（短く）<input data-gf="s" type="text" maxlength="60" placeholder="例：コンサル3件で月200万円へ"></label>'
      +'<label>ゴール（数字・状態で具体的に）<textarea data-gf="goal" rows="2" maxlength="300" placeholder="例：2027年7月までに2件目の契約（月40万円）"></textarea></label>'
      +'<div class="bnote-r"><label>期限<input data-gf="due" type="month"></label><label class="bchk" style="margin-top:22px"><input data-gf="done" type="checkbox"> 完了</label></div>'
      +'<label>説明・理由（任意）<textarea data-gf="note" rows="3" maxlength="1500"></textarea></label>'
      +'<label>予実とつなぐ（数字を自動で表示）<select data-gf="co">'+coOpts+'</select></label>'
      +'<label>TODOとつなぐ（進み具合を表示）<select data-gf="g">'+gOpts+'</select></label>'
      +'<p class="bnote-err" aria-live="polite"></p><div class="bnote-b">'+(nid?'<button type="button" class="btn danger" data-gdel>削除</button>':'<span></span>')+'<span><button type="button" class="btn" data-bclose>やめる</button> <button type="button" class="btn primary" data-gsave>保存</button></span></div>';
    el.querySelector('[data-gf=t]').value=n.t||''; el.querySelector('[data-gf=co]').value=n.co?n.co+'|'+(n.line||''):''; el.querySelector('[data-gf=g]').value=n.g||'';el.querySelector('[data-gf=goal]').value=n.goal||'';el.querySelector('[data-gf=s]').value=n.s||'';el.querySelector('[data-gf=due]').value=n.due||'';el.querySelector('[data-gf=note]').value=n.note||'';el.querySelector('[data-gf=done]').checked=!!n.done;
    placeNote(el,anchor); note={el:el}; el.querySelector('[data-gf=t]').focus();
    el.addEventListener('click',async function(e){
      if(e.target.closest('[data-bclose]')){closeNote();return;}
      var del=e.target.closest('[data-gdel]'), save=e.target.closest('[data-gsave]'); if(!del&&!save)return;
      if(del){if(del.dataset.armed!=='1'){del.dataset.armed='1';del.textContent=(f.n.kids&&f.n.kids.length?'下の枝ごと削除':'本当に削除');return;}f.arr.splice(f.i,1);}
      else{var t=el.querySelector('[data-gf=t]').value.trim();if(!t){el.querySelector('.bnote-err').textContent='やること・目標を入力してください';return;}
        var cv=el.querySelector('[data-gf=co]').value.split('|'),v={t:t,co:cv[0]||'',line:cv[1]||'',g:el.querySelector('[data-gf=g]').value,goal:el.querySelector('[data-gf=goal]').value.trim(),s:el.querySelector('[data-gf=s]').value.trim(),due:el.querySelector('[data-gf=due]').value,note:el.querySelector('[data-gf=note]').value.trim(),done:el.querySelector('[data-gf=done]').checked};
        if(f)Object.assign(f.n,v);else{v.id='gn'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);v.kids=[];if(parent){parent.n.kids=parent.n.kids||[];parent.n.kids.push(v);}else tree.push(v);}}
      try{await saveGoal(gsel,{tree:tree});closeNote();setStatus('目標を保存しました');await load();}catch(x){fail(x);}
    });
  }
  /* ---------- 地図（Google マイマップ。URLはログイン後にだけ取得） ---------- */
  var SMAP=null;
  function rMap(){
    if(!SMAP){app.innerHTML='<p class="gempty">地図を読み込んでいます。</p>';
      api('GET','/api/pages/staff-map').then(function(r){SMAP=JSON.parse(r.html);if(view()==='map')rMap();}).catch(function(e){if(e&&e.code==='unauthorized')return;app.innerHTML='<p class="gempty">地図が未設定です。</p>';});return;}
    var ok=function(u){return /^https:\/\/www\.google\.com\/maps\/d\//.test(u);};
    var h='<div class="smap"><div class="smap-h"><h2>'+esc(SMAP.title||'地図')+'</h2>'+(ok(SMAP.edit||'')?'<a href="'+esc(SMAP.edit)+'" target="_blank" rel="noopener">マイマップで開く（編集）</a>':'')+'</div>';
    h+=ok(SMAP.embed||'')?'<iframe src="'+esc(SMAP.embed)+'" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="'+esc(SMAP.title||'地図')+'"></iframe>':'<p>地図のURLが正しくありません。</p>';
    if(SMAP.note)h+='<p>'+esc(SMAP.note)+'</p>';
    app.innerHTML=h+'</div>';
  }

  /* ---------- NERIMA LINK プロジェクト（戦略ページ） ---------- */
  var NL=null, NLX=null, NLM={}, nlMap=null, NLMAP=null;
  function nlAll(){return NL.places.concat((NLX||[]).map(function(p){p.x=1;p.m=p.r?'estimate':'point';return p;}));}
  var NLSEC=[['nl-why','課題'],['nl-kake','区の事業'],['nl-gap','取りこぼし'],['nl-how','仕組み'],['nl-team','体制'],['nl-member','会員'],['nl-price','料金'],['nl-comp','競合'],['nl-market','市場'],['nl-map','地図'],['nl-money','収益'],['nl-plan','計画'],['nl-rule','守ること']];
  function rNerima(){
    if(!NL||!NLX){app.innerHTML='<p class="gempty">読み込み中…</p>';
      Promise.all([NL?Promise.resolve(null):api('GET','/api/pages/nerima-json'),api('GET','/api/nlplaces')]).then(function(r){if(r[0])NL=JSON.parse(r[0].html);NLX=r[1].places||[];NLM=r[1].meta||{};if(view()==='nerima')rNerima();}).catch(function(e){if(e&&e.code==='unauthorized')return;app.innerHTML='<p class="gempty">資料を読み込めませんでした。少し時間をおいて、もう一度開いてください。</p>';});return;}
    var C=NL, n=function(x){return Number(x).toLocaleString('ja-JP');};
    var secN=0, sec=function(id,no,title,sub,body){secN++;no=(secN<10?'0':'')+secN;return '<section class="nl-sec" id="'+id+'"><div class="nl-h"><span class="nl-no">'+no+'</span><h3>'+title+'</h3>'+(sub?'<p>'+sub+'</p>':'')+'</div>'+body+'</section>';};
    var h='<div class="nl">';
    h+='<header class="nl-hero"><div class="nl-kick">NERIMA LINK PROJECT</div><h2>NERIMA LINK プロジェクト</h2><p class="nl-lead">'+esc(C.lead)+'</p>'
      +'<dl class="nl-tags">'+C.tags.map(function(t){return '<div><dt>'+esc(t[0])+'</dt><dd>'+esc(t[1])+'</dd></div>';}).join('')+'</dl></header>';
    h+='<div class="nl-metrics">'+C.metrics.map(function(m){return '<div><b>'+esc(m.v)+'<small>'+esc(m.u)+'</small></b><span>'+esc(m.l)+'</span><em>'+esc(m.s)+'</em></div>';}).join('')+'</div>';
    h+='<nav class="nl-nav" aria-label="ページ内の移動">'+NLSEC.map(function(s){return '<a href="javascript:void 0" data-nljump="'+s[0]+'">'+s[1]+'</a>';}).join('')+'</nav>';
    h+=sec('nl-why','01','なぜやるのか','練馬区の公的サービスで受け止めきれない人がいる',
      '<div class="nl-why">'+C.why.map(function(w){return '<article><span>'+w.n+'</span><h4>'+esc(w.t)+'</h4><p>'+esc(w.d)+'</p></article>';}).join('')+'</div><p class="nl-callout">'+esc(C.why_note)+'</p>');
    if(C.kake){var K=C.kake, rt=K.result.reduce(function(a,r){return a+r[1];},0);
      h+=sec('nl-kake','','区の事業：ねりま架け橋プロジェクト','2026年4月から練馬区が始めた、身寄りの乏しい人への支援',
        '<p class="nl-callout">'+esc(K.lead)+'</p>'
        +'<div class="nl-facts">'+K.facts.map(function(f){return '<div><b>'+esc(f[0])+'</b><span>'+esc(f[1])+'</span><em>'+esc(f[2])+'</em></div>';}).join('')+'</div>'
        +'<div class="nl-two">'+K.programs.map(function(p){return '<article class="nl-prog"><div><em>'+esc(p.w)+'</em><span class="fee">'+esc(p.fee)+'</span></div><h4>'+esc(p.t)+'</h4><p>'+esc(p.d)+'</p></article>';}).join('')+'</div>'
        +'<div class="nl-flow"><div class="f-top"><b>'+esc(K.flow.top[0])+'</b><small>'+esc(K.flow.top[1])+'</small></div><i class="f-v"></i>'
        +'<div class="f-mid"><b>'+esc(K.flow.mid[0])+'</b><small>'+esc(K.flow.mid[1])+'</small></div><i class="f-split"></i>'
        +'<div class="f-row"><div class="f-l"><b>'+esc(K.flow.left[0])+'</b><small>'+esc(K.flow.left[1])+'</small></div><div class="f-r"><b>'+esc(K.flow.right[0])+'</b><small>'+esc(K.flow.right[1])+'</small></div></div>'
        +'<i class="f-v dash"></i><div class="f-ours"><b>'+esc(K.flow.ours[0])+'</b><small>'+esc(K.flow.ours[1])+'</small></div></div>'
        +'<h4 class="nl-sub">そなえ・あんしん365 を使える人（8つすべてを満たす）</h4><ol class="nl-conds">'+K.conds.map(function(c){return '<li>'+esc(c)+'</li>';}).join('')+'</ol>'
        +'<h4 class="nl-sub">料金と預託金</h4><table class="nl-tbl l"><thead><tr><th>区分</th><th>内容</th><th>利用料</th><th>預託金</th></tr></thead><tbody>'+K.fees.map(function(f){return '<tr class="'+(f[0]==='非対応'?'ng':'')+'"><th>'+esc(f[0])+'</th><td>'+esc(f[1])+'</td><td>'+esc(f[2])+'</td><td>'+esc(f[3])+'</td></tr>';}).join('')+'</tbody></table>'
        +'<details class="nl-more"><summary>区・社協のほかの支援制度</summary><table class="nl-tbl l"><tbody>'+K.other.map(function(o){return '<tr><th>'+esc(o[0])+'</th><td>'+esc(o[1])+'</td><td>'+esc(o[2])+'</td></tr>';}).join('')+'</tbody></table></details>');
      h+=sec('nl-gap','','取りこぼされる人と、NERIMA LINK が受け持つところ','相談85件のうち、対象外が42件。審査を通ったのは2件',
        '<div class="nl-stack">'+K.result.map(function(r){return '<i style="width:'+(r[1]/rt*100)+'%;background:'+r[2]+'" title="'+esc(r[0])+'"></i>';}).join('')+'</div>'
        +'<div class="nl-stackl">'+K.result.map(function(r){return '<span><i style="background:'+r[2]+'"></i>'+esc(r[0])+' <b>'+r[1]+'件</b>（'+(r[1]/rt*100).toFixed(1)+'%）</span>';}).join('')+'</div>'
        +'<div class="nl-two" style="margin-top:14px"><div><h4>対象外になった主な理由</h4><ul class="nl-chips r">'+K.reasons.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul><p class="nl-mini">'+esc(K.result_note)+'</p>'
        +'<details class="nl-more"><summary>月別の相談件数（2026年4〜6月）と過去の相談者数</summary>'+K.monthly.map(function(m){return '<h5>'+esc(m[0])+'</h5><table class="nl-tbl"><thead><tr><th></th><th>4月</th><th>5月</th><th>6月</th><th>計</th></tr></thead><tbody>'+m[1].map(function(r,i){return '<tr><th>'+esc(K.monthly_rows[i])+'</th>'+r.map(function(v,j){return '<td>'+(j===3?'<b>'+v+'</b>':v)+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table>';}).join('')
        +'<h5>過去の相談者数（実人数）</h5><table class="nl-tbl"><thead><tr><th></th><th>終活相談全体</th><th>終身支援に類する相談</th></tr></thead><tbody>'+K.years.map(function(y){return '<tr><th>'+y[0]+'</th><td>'+y[1]+'</td><td>'+y[2]+'</td></tr>';}).join('')+'</tbody></table></details></div>'
        +'<div><h4>区・社協と NERIMA LINK の違い</h4><div class="nl-cmp s"><div class="hd"><span></span><span>区・社協</span><span>NERIMA LINK</span></div>'+K.gap.map(function(r){return '<div><span>'+esc(r[0])+'</span><span>'+esc(r[1])+'</span><span>'+esc(r[2])+'</span></div>';}).join('')+'</div></div></div>'
        +'<h4 class="nl-sub">区と協定を結んだ民間の2団体（競合であり、連携先の候補）</h4><div class="nl-two">'+K.partners.map(function(p){return '<article class="nl-prog p"><h4><a href="'+esc(p.u)+'" target="_blank" rel="noopener">'+esc(p.n)+'</a></h4><p>'+esc(p.r)+'</p><details><summary>'+esc(p.mt)+'</summary><ul>'+p.m.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul></details></article>';}).join('')+'</div><p class="nl-mini">'+esc(K.partner_note)+'</p>'
        +'<div class="nl-two" style="margin-top:16px"><div><h4>区・社協との面談で聞くこと</h4><ul class="nl-list q">'+K.asks.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul></div><div><h4>窓口</h4><p class="nl-callout" style="margin-top:0">'+esc(K.window)+'</p>'
        +'<p class="nl-src" style="border:0;margin-top:8px;padding-top:0">出典：'+K.sources.map(function(x){return '<a href="'+esc(x[1])+'" target="_blank" rel="noopener">'+esc(x[0])+'</a>';}).join('')+'</p></div></div>');
    }
    h+=sec('nl-how','02','どう動くのか','平常時は無料の情報でつながり、必要なときに必要な契約だけ',
      '<ol class="nl-steps">'+C.steps.map(function(s){return '<li><span>'+s.n+'</span><b>'+esc(s.t)+'</b><p>'+esc(s.d)+'</p></li>';}).join('')+'</ol>'
      +'<div class="nl-hub"><div class="nl-side">'+C.hub.side.map(function(x){return '<div><b>'+esc(x[0])+'</b><small>'+esc(x[1])+'</small></div>';}).join('')+'</div>'
      +'<div class="nl-core"><b>'+esc(C.hub.center[0])+'</b><small>'+esc(C.hub.center[1])+'</small><small>'+esc(C.hub.center[2])+'</small></div>'
      +'<div class="nl-around">'+C.hub.around.map(function(x){return '<div><b>'+esc(x[0])+'</b><small>'+esc(x[1])+'</small></div>';}).join('')+'</div></div>');
    h+=sec('nl-team','03','誰が何をするのか','契約・責任・会計は法人ごとに分ける',
      '<div class="nl-roles">'+C.roles.map(function(r){return '<div><em>'+esc(r.r)+'</em><b>'+esc(r.n)+'</b><p>'+esc(r.d)+'</p></div>';}).join('')+'</div>');
    h+=sec('nl-member','04','会員になると何があるのか','個人も法人も、基本の登録は無料',
      '<div class="nl-two"><div><h4>個人会員（無料）<small>本人確認済み</small></h4><ul class="nl-chips">'+C.personal.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul></div>'
      +'<div><h4>法人会員（無料）<small>法人番号・担当者を確認</small></h4><ul class="nl-chips c2">'+C.corporate.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul></div></div>');
    h+=sec('nl-price','05','有料のサービスと料金案','使ったときだけ払う。料金は仮置き',
      '<div class="nl-price">'+C.prices.map(function(p){return '<div><span>'+esc(p[0])+'</span><b class="'+(p[1]==='0円'?'free':'')+'">'+esc(p[1])+'</b></div>';}).join('')+'</div>');
    h+=sec('nl-comp','06','区の終身サポートとの違い','行政の代わりではなく、対象外と足りない部分を受け持つ',
      '<div class="nl-cmp"><div class="hd"><span></span><span>練馬区社協<br><small>そなえ・あんしん365</small></span><span>NERIMA LINK</span></div>'+C.compare.map(function(r){return '<div><span>'+esc(r[0])+'</span><span>'+esc(r[1])+'</span><span>'+esc(r[2])+'</span></div>';}).join('')+'</div>');
    var mx=Math.max.apply(null,C.districts.map(function(d){return d[1];}));
    h+=sec('nl-market','07','どこから攻めるのか','練馬区の医療・介護資源 1,899件（令和7年度調査）',
      '<div class="nl-two"><div><h4>地区別の件数</h4>'+C.districts.map(function(d,i){return '<div class="nl-bar"><span>'+esc(d[0])+'</span><i><u style="width:'+(d[1]/mx*100)+'%"'+(i===0?' class="hot"':'')+'></u></i><b>'+n(d[1])+'</b></div>';}).join('')+'<p class="nl-callout">'+esc(C.focus)+'</p></div>'
      +'<div><h4>種別 × 地区</h4><table class="nl-tbl"><thead><tr><th></th><th>練馬</th><th>光が丘</th><th>石神井</th><th>大泉</th><th>計</th></tr></thead><tbody>'+C.biz.map(function(r){return '<tr><th>'+esc(r[0])+'</th>'+r.slice(1).map(function(v){return '<td>'+v+'</td>';}).join('')+'<td><b>'+(r[1]+r[2]+r[3]+r[4])+'</b></td></tr>';}).join('')+'</tbody></table></div></div>');
    h+=sec('nl-map','08','連携したい医療機関の地図','チェックで表示を切り替え。住所から位置を取得して表示',
      '<div class="nl-mapbox"><div class="nl-filter">'+'<details class="nl-add"><summary>＋ 医療機関・施設を追加</summary><form id="nlAdd"><label>法人名<input name="c" maxlength="80" placeholder="例：医療法人社団 岡田医院"></label><label>施設名<input name="n" required maxlength="80" placeholder="例：岡田医院"></label><label>住所<input name="a" required maxlength="120" placeholder="例：東京都練馬区関町北1-8-9"></label>'
      +'<label>区分<select name="k"><option value="jsk">慈誠会グループ</option><option value="home" selected>在宅クリニック・訪問診療</option><option value="hosp">基幹病院・後方支援</option><option value="care">介護・その他</option><option value="own">当社の拠点</option></select></label>'
      +'<label>訪問範囲（km・任意）<input name="r" type="number" min="0" max="30" step="0.5" placeholder="分かる場合のみ"></label><label>サイトのURL（任意）<input name="url" type="url" maxlength="300"></label><label>メモ（任意）<input name="note" maxlength="200" placeholder="例：訪問エリア、連携の状況"></label>'
      +'<p class="nl-err" aria-live="polite"></p><button type="submit" class="btn primary">住所から位置を調べて追加</button></form></details>'+nlListHTML()
+'<p class="nl-legend"><span class="lg off"></span>公式の範囲　<span class="lg est"></span>選んだ半径・概算</p><p class="nl-mini">訪問診療は、医療機関から患家まで原則16km以内（保険診療のルール）。円の内側でも受け入れを保証するものではない。実際の訪問可否は各医療機関に確認する。</p></div><div id="nlMap" class="nl-mapc"></div></div>');
    var tot=[0,0,0];C.revenue.forEach(function(r){tot[0]+=r[1];tot[1]+=r[2];tot[2]+=r[3];});var rmx=Math.max.apply(null,C.revenue.map(function(r){return r[2];}));
    h+=sec('nl-money','09','どれくらいの事業になるのか','標準ケースで年間 約'+n(tot[1])+'万円（複数法人の単純合計）',
      '<div class="nl-two"><div><table class="nl-tbl r"><thead><tr><th>年間売上（万円）</th><th>小規模</th><th>標準</th><th>拡大</th></tr></thead><tbody>'+C.revenue.map(function(r){return '<tr><th>'+esc(r[0])+'<i class="nl-sp" style="width:'+(r[2]/rmx*100)+'%"></i></th><td>'+n(r[1])+'</td><td><b>'+n(r[2])+'</b></td><td>'+n(r[3])+'</td></tr>';}).join('')+'<tr class="sum"><th>合計</th><td>'+n(tot[0])+'</td><td><b>'+n(tot[1])+'</b></td><td>'+n(tot[2])+'</td></tr></tbody></table><p class="nl-mini">'+esc(C.rev_note)+'</p></div>'
      +'<div><h4>会員ネットワークの試算<small>数字を変えると再計算</small></h4><div class="nl-calc">'+[['nm','個人会員数','30000'],['nr','年間の有料利用率（%）','5'],['nu','利用者1人の年間売上（円）','30000'],['nc','有料の法人契約数','100'],['nf','法人の月額（円）','10000']].map(function(f){return '<label>'+f[1]+'<input type="number" min="0" id="nl_'+f[0]+'" value="'+f[2]+'"></label>';}).join('')+'</div><div class="nl-res" id="nlRes"></div>'
      +'<h4 style="margin-top:16px">GMSの運営体制（月額の増分費用）</h4><div class="nl-price">'+C.ops.map(function(o){return '<div><span>'+esc(o[0])+'</span><b>'+o[1]+'万円</b></div>';}).join('')+'</div><p class="nl-mini">'+esc(C.ops_note)+'</p></div></div>');
    h+=sec('nl-plan','10','いつ、何をするのか','2027年末にモデルとして完成したかを判断する',
      '<ol class="nl-time">'+C.timeline.map(function(t,i){return '<li class="'+(i===0?'now':'')+'"><em>'+esc(t.p)+'</em><b>'+esc(t.t)+'</b><p>'+esc(t.d)+'</p></li>';}).join('')+'</ol>'
      +'<div class="nl-two"><div><h4>KPI</h4><table class="nl-tbl"><thead><tr><th></th><th>初年度</th><th>中期</th></tr></thead><tbody>'+C.kpi.map(function(k){return '<tr><th>'+esc(k[0])+'</th><td><b>'+esc(k[1])+'</b></td><td>'+esc(k[2])+'</td></tr>';}).join('')+'</tbody></table></div>'
      +'<div><h4>最初に会う相手</h4><div class="nl-who">'+C.contacts.map(function(c){return '<div><b>'+esc(c[0])+'</b><small>'+esc(c[1])+'</small><p>'+esc(c[2])+'</p></div>';}).join('')+'</div></div></div>');
    h+=sec('nl-rule','11','守ること・まだ決まっていないこと','',
      '<div class="nl-two"><div><h4>守ること</h4><ul class="nl-list ok">'+C.rules.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul></div><div><h4>まだ確認できていないこと</h4><ul class="nl-list q">'+C.open.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul></div></div>'
      +'<p class="nl-src">出典：'+C.sources.map(function(s){return '<a href="'+esc(s[1])+'" target="_blank" rel="noopener">'+esc(s[0])+'</a>';}).join('')+'<br>数値は2026年までの調査時点のもの。料金・売上・KPIは仮説で、実績ではない。</p>');
    h+='</div>';
    app.innerHTML=h;
    nlCalc(); nlMapInit();
  }
  function nlGeocode(a){return fetch('https://msearch.gsi.go.jp/address-search/AddressSearch?q='+encodeURIComponent(a)).then(function(r){return r.json();}).then(function(j){if(!j||!j[0])throw 0;var c=j[0].geometry.coordinates;return [c[1],c[0]];});}
  document.addEventListener('submit',function(e){
    if(!e.target||e.target.id!=='nlAdd')return;e.preventDefault();
    var f=e.target,err=f.querySelector('.nl-err'),bt=f.querySelector('button'),v=function(k){return (f.elements[k].value||'').trim();};
    err.textContent='';bt.disabled=true;
    nlGeocode(v('a')).then(function(ll){
      return api('POST','/api/nlplaces',{c:v('c'),n:v('n'),a:v('a'),k:v('k'),r:v('r'),url:v('url'),note:v('note'),lat:ll[0],lng:ll[1]});
    },function(){throw {code:'geo'};}).then(function(){NLX=null;setStatus('地図に追加しました');rNerima();setTimeout(function(){var m=document.getElementById('nl-map');if(m)m.scrollIntoView();},300);})
    .catch(function(x){bt.disabled=false;err.textContent=x&&x.code==='geo'?'住所から位置を取れませんでした。都道府県から番地まで入れてください':'追加できませんでした。入力を確認して、もう一度お試しください';});
  });
  function nlCalc(){
    var v=function(k){var e=document.getElementById('nl_'+k);return e?Math.max(0,Number(e.value)||0):0;};var r=document.getElementById('nlRes');if(!r)return;
    var a=v('nm')*Math.min(100,v('nr'))/100*v('nu'),b=v('nc')*v('nf')*12,f=function(x){return Math.round(x/10000).toLocaleString('ja-JP')+'万円';};
    r.innerHTML='<div><span>個人</span><b>'+f(a)+'</b></div><div><span>法人</span><b>'+f(b)+'</b></div><div class="t"><span>年間合計</span><b>'+f(a+b)+'</b></div>';
  }
  function loadLeaflet(cb){
    if(window.L)return cb();
    var c=document.createElement('link');c.rel='stylesheet';c.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';document.head.appendChild(c);
    var s=document.createElement('script');s.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';s.onload=cb;s.onerror=function(){var m=document.getElementById('nlMap');if(m)m.innerHTML='<p class="gempty">地図を読み込めませんでした。左の一覧で所在地を確認できます。</p>';};document.head.appendChild(s);
  }
  var nlGeo={};try{nlGeo=JSON.parse(localStorage.getItem('todo-nlgeo')||'{}');}catch(e){}
  function nlMapInit(){
    var el=document.getElementById('nlMap');if(!el)return;
    NLMAP=null;nlOFM(el);
  }
  function loadMapLibre(cb,fail){
    if(window.maplibregl)return cb();
    var c=document.createElement('link');c.rel='stylesheet';c.href='https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css';document.head.appendChild(c);
    var s=document.createElement('script');s.src='https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js';s.onload=cb;s.onerror=fail;document.head.appendChild(s);
  }
  function nlCirclePoly(lat,lng,km){var pts=[],R=6371,n=72;for(var k=0;k<=n;k++){var t=k/n*2*Math.PI,dLat=km/R*Math.cos(t)*180/Math.PI,dLng=km/R*Math.sin(t)*180/Math.PI/Math.cos(lat*Math.PI/180);pts.push([lng+dLng,lat+dLat]);}return {type:'Feature',geometry:{type:'Polygon',coordinates:[pts]},properties:{}};}
  var NLCOL={jsk:'#7A00E6',home:'#0050FF',hosp:'#E6007E',care:'#00A040',own:'#FF7A00'}, NLRADS=[3,5,7,11,15,16];
  function nlPid(p){return p.x?String(p.id):'b-'+p.n;}
  function nlMeta(p){return NLM[nlPid(p)]||{};}
  function nlEff(p){var m=nlMeta(p),r=(m.r!=null&&m.r!=='')?Number(m.r):(p.r||0),on=m.circ!=null?!!m.circ:(p.r>0);return {r:r,on:on&&r>0,official:(m.r==null||Number(m.r)===p.r)&&p.m==='official'};}
  function nlBadges(p){var m=nlMeta(p),b=[],beds=m.beds||p.beds;if(beds)b.push('病床 '+esc(beds)+'床');if(m.amb!=null&&m.amb!=='')b.push('救急車 '+esc(m.amb)+'台');if(m.er)b.push(esc(m.er));return b.length?'<div class="nl-badges">'+b.map(function(x){return '<span>'+x+'</span>';}).join('')+'</div>':'';}
  function nlPopup(p){var e=nlEff(p);return (p.c?'<small>'+esc(p.c)+'</small><br>':'')+'<b>'+esc(p.n)+'</b><br>'+esc(p.a)+nlBadges(p)+(e.on?'<br>円：半径'+e.r+'km（'+(e.official?'公式':'選択')+'）':'')+(p.note?'<br><small>'+esc(p.note)+'</small>':'')+(p.url?'<br><a href="'+esc(p.url)+'" target="_blank" rel="noopener">サイトを開く</a>':'');}
  function nlRadOpts(p,sel){var list=NLRADS.slice();if(p.r&&list.indexOf(p.r)<0)list.push(p.r);list.sort(function(a,b){return a-b;});
    return list.map(function(r){return '<option value="'+r+'"'+(Number(sel)===r?' selected':'')+'>'+r+'km'+(r===p.r?(p.m==='official'?'（公式）':'（概算）'):'')+(r===16?'（訪問診療の上限）':'')+'</option>';}).join('');}
  function nlListHTML(){
    var cw=canWrite, all=nlAll();
    var head='<div class="nl-bulk"><b>円をまとめて</b><button type="button" data-nlbulk="on">すべて表示</button><button type="button" data-nlbulk="off">すべて隠す</button><select data-nlbulkr><option value="">半径を一括で…</option>'+NLRADS.map(function(r){return '<option value="'+r+'">'+r+'km</option>';}).join('')+'</select></div>';
    return head+[['jsk','慈誠会グループ'],['home','在宅クリニック・訪問診療'],['hosp','基幹病院・後方支援'],['care','介護・その他'],['own','当社の拠点']].map(function(g){
      var L2=all.map(function(p,i){if(p.k!==g[0])return '';var e=nlEff(p),m=nlMeta(p);
        return '<div class="nl-item"><label class="nl-r1"><input type="checkbox" data-nlpt="'+i+'" checked> <span class="dot '+p.k+'"></span><b>'+esc(p.n)+'</b>'+(p.x?'<button type="button" class="nl-del" data-nldel="'+esc(p.id)+'">削除</button>':'')+'</label>'
          +'<small>'+(p.c?'<span class="nl-corp">'+esc(p.c)+'</span>':'')+esc(p.note||p.a)+(p.url?' <a href="'+esc(p.url)+'" target="_blank" rel="noopener">サイト</a>':'')+'</small>'+nlBadges(p)
          +'<div class="nl-ctl"><label><input type="checkbox" data-nlcirc="'+i+'"'+(e.on?' checked':'')+'> 円</label><select data-nlr="'+i+'" aria-label="円の半径">'+nlRadOpts(p,e.r||(p.k==='home'?16:5))+'</select>'
          +(cw?'<button type="button" data-nlinfo="'+i+'">病床・救急車</button>':'')+'</div>'
          +(cw?'<form class="nl-info" data-nlinfof="'+i+'" hidden><label>病床数<input name="beds" type="number" min="0" value="'+esc(m.beds||p.beds||'')+'"></label><label>救急車（台）<input name="amb" type="number" min="0" value="'+esc(m.amb==null?'':m.amb)+'"></label><label>救急指定<select name="er">'+['','二次救急','三次救急','救急指定なし','未確認'].map(function(x){return '<option'+(x===(m.er||'')?' selected':'')+'>'+x+'</option>';}).join('')+'</select></label><button type="submit" class="btn primary">保存</button></form>':'')
          +'</div>';}).join('');
      return L2?'<fieldset><legend>'+g[1]+'</legend>'+L2+'</fieldset>':'';}).join('');
  }
  var nlSaveQ={}, nlSaveT=null;
  function nlSaveMeta(pids,log){pids.forEach(function(pid){nlSaveQ[pid]=NLM[pid];});clearTimeout(nlSaveT);
    nlSaveT=setTimeout(function(){var items=Object.keys(nlSaveQ).map(function(k){return {pid:k,data:nlSaveQ[k]};});nlSaveQ={};api('PUT','/api/nlmeta',{items:items,log:log||''}).catch(fail);},log?0:600);}
  function nlSetMeta(p,patch){var pid=nlPid(p);NLM[pid]=Object.assign({},NLM[pid]||{},patch);return pid;}
  document.addEventListener('change',function(e){
    var t=e.target;if(!t||!NL)return;
    if(t.hasAttribute('data-nlpt')){if(NLMAP)NLMAP.vis(+t.dataset.nlpt,t.checked);return;}
    if(t.hasAttribute('data-nlcirc')||t.hasAttribute('data-nlr')){var i=+(t.dataset.nlcirc||t.dataset.nlr),p=nlAll()[i],box=t.closest('.nl-item');
      var on=box.querySelector('[data-nlcirc]').checked, r=Number(box.querySelector('[data-nlr]').value);
      if(t.hasAttribute('data-nlr'))on=true, box.querySelector('[data-nlcirc]').checked=true;
      var pid=nlSetMeta(p,{circ:on,r:r});if(NLMAP)NLMAP.circ(i);if(canWrite)nlSaveMeta([pid]);return;}
    if(t.hasAttribute('data-nlbulkr')&&t.value){var r=Number(t.value),pids=[];nlAll().forEach(function(p,i){pids.push(nlSetMeta(p,{circ:true,r:r}));});t.value='';rNerimaMapOnly();if(canWrite)nlSaveMeta(pids);}
  });
  function rNerimaMapOnly(){var y=window.scrollY;rNerima();window.scrollTo(0,y);}
  document.addEventListener('click',function(e){
    var b=e.target.closest('[data-nlbulk]');if(b&&NL){var on=b.dataset.nlbulk==='on',pids=[];nlAll().forEach(function(p){var e2=nlEff(p);pids.push(nlSetMeta(p,{circ:on,r:e2.r||(p.k==='home'?16:5)}));});rNerimaMapOnly();if(canWrite)nlSaveMeta(pids);return;}
    var ib=e.target.closest('[data-nlinfo]');if(ib){var f=document.querySelector('[data-nlinfof="'+ib.dataset.nlinfo+'"]');if(f)f.hidden=!f.hidden;}
  });
  document.addEventListener('submit',function(e){
    var f=e.target;if(!f||!f.hasAttribute||!f.hasAttribute('data-nlinfof'))return;e.preventDefault();
    var p=nlAll()[+f.dataset.nlinfof],v=function(k){return (f.elements[k].value||'').trim();};
    var pid=nlSetMeta(p,{beds:v('beds'),amb:v('amb'),er:v('er')});
    nlSaveMeta([pid],(p.c?p.c+' ':'')+p.n+'：病床'+(v('beds')||'—')+'・救急車'+(v('amb')||'—')+'台・'+(v('er')||'救急指定 未入力'));
    setStatus('保存しました');rNerimaMapOnly();
  });
  function nlOFM(el){
    var done=false, fallback=function(){if(done)return;done=true;var m=document.getElementById('nlMap');if(m){m.innerHTML='';nlLeaflet(m);}};
    loadMapLibre(function(){
      if(!document.getElementById('nlMap'))return;
      var mlg=window.maplibregl, map;
      try{map=new mlg.Map({container:'nlMap',style:'https://tiles.openfreemap.org/styles/liberty',center:[139.64,35.755],zoom:11.3,attributionControl:{compact:true}});}catch(e){return fallback();}
      var tm=setTimeout(fallback,12000);
      map.on('error',function(e){if(!map.isStyleLoaded()&&e&&e.error&&/style|fetch|Failed/i.test(String(e.error.message||'')))fallback();});
      map.addControl(new mlg.NavigationControl({showCompass:false}),'top-left');map.addControl(new mlg.FullscreenControl(),'top-left');map.scrollZoom.enable();
      var items=[];
      map.on('load',function(){
        if(done){return;} clearTimeout(tm); done=true;
        map.getStyle().layers.forEach(function(l){if(l.type==='symbol'&&l.layout&&l.layout['text-field']){try{map.setLayoutProperty(l.id,'text-field',['coalesce',['get','name:ja'],['get','name']]);}catch(e){}}});
        map.addSource('gsiphoto',{type:'raster',tiles:['https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg'],tileSize:256,maxzoom:18,attribution:'<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル（写真）</a>'});
        var firstSym=(map.getStyle().layers.filter(function(l){return l.type==='symbol';})[0]||{}).id;
        map.addLayer({id:'gsiphoto',type:'raster',source:'gsiphoto',layout:{visibility:'none'}},firstSym);
        var all=nlAll();
        var circ=function(i){var p=all[i],it=items[i],e=nlEff(p),sid='c'+i,show=e.on&&it.vis;
          var data=e.r?nlCirclePoly(it.ll[0],it.ll[1],e.r):{type:'FeatureCollection',features:[]};
          if(!map.getSource(sid)){map.addSource(sid,{type:'geojson',data:data});
            map.addLayer({id:sid+'f',type:'fill',source:sid,paint:{'fill-color':NLCOL[p.k],'fill-opacity':.06}},firstSym);
            map.addLayer({id:sid+'l',type:'line',source:sid,paint:{'line-color':NLCOL[p.k],'line-width':2,'line-opacity':.85}},firstSym);}
          else map.getSource(sid).setData(data);
          map.setPaintProperty(sid+'l','line-dasharray',e.official?[1,0]:[3,2]);
          map.setPaintProperty(sid+'f','fill-opacity',e.official?.05:.025);
          [sid+'f',sid+'l'].forEach(function(id){map.setLayoutProperty(id,'visibility',show?'visible':'none');});
          it.pop.setHTML(nlPopup(p));};
        all.forEach(function(p,i){
          var ll=p.x?[p.lat,p.lng]:(nlGeo[p.a]||[p.lat,p.lng]);
          var dot=document.createElement('div');dot.className='nl-pinw';dot.innerHTML='<i class="nl-pin" style="background:'+NLCOL[p.k]+'"></i><span>'+esc(p.n)+'</span>';dot.title=(p.c?p.c+' ':'')+p.n;
          var pop=new mlg.Popup({offset:10,maxWidth:'280px'}).setHTML(nlPopup(p));
          var mk=new mlg.Marker({element:dot,anchor:'left',offset:[-7,0]}).setLngLat([ll[1],ll[0]]).setPopup(pop).addTo(map);
          items[i]={mk:mk,pop:pop,ll:ll,vis:true};circ(i);
          if(!p.x&&!nlGeo[p.a])nlGeocode(p.a).then(function(g){nlGeo[p.a]=g;try{localStorage.setItem('todo-nlgeo',JSON.stringify(nlGeo));}catch(e){}items[i].ll=g;mk.setLngLat([g[1],g[0]]);circ(i);}).catch(function(){});
        });
        NLMAP={vis:function(i,on){var it=items[i];if(!it)return;it.vis=on;if(on)it.mk.addTo(map);else it.mk.remove();circ(i);},circ:function(i){if(items[i])circ(i);}};
        var sw=document.createElement('div');sw.className='nl-mapsw';sw.innerHTML='<button type="button" aria-pressed="true" data-v="map">地図</button><button type="button" aria-pressed="false" data-v="photo">航空写真</button><button type="button" class="nm" aria-pressed="true" data-nm>名前</button>';
        sw.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-nm')){var on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',String(on));document.getElementById('nlMap').classList.toggle('nonames',!on);return;}var ph=b.dataset.v==='photo';map.setLayoutProperty('gsiphoto','visibility',ph?'visible':'none');sw.querySelectorAll('button[data-v]').forEach(function(x){x.setAttribute('aria-pressed',String(x===b));});});
        document.getElementById('nlMap').appendChild(sw);
      });
    },fallback);
  }
  function nlLeaflet(el){
    loadLeaflet(function(){
      if(!document.getElementById('nlMap'))return;
      if(nlMap){nlMap.remove();nlMap=null;}
      nlMap=L.map('nlMap',{scrollWheelZoom:true}).setView([35.755,139.64],12);
      L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png',{maxZoom:18,attribution:'<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>'}).addTo(nlMap);
      var all=nlAll(), items=[];
      var circ=function(i){var p=all[i],it=items[i],e=nlEff(p);if(it.ci){nlMap.removeLayer(it.ci);it.ci=null;}
        if(e.on&&it.vis){it.ci=L.circle(it.mk.getLatLng(),{radius:e.r*1000,color:NLCOL[p.k],weight:2,fillOpacity:e.official?.06:.03,dashArray:e.official?null:'8 6'}).addTo(nlMap);}
        it.mk.setPopupContent(nlPopup(p));};
      all.forEach(function(p,i){
        var pos=p.x?[p.lat,p.lng]:(nlGeo[p.a]||[p.lat,p.lng]);
        var mk=L.circleMarker(pos,{radius:8,color:'#fff',weight:2,fillColor:NLCOL[p.k],fillOpacity:1}).bindPopup(nlPopup(p));
        mk.bindTooltip(esc(p.n),{permanent:true,direction:'right',offset:[8,0],className:'nl-ltip'});mk.addTo(nlMap);
        items[i]={mk:mk,ci:null,vis:true};circ(i);
        if(!p.x&&!nlGeo[p.a])nlGeocode(p.a).then(function(g){nlGeo[p.a]=g;try{localStorage.setItem('todo-nlgeo',JSON.stringify(nlGeo));}catch(e){}mk.setLatLng(g);circ(i);}).catch(function(){});
      });
      NLMAP={vis:function(i,on){var it=items[i];if(!it)return;it.vis=on;if(on)it.mk.addTo(nlMap);else nlMap.removeLayer(it.mk);circ(i);},circ:function(i){if(items[i])circ(i);}};
      setTimeout(function(){nlMap.invalidateSize();},100);
    });
  }
  function rProfit(){
    var gs=sortedGroups(), cnt={none:0,prep:0,revenue:0,profit:0};
    gs.forEach(function(g){if(g.goal)cnt[g.status||'none']++;});
    var html=rBudget()+'<div class="psum">'+Object.keys(STATUS).map(function(k){return '<div><b>'+cnt[k]+'</b>'+STATUS[k]+'</div>';}).join('')+'</div><div class="pgrid">';
    gs.forEach(function(g){
      var allg=Object.keys(tasks).filter(function(k){return tasks[k].g===g.id;}), dg=allg.filter(function(k){return tasks[k].done;}).length, st=g.status||'none', dis=canWrite?'':' disabled';
      html+='<div class="pcard"><h3>'+esc(g.name)+'</h3><span class="pill '+st+'">'+STATUS[st]+'</span>'
        +'<div class="mini" title="タスク進捗"><i style="width:'+(allg.length?dg/allg.length*100:0)+'%"></i></div><span class="gc">タスク '+dg+' / '+allg.length+'</span>'
        +'<label>利益化の目標月<input type="month" min="2026-10" max="2027-12" data-gf="goal" data-gid="'+esc(g.id)+'" value="'+esc(g.goal||'')+'"'+dis+'></label>'
        +'<label>状況<select data-gf="status" data-gid="'+esc(g.id)+'"'+dis+'>'+Object.keys(STATUS).map(function(k){return '<option value="'+k+'"'+(k===st?' selected':'')+'>'+STATUS[k]+'</option>';}).join('')+'</select></label>'
        +'<label>収益源・メモ<textarea data-gf="memo" data-gid="'+esc(g.id)+'"'+dis+'>'+esc(g.memo||'')+'</textarea></label></div>';
    });
    app.innerHTML=html+'</div>';
  }
  function openEdit(id,gid){
    if(!canWrite&&!id)return;
    editing=id||null; delArmed=false;
    var t=id?tasks[id]:{g:gid||document.getElementById('fgroup').value||sortedGroups()[0].id,t:'',n:'',s:ymd(today),d:'',owner:'',done:false};
    document.getElementById('ftitle').textContent=id?'タスクを編集':'タスクを追加';
    document.getElementById('f_g').innerHTML=sortedGroups().map(function(g){return '<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>';}).join('');
    document.getElementById('f_g').value=t.g; document.getElementById('f_t').value=t.t||''; document.getElementById('f_n').value=t.n||'';
    document.getElementById('f_s').value=t.s||''; document.getElementById('f_d').value=t.d||''; document.getElementById('f_o').value=t.owner||''; document.getElementById('f_done').checked=!!t.done;
    var fdel=document.getElementById('fdel'); fdel.hidden=!id||!canWrite; fdel.textContent='削除';
    document.getElementById('fsave').hidden=!canWrite;
    document.querySelectorAll('#form input,#form select,#form textarea').forEach(function(el){el.disabled=!canWrite;});
    var meta=document.getElementById('fmeta'); meta.textContent='';
    if(id&&t.at){meta.textContent='最終更新 '+new Date(t.at).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+(t.by?'（'+t.by+'）':'');}
    document.getElementById('extra').hidden=!id;
    if(id){renderNotes();loadHist();}
    document.getElementById('modal').hidden=false; document.getElementById('f_t').focus();
  }
  function fmtAt(a){return a?new Date(a).toLocaleString('ja-JP',{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';}
  var noteEdit=null, noteDel=null;
  function renderNotes(){
    var list=(notes[editing]||[]), box=document.getElementById('noteList');
    box.innerHTML=list.length?list.map(function(n){
      var mine=n.author===ME, editingThis=noteEdit===n.id;
      return '<li class="note"><div class="nh"><b>'+esc(n.author)+'</b><span>'+fmtAt(n.at)+(n.updated_at?'（編集 '+fmtAt(n.updated_at)+'）':'')+'</span>'
        +(mine&&!editingThis?'<span class="nact"><button type="button" data-nedit="'+esc(n.id)+'">編集</button><button type="button" data-ndel="'+esc(n.id)+'">'+(noteDel===n.id?'もう一度押すと削除':'削除')+'</button></span>':'')+'</div>'
        +(editingThis?'<textarea id="nEditBody">'+esc(n.body)+'</textarea><div class="nact2"><button type="button" class="btn ghost" data-ncancel="1">取り消す</button><button type="button" class="btn" data-nsave="'+esc(n.id)+'">保存</button></div>':'<div class="nb">'+esc(n.body)+'</div>')+'</li>';
    }).join(''):'<li class="note empty-note">まだ記録はありません。</li>';
  }
  async function loadHist(){
    var box=document.getElementById('histList'); box.innerHTML='<li class="hist">読み込み中…</li>';
    try{var d=await api('GET','/api/logs?task='+encodeURIComponent(editing));
      box.innerHTML=d.logs.length?d.logs.map(function(l){return '<li class="hist"><span class="hat">'+fmtAt(l.at)+'</span><b>'+esc(l.actor)+'</b><span>'+esc(l.detail)+'</span></li>';}).join(''):'<li class="hist">まだ履歴はありません。</li>';
    }catch(e){box.innerHTML='<li class="hist">履歴を読み込めませんでした。</li>';}
  }
  document.getElementById('noteList').addEventListener('click',async function(e){
    var b=e.target.closest('button'); if(!b)return;
    if(b.dataset.nedit){noteEdit=b.dataset.nedit;noteDel=null;renderNotes();return;}
    if(b.dataset.ncancel){noteEdit=null;renderNotes();return;}
    if(b.dataset.ndel){if(noteDel!==b.dataset.ndel){noteDel=b.dataset.ndel;renderNotes();return;}
      try{await api('DELETE','/api/notes/'+b.dataset.ndel);noteDel=null;await load();renderNotes();loadHist();setStatus('記録を削除しました');}catch(err){fail(err);}return;}
    if(b.dataset.nsave){var v=document.getElementById('nEditBody').value.trim();if(!v)return;
      try{await api('PUT','/api/notes/'+b.dataset.nsave,{body:v});noteEdit=null;await load();renderNotes();loadHist();setStatus('記録を保存しました');}catch(err){fail(err);}}
  });
  document.getElementById('noteAdd').addEventListener('click',async function(){
    var ta=document.getElementById('noteNew'), v=ta.value.trim(); if(!v||!editing)return;
    try{await api('POST','/api/notes',{task_id:editing,body:v});ta.value='';await load();renderNotes();loadHist();setStatus('記録を追加しました');}catch(err){fail(err);}
  });
  async function rLog(){
    app.innerHTML='<div class="agenda"><h3>変更履歴（直近300件）</h3><ul id="allLog"><li class="hist">読み込み中…</li></ul></div>';
    try{var d=await api('GET','/api/logs');var el=document.getElementById('allLog');if(!el)return;
      el.innerHTML=d.logs.length?d.logs.map(function(l){var t=tasks[l.task_id];return '<li class="hist"><span class="hat">'+fmtAt(l.at)+'</span><b>'+esc(l.actor)+'</b><span>'+(t?'<a href="#" data-edit="'+esc(l.task_id)+'">'+esc(t.t)+'</a>：':'')+esc(l.detail)+'</span></li>';}).join(''):'<li class="hist">まだ履歴はありません。</li>';
    }catch(e){}
  }
  function closeEdit(){document.getElementById('modal').hidden=true;editing=null;noteEdit=null;noteDel=null;document.getElementById('noteNew').value='';}
  async function stamp(o){return o;}
  function api(m,p,b){return fetch(API+p,{method:m,headers:{'Authorization':'Bearer '+TOKEN,'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined}).then(function(r){if(r.status===401){if(TOKEN){TOKEN='';closeEdit();showLogin('時間がたったため、もう一度ログインしてください');}throw {code:'unauthorized'};}if(r.status===403){return r.json().then(function(j){if(j.error==='must_change'){showChange();throw {code:'unauthorized'};}throw {code:'forbidden'};});}if(!r.ok)throw {code:'http'};return r.json();});}
  async function load(){var d=await api('GET','/api/data');var g={};d.groups.forEach(function(x){g[x.id]=x;});var t={};d.tasks.forEach(function(x){x.done=!!x.done;t[x.id]=x;});var n={};(d.notes||[]).forEach(function(x){(n[x.task_id]=n[x.task_id]||[]).push(x);});groups=g;tasks=t;notes=n;actuals={};(d.actuals||[]).forEach(function(a){actuals[a.company+'|'+a.ym]=a;});goals={};(d.goals||[]).forEach(function(x){try{x.tree=JSON.parse(x.tree||'[]');}catch(e){x.tree=[];}goals[x.id]=x;});budgets=(d.budgets||[]).map(function(b){try{b.lines=JSON.parse(b.lines||'[]');}catch(e){b.lines=[];}return b;});canWrite=true;if(view()!=='log'||!document.getElementById('allLog'))render();}
  function fail(e){if(e&&e.code==='unauthorized')return;if(e&&e.code==='forbidden'){setStatus('ほかの人の記録は変更できません',true);return;}setStatus('保存できませんでした。通信状況を確認して、もう一度お試しください',true);}
  document.getElementById('form').addEventListener('submit',async function(ev){
    ev.preventDefault(); if(!canWrite)return;
    var o={g:document.getElementById('f_g').value,t:document.getElementById('f_t').value.trim(),n:document.getElementById('f_n').value.trim(),s:document.getElementById('f_s').value,d:document.getElementById('f_d').value,owner:document.getElementById('f_o').value.trim(),done:document.getElementById('f_done').checked};
    if(!o.t||!o.d){setStatus('タスク名と期限を入力してください',true);return;}
    var moved=[];
    if(o.d&&offDay(o.d)){o.d=prevWork(o.d);moved.push('期限を'+short(o.d));}
    if(o.s&&offDay(o.s)){o.s=prevWork(o.s);moved.push('開始日を'+short(o.s));}
    if(o.s&&o.s>o.d){setStatus('開始日は期限より前の日付にしてください',true);return;}
    await stamp(o); setStatus('保存中…');
    try{
      if(editing){await api('PUT','/api/tasks/'+editing,o);}
      else{var mx=0;Object.keys(tasks).forEach(function(k){mx=Math.max(mx,tasks[k].o||0);});o.o=mx+1;await api('POST','/api/tasks',o);}
      setStatus(moved.length?'土日祝を避けて'+moved.join('、')+'に変更して保存しました':'保存しました'); closeEdit(); await load();
    }catch(e){fail(e);}
  });
  document.getElementById('fcancel').addEventListener('click',closeEdit);
  document.getElementById('modal').addEventListener('click',function(e){if(e.target.id==='modal')closeEdit();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!document.getElementById('modal').hidden)closeEdit();});
  document.getElementById('fdel').addEventListener('click',async function(){
    if(!editing)return;
    if(!delArmed){delArmed=true;this.textContent='もう一度押すと削除します';return;}
    try{await api('DELETE','/api/tasks/'+editing);setStatus('削除しました');closeEdit();await load();}catch(e){fail(e);}
  });
  app.addEventListener('click',function(e){
    var ed=e.target.closest('[data-edit]'); if(ed){openEdit(ed.getAttribute('data-edit'));return;}
    var ad=e.target.closest('[data-add]'); if(ad){openEdit(null,ad.getAttribute('data-add'));return;}
    var mb=e.target.closest('[data-month]'); if(mb){calMonth=pd(mb.getAttribute('data-month')+'-01');render();}
  });
  app.addEventListener('click',function(e){
    var nd=e.target.closest('[data-nldel]');if(nd){e.preventDefault();if(nd.dataset.armed!=='1'){nd.dataset.armed='1';nd.textContent='もう一度押すと削除';return;}api('DELETE','/api/nlplaces/'+encodeURIComponent(nd.dataset.nldel)).then(function(){NLX=null;setStatus('地図から削除しました');rNerima();}).catch(fail);return;}
    var nj=e.target.closest('[data-nljump]');if(nj){e.preventDefault();var t=document.getElementById(nj.dataset.nljump);if(t)t.scrollIntoView({behavior:'smooth',block:'start'});return;}
    var gs=e.target.closest('[data-gsel]');if(gs){gsel=gs.dataset.gsel;try{localStorage.setItem('todo-gsel',gsel);}catch(x){}render();return;}
    if(e.target.closest('[data-gedit]')){gEdit=!gEdit;render();return;}
    var gpz=e.target.closest('[data-gperson]');if(gpz&&canWrite){e.preventDefault();openPerson(gpz.dataset.gperson,gpz);return;}
    var gi=e.target.closest('[data-ginfo]');if(gi){e.preventDefault();openGInfo(gi.dataset.ginfo,gi);return;}
    var gdl=e.target.closest('[data-gndel]');if(gdl&&canWrite){e.preventDefault();
      if(gdl.dataset.armed!=='1'){document.querySelectorAll('[data-gndel][data-armed]').forEach(function(x){x.dataset.armed='';x.textContent='削除';});gdl.dataset.armed='1';gdl.textContent='もう一度押すと削除';return;}
      var tr=JSON.parse(JSON.stringify(goalOf(gsel).tree||[])),fd=gnFind(tr,gdl.dataset.gndel,null);if(fd){fd.arr.splice(fd.i,1);saveGoal(gsel,{tree:tr}).then(function(){setStatus('削除しました');return load();}).catch(fail);}return;}
    var gna=e.target.closest('[data-gnadd]');if(gna&&canWrite){e.preventDefault();openNode(gna.dataset.gnadd,null,gna);return;}
    var gnn=e.target.closest('[data-gn]');if(gnn&&canWrite){e.preventDefault();openNode(null,gnn.dataset.gn,gnn);return;}
    var sb=e.target.closest('[data-bsel]');if(sb){bsel=sb.dataset.bsel;try{localStorage.setItem('todo-bsel',bsel);}catch(x){}render();return;}
    var bi=e.target.closest('[data-binfo]');if(bi){e.preventDefault();var L=findLine(bi.dataset.binfo,bi.dataset.line);if(!L)return;closeNote();var el=document.createElement('div');el.className='bnote binfo-pop';el.setAttribute('role','dialog');
      el.innerHTML='<div class="bnote-h"><b>'+esc(L.n)+'</b><button type="button" class="bx" data-bclose aria-label="閉じる">×</button></div><p>'+esc(bi.closest('td').querySelector('small').getAttribute('title'))+'</p>';
      document.body.appendChild(el);var r=bi.getBoundingClientRect(),w=Math.min(360,window.innerWidth-24);el.style.width=w+'px';el.style.left=Math.min(r.left,window.innerWidth-w-12)+'px';var top=r.bottom+6;if(top+el.offsetHeight>window.innerHeight-12)top=Math.max(12,r.top-el.offsetHeight-6);el.style.top=top+'px';note={el:el};
      el.addEventListener('click',function(ev){if(ev.target.closest('[data-bclose]'))closeNote();});el.addEventListener('keydown',function(ev){if(ev.key==='Escape')closeNote();});el.querySelector('.bx').focus();return;}
    var yc=e.target.closest('[data-yj]');if(yc&&canWrite){e.preventDefault();openActual(yc.dataset.yj,yc.dataset.ym,yc);return;}
    var t=e.target.closest('[data-badd],[data-bed],[data-bcp]'); if(!t||!canWrite)return;
    e.preventDefault();
    if(t.dataset.badd)openNote(t.dataset.badd,null,'new',t);
    else if(t.dataset.bed)openNote(t.dataset.bed,findLine(t.dataset.bed,t.dataset.line),'edit',t);
    else openNote(t.dataset.bcp,findLine(t.dataset.bcp,t.dataset.line),'copy',t);
  });
  app.addEventListener('toggle',function(e){var d=e.target;if(d.dataset&&d.dataset.bco)budOpen[d.dataset.bco]=d.open;},true);
  app.addEventListener('change',async function(e){
    var id=e.target.getAttribute('data-tg');
    if(id&&canWrite){var o=await stamp({done:e.target.checked});try{tasks[id].done=o.done;await api('PUT','/api/tasks/'+id,o);setStatus('更新しました');await load();}catch(err){fail(err);}return;}
    var gid=e.target.getAttribute('data-gid'), f=e.target.getAttribute('data-gf');
    if(gid&&f&&canWrite){var u={};u[f]=e.target.value;try{await api('PUT','/api/groups/'+gid,u);setStatus('更新しました');await load();}catch(err){fail(err);}}
  });
  document.getElementById('addTask').addEventListener('click',function(){openEdit(null);});
  ['fgroup','fq'].forEach(function(id){document.getElementById(id).addEventListener('input',render);});
  app.addEventListener('input',function(e){if(e.target.id&&e.target.id.indexOf('nl_')===0)nlCalc();});
  var hide=document.getElementById('hide');
  try{if(localStorage.getItem('todo-hide')==='1'){hide.checked=true;app.classList.add('hideDone');}}catch(e){}
  hide.addEventListener('change',function(){app.classList.toggle('hideDone',hide.checked);try{localStorage.setItem('todo-hide',hide.checked?'1':'0');}catch(e){}});
  window.addEventListener('hashchange',render);
  var rt=null; window.addEventListener('resize',function(){if(view()!=='gantt')return;clearTimeout(rt);rt=setTimeout(render,200);});
  render();
  function showLogin(msg){document.getElementById('chg').hidden=true;document.getElementById('login').hidden=false;document.getElementById('l_err').textContent=msg||'';if(!msg)document.getElementById('l_name').value='';document.getElementById('l_pass').value='';groups={};tasks={};notes={};budgets=[];goals={};canWrite=false;app.innerHTML='';ME=TOKEN?ME:'';showMe();}
  function showChange(){document.getElementById('login').hidden=true;document.getElementById('chg').hidden=false;document.getElementById('c_err').textContent='';document.getElementById('c_pass').value='';document.getElementById('c_pass2').value='';document.getElementById('c_pass').focus();}
  function showMe(){document.getElementById('me').innerHTML=ME&&TOKEN?'ログイン中：'+esc(ME)+'<button type="button" id="chpw">パスワード変更</button><button type="button" id="logout">ログアウト</button>':'';}
  document.getElementById('me').addEventListener('click',function(e){
    if(e.target.id==='logout'){var t=TOKEN;api('POST','/api/logout').catch(function(){});TOKEN='';ME='';showLogin();}
    if(e.target.id==='chpw'){showChange();}
  });
  document.getElementById('loginForm').addEventListener('submit',async function(ev){
    ev.preventDefault();
    var name=document.getElementById('l_name').value, pass=document.getElementById('l_pass').value;
    if(!name||!pass)return;
    try{
      var r=await fetch(API+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:name,pass:pass})});
      if(r.status===401){document.getElementById('l_err').textContent='名前かパスワードが違います';document.getElementById('l_pass').value='';return;}
      if(!r.ok)throw 0;
      var j=await r.json(); TOKEN=j.token; ME=j.name;
      if(j.mustChange){showChange();return;}
      await load();document.getElementById('login').hidden=true;showMe();
    }catch(e){document.getElementById('l_err').textContent='サーバーに接続できませんでした。時間をおいてもう一度お試しください';}
  });
  document.getElementById('chgForm').addEventListener('submit',async function(ev){
    ev.preventDefault();
    var p=document.getElementById('c_pass').value, p2=document.getElementById('c_pass2').value, err=document.getElementById('c_err');
    if(!p.trim()){err.textContent='新しいパスワードを入力してください';return;}
    if(p!==p2){err.textContent='確認用のパスワードが一致しません';return;}
    if(p==='5555'){err.textContent='5555 以外のパスワードにしてください';return;}
    try{await api('POST','/api/password',{pass:p});document.getElementById('chg').hidden=true;await load();showMe();setStatus('パスワードを変更しました');}
    catch(e){err.textContent='変更できませんでした。もう一度お試しください';}
  });
  document.getElementById('chgCancel').addEventListener('click',function(){if(groups&&Object.keys(groups).length){document.getElementById('chg').hidden=true;}else{TOKEN='';ME='';showLogin();}});
  setInterval(function(){if(TOKEN&&document.visibilityState==='visible'&&document.getElementById('modal').hidden&&document.getElementById('login').hidden&&document.getElementById('chg').hidden)load().catch(function(){});},30000);
  document.addEventListener('visibilitychange',function(){if(TOKEN&&document.getElementById('chg').hidden&&document.visibilityState==='visible')load().catch(function(){});});
  if(!API||API.indexOf('REPLACE')>=0){app.innerHTML='<div class="empty">接続先のAPIがまだ設定されていません。</div>';}
  else{showLogin();}
})();
