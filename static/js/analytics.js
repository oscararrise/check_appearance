(() => {
"use strict";
const root=document.querySelector("#analytics");if(!root)return;
const form=document.querySelector("#an-form"), status=document.querySelector("#an-status"), results=document.querySelector("#an-results"), charts=document.querySelector("#an-charts"), kpis=document.querySelector("#an-kpis");
const C={purple:"#7950b5",blue:"#397fce",green:"#17834c",amber:"#d89520",red:"#c43c48",gray:"#a5a0ae"};
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const fmt=v=>v==null?"N/A":Number(v).toLocaleString("en-US",{maximumFractionDigits:1});
const pct=v=>v==null?"N/A":fmt(v)+"%";
const svg=(tag,attrs={})=>{const n=document.createElementNS("http://www.w3.org/2000/svg",tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));return n};
const dateString=d=>{const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day};
function preset(days){const today=dateString(new Date());let end=new Date(today+"T12:00:00Z"),start=new Date(end);
if(days==="yesterday"){start.setUTCDate(start.getUTCDate()-1);end=new Date(start)}else if(days==="month"){start.setUTCDate(1)}else start.setUTCDate(start.getUTCDate()-Number(days)+1);
form.elements.start.value=start.toISOString().slice(0,10);form.elements.end.value=end.toISOString().slice(0,10);
document.querySelectorAll("#an-presets button").forEach(b=>b.classList.toggle("active",b.dataset.days===String(days))); }
function card(title,note,wide=false){const box=el("section","an-card"+(wide?" an-wide":""));box.dataset.chart=title;box.append(el("h2","",title));if(note)box.append(el("p","an-note",note));const body=el("div","an-chart");box.append(body);charts.append(box);return body}
function legend(parent,series){const l=el("div","an-legend");series.forEach(s=>{const t=el("span");const dot=el("i");dot.style.background=s.color;t.append(dot,document.createTextNode(s.label));l.append(t)});parent.append(l)}
function table(parent,rows,series){const details=el("details");details.append(el("summary","","View data table"));const t=el("table"),head=el("tr");["Category",...series.map(s=>s.label)].forEach(x=>head.append(el("th","",x)));t.append(head);rows.forEach(r=>{const tr=el("tr");tr.append(el("td","",r.label));series.forEach(s=>tr.append(el("td","",fmt(r[s.key]))));t.append(tr)});details.append(t);parent.append(details)}
const proc=[{key:"preparation",label:"Preparation",color:C.purple},{key:"check",label:"Check",color:C.blue}];
function bars(parent,rows,series,percent=false){if(!rows.length){parent.append(el("p","an-empty","No records in this period."));return}legend(parent,series);const max=percent?100:Math.max(1,...rows.map(r=>series.reduce((a,s)=>a+(r[s.key]||0),0)));rows.forEach(r=>{const line=el("div","an-bar-row");line.tabIndex=0;line.title=series.map(s=>s.label+": "+fmt(r[s.key])).join(" · ");line.append(el("span","",r.label));const track=el("div","an-bar-track");series.forEach(s=>{const b=el("i");b.style.width=(100*(r[s.key]||0)/max)+"%";b.style.background=s.color;track.append(b)});line.append(track,el("span","",percent?pct(r[series[0].key]):fmt(series.reduce((a,s)=>a+(r[s.key]||0),0))));parent.append(line)});table(parent,rows,series)}
function trend(parent,rows,series){if(!rows.length){parent.append(el("p","an-empty","No activity in this period."));return}legend(parent,series);const w=760,h=240,p=40, max=Math.max(1,...rows.flatMap(r=>series.map(s=>r[s.key]||0)));const s=svg("svg",{viewBox:"0 0 760 240",role:"img","aria-label":"Activity trend; data table below"});for(let i=0;i<=4;i++){const y=15+i*(h-55)/4;s.append(svg("line",{x1:p,y1:y,x2:w-15,y2:y,stroke:"#e9e5f0"}));const t=svg("text",{x:p-5,y:y+4,"text-anchor":"end"});t.textContent=fmt(max*(4-i)/4);s.append(t)}const x=i=>p+i*(w-p-15)/Math.max(1,rows.length-1),y=v=>15+(h-55)*(1-v/max);series.forEach(a=>{s.append(svg("polyline",{points:rows.map((r,i)=>x(i)+","+y(r[a.key]||0)).join(" "),fill:"none",stroke:a.color,"stroke-width":3,"stroke-linejoin":"round"}));rows.forEach((r,i)=>{const dot=svg("circle",{cx:x(i),cy:y(r[a.key]||0),r:rows.length>60?2:4,fill:a.color});const title=svg("title");title.textContent=r.label+" · "+a.label+": "+fmt(r[a.key]);dot.append(title);s.append(dot)})});rows.forEach((r,i)=>{if(i%Math.max(1,Math.ceil(rows.length/7))===0||i===rows.length-1){const t=svg("text",{x:x(i),y:h-12,"text-anchor":i===0?"start":i===rows.length-1?"end":"middle"});t.textContent=r.label.slice(0,10);s.append(t)}});parent.append(s);table(parent,rows,series)}
function donut(parent,rows){const total=rows.reduce((a,r)=>a+r.total,0);if(!total){parent.append(el("p","an-empty","No records in this period."));return}const wrap=el("div","an-donut"),s=svg("svg",{viewBox:"0 0 120 120",role:"img","aria-label":"Distribution; legend shows values"});let offset=0;rows.forEach(r=>{const v=100*r.total/total;const circle=svg("circle",{cx:60,cy:60,r:44,fill:"none",stroke:r.color,"stroke-width":18,pathLength:100,"stroke-dasharray":v+" "+(100-v),"stroke-dashoffset":-offset,transform:"rotate(-90 60 60)"});const t=svg("title");t.textContent=r.label+": "+r.total;circle.append(t);s.append(circle);offset+=v});const t=svg("text",{x:60,y:64,"text-anchor":"middle"});t.textContent=fmt(total);s.append(t);wrap.append(s);legend(wrap,rows.map(r=>({...r,label:r.label+" · "+fmt(r.total)+" ("+pct(100*r.total/total)+")"})));parent.append(wrap);table(parent,rows,[{key:"total",label:"Events"}])}
function heat(parent,rows){const grid=el("div","an-heat"),map=new Map();rows.forEach(r=>{const k=r.day+":"+r.hour;map.set(k,(map.get(k)||0)+r.total)});const max=Math.max(1,...map.values());grid.append(el("div"));for(let h=0;h<24;h++)grid.append(el("div","",String(h).padStart(2,"0")));["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].forEach((d,i)=>{grid.append(el("div","",d));for(let h=0;h<24;h++){const n=map.get((i+1)+":"+h)||0,b=el("span");b.style.background=n?"rgba(121,80,181,"+(.15+.85*n/max)+")":"#eeebf3";b.title=d+" "+h+":00 — "+n+" events";b.tabIndex=0;b.setAttribute("aria-label",b.title);grid.append(b)}});parent.append(grid);table(parent,rows.map(r=>({label:r.process+" / "+r.day+" / "+r.hour+":00",total:r.total})),[{key:"total",label:"Events"}])}
function render(d){kpis.replaceChildren();charts.replaceChildren();document.querySelector("#an-insights").replaceChildren();const a=d.preparation,b=d.check,m=d.matching,f=d.final,prev=d.previous;
const delta=(v,p,percent=false)=>v==null||p==null?"No comparison":percent?(v-p>=0?"+":"")+fmt(v-p)+" pp vs previous":p?((v-p)>=0?"+":"")+pct(100*(v-p)/p)+" vs previous":"No comparison";
const metrics=[
["Preparation scans",a.total,C.purple,fmt(a.unique)+" unique employees",delta(a.total,prev.preparation.total)],
["Appearance checks",b.total,C.blue,fmt(b.unique)+" unique employees",delta(b.total,prev.check.total)],
["Ready rate",pct(b.ready_rate),C.green,fmt(b.ready)+" ready / "+fmt(b.total)+" checks",delta(b.ready_rate,prev.check.ready_rate,true)],
["Punctuality rate",pct(b.punctuality_rate),C.green,fmt(b.on_time)+" on time / "+fmt(b.on_time+b.late)+" known",delta(b.punctuality_rate,prev.check.punctuality_rate,true)],
["Late rate",pct(b.late_rate),C.red,fmt(b.late)+" late · "+fmt(b.unknown)+" unknown",delta(b.late_rate,prev.check.late_rate,true)],
["Final ready rate",pct(f?.ready_rate),C.green,fmt(f?.participations)+" employee-shift outcomes","Latest check in selected window"]];
metrics.forEach(([label,v,color,note,comparison])=>{const c=el("article","an-card an-kpi");c.style.setProperty("--accent",color);c.append(el("span","an-kpi-label",label),el("strong","",typeof v==="number"?fmt(v):v),el("span","an-kpi-note",note),el("span","an-kpi-change",comparison));kpis.append(c)});
const insights=document.querySelector("#an-insights");
function insight(label,value,note,color){const n=el("article","an-insight");n.style.setProperty("--accent",color);n.append(el("span","",label),el("strong","",value),el("small","",note));insights.append(n)}
const volume=d.shifts.filter(r=>r.preparation+r.check>0).sort((a,b)=>(b.preparation+b.check)-(a.preparation+a.check));
const peak=d.hourly.filter(r=>r.preparation+r.check>0).sort((a,b)=>(b.preparation+b.check)-(a.preparation+a.check));
const exceptions=d.shift_rates.filter(r=>r.not_ready+r.declined>0).sort((a,b)=>(b.not_ready+b.declined)-(a.not_ready+a.declined));
const late=d.shift_rates.filter(r=>r.late>0).sort((a,b)=>b.late-a.late);
insight("Highest workload shift",volume.length?volume[0].label:"N/A",volume.length?fmt(volume[0].preparation+volume[0].check)+" events · "+fmt(volume[0].check)+" checks":"No events",C.purple);
insight("Peak activity hour",peak.length?String(peak[0].label).padStart(2,"0")+":00":"N/A",peak.length?fmt(peak[0].preparation+peak[0].check)+" events across selected days":"No events",C.blue);
insight("Most readiness exceptions",exceptions.length?exceptions[0].label:"N/A",exceptions.length?fmt(exceptions[0].not_ready+exceptions[0].declined)+" not ready / declined events":"No exceptions recorded",C.amber);
insight("Most late checks",late.length?late[0].label:"N/A",late.length?fmt(late[0].late)+" late · "+pct(late[0].late_rate)+" of known":"No late checks recorded",C.red);

// Executive layout: compact activity and outcomes first, then actionable shift detail.
const activityMap=new Map(d.activity.map(r=>[r.label.slice(0,10),r]));
const start=new Date(d.filters.start+"T12:00:00Z"),end=new Date(d.filters.end+"T12:00:00Z"),g=d.filters.granularity;
if(g==="weekly")start.setUTCDate(start.getUTCDate()-((start.getUTCDay()+6)%7));
if(g==="monthly")start.setUTCDate(1);
const activity=[];
for(let day=new Date(start);day<=end;){const key=day.toISOString().slice(0,10);activity.push({label:key,preparation:activityMap.get(key)?.preparation||0,check:activityMap.get(key)?.check||0});if(g==="monthly")day.setUTCMonth(day.getUTCMonth()+1);else day.setUTCDate(day.getUTCDate()+(g==="weekly"?7:1))}
trend(card("Operational activity","Preparation and check events · "+g),activity,proc);
donut(card("Appearance outcomes","All selected check events"),[{label:"Ready",total:b.ready,color:C.green},{label:"Not ready",total:b.not_ready,color:C.amber},{label:"Declined",total:b.declined,color:C.red}]);
const shiftBody=card("Shift performance","Compare workload and outcomes · rates use their respective denominators",true);
const shiftTable=el("table","an-shift-table"),thead=el("thead"),tr=el("tr");
["Shift","Preparation","Checks","Ready rate","Not ready","Declined","On time","Late","Late rate","Unknown"].forEach(x=>tr.append(el("th","",x)));thead.append(tr);shiftTable.append(thead);
const tbody=el("tbody");
d.shift_rates.filter(r=>!d.filters.shift||r.label===d.filters.shift).forEach(r=>{const row=el("tr"),v=d.shifts.find(s=>s.label===r.label);const name=el("th","",r.label);name.scope="row";row.append(name);[fmt(v?.preparation||0),fmt(r.total),pct(r.ready_rate),fmt(r.not_ready),fmt(r.declined),fmt(r.on_time),fmt(r.late),pct(r.late_rate),fmt(r.unknown)].forEach((value,i)=>{const td=el("td",i===2?"an-good":i===3||i===4||i===6||i===7?"an-exception":"",value);row.append(td)});tbody.append(row)});
shiftTable.append(tbody);shiftBody.append(shiftTable);
const hourMap=new Map(d.hourly.map(r=>[Number(r.label),r]));
trend(card("Hourly workload","Local time · all selected days"),Array.from({length:24},(_,i)=>({...hourMap.get(i),label:String(i).padStart(2,"0")+":00",preparation:hourMap.get(i)?.preparation||0,check:hourMap.get(i)?.check||0})),proc);
donut(card("Punctuality","Unknown values are excluded from rates"),[{label:"On time",total:b.on_time,color:C.green},{label:"Late",total:b.late,color:C.red},{label:"Not recorded",total:b.unknown,color:C.gray}]);
heat(card("Activity heatmap","Day of week × hour · total selected events",true),d.heatmap);
bars(card("Workload by role","Ranked by combined event volume"),d.roles.slice().sort((a,b)=>(b.preparation+b.check)-(a.preparation+a.check)),proc);
bars(card("Workload by shift"),d.shifts,proc);
const detail=el("details","an-card an-wide an-secondary");detail.append(el("summary","","Additional process & integration metrics"));const secondary=el("div","an-grid an-secondary-grid");detail.append(secondary);
const before=charts.children.length;
bars(card("Ready rate by shift","Ready / total checks"),d.shift_rates,[{key:"ready_rate",label:"Ready rate",color:C.green}],true);
bars(card("Late rate by shift","Late / known punctuality"),d.shift_rates,[{key:"late_rate",label:"Late rate",color:C.red}],true);
const duration=card("Preparation to check","Median "+fmt(m.median)+" min · Average "+fmt(m.average)+" min · "+m.matched+" / "+m.eligible+" matched checks · Coverage "+pct(m.coverage)+(m.limited?" · Range too large for matching":""));
bars(duration,m.distribution,[{key:"total",label:"Matched checks",color:C.purple}]);
donut(card("Workforce delivery health","Latest stored delivery state, not independent confirmation of Workforce update"),Object.entries(d.delivery).map(([label,total])=>({label,total,color:({SENT:C.green,FAILED:C.red,PENDING:C.amber,DISABLED:C.gray})[label]||C.gray})));
while(charts.children.length>before)secondary.append(charts.children[before]);charts.append(detail);

}
let controller;
async function load(){controller?.abort();controller=new AbortController();const current=controller;const params=new URLSearchParams(new FormData(form));results.setAttribute("aria-busy","true");status.textContent="Loading analytics…";document.querySelector("#an-export").removeAttribute("href");try{const response=await fetch(root.dataset.summary+"?"+params,{signal:current.signal,credentials:"same-origin",headers:{Accept:"application/json"}});if(response.redirected)throw Error("Session expired. Sign in again.");const d=await response.json();if(!response.ok)throw Error(d.error||"Unable to load analytics.");if(current!==controller)return;render(d);document.querySelector("#an-export").href=root.dataset.export+"?"+params;status.textContent="Updated "+new Date(d.generated_at).toLocaleString("en-GB",{timeZone:"America/Bogota"})+" COL";}catch(e){if(e.name==="AbortError")return;status.textContent=e.message;kpis.replaceChildren();charts.replaceChildren();document.querySelector("#an-insights").replaceChildren()}finally{if(current===controller)results.setAttribute("aria-busy","false")}}
form.addEventListener("change",()=>{document.querySelectorAll("#an-presets button").forEach(b=>b.classList.remove("active"));load()});form.addEventListener("submit",e=>{e.preventDefault();load()});document.querySelectorAll("#an-presets button").forEach(b=>b.addEventListener("click",()=>{preset(b.dataset.days);load()}));document.querySelector("#an-reset").addEventListener("click",()=>{form.reset();preset(30);load()});preset(30);load();
fetch(root.dataset.filters,{credentials:"same-origin"}).then(r=>{if(!r.ok||r.redirected)throw Error();return r.json()}).then(d=>{d.roles.forEach(role=>{const option=el("option","",role||"Not recorded");option.value=role||"__blank__";form.elements.role.append(option)})}).catch(()=>{const n=el("p","an-note","Role options unavailable. Refresh to retry.");form.after(n)});
})();