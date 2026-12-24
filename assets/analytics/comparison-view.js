import {colors} from "./charts.js";
import {dateTicks,resolution,timePicker,trendRows} from "./trends.js";
import {preference} from "./member-view.js";

const palette=[colors[0],colors[1],"#c16b13",colors[3],"#c04468"];
const points=["circle","rectRot","triangle","rect","crossRot"];
const $=selector=>document.querySelector(selector);
const full=m=>m.name+" #"+m.id;
const tabs={overview:"比較總覽",reservations:"預約比較",rentals:"租借比較",activities:"活動比較",sales:"交易比較"};
const notes={
    overview:"有效預約與有效報名不代表到店或出席。頻率以期間次數 × 30 ÷ 期間天數換算。",
    reservations:"僅計已確認及已完成預約。總人次包含同行者。預約記錄金額已含租借費。頻率以有效筆數換算每 30 日。",
    rentals:"歷史租借費已包含在預約金額。平均套次以總套次除以全部有效預約，包含沒有租借的預約。",
    activities:"發起與有效報名分開統計，同一會員每場只計一次有效報名，不代表實際出席。取消報名依活動日列示，款數依期間去重。",
    sales:"交易主表排除取消、包含待付款，不代表實收。待付款占比以非取消交易為分母，商品小計採歷史成交單價。頻率換算每 30 日。"
};
const metrics={
    validReservationCount:["有效預約","筆"], rentalCount:["租借套次","套次"],
    registrationCount:["有效報名","場"], transactionAmount:["交易記錄金額",""],
    orderCount:["非取消交易","筆"], bookings:["每 30 日預約頻率","筆"],
    orders:["每 30 日交易頻率","筆"], averageAmount:["平均每筆交易金額",""],
    reservationAmount:["預約記錄金額",""],reservedPeople:["預約總人次","人次"],
    cancelledReservationCount:["取消預約","筆"],pendingReservationCount:["待確認預約","筆"],
    people:["每筆平均人數","人"],rentalAmount:["租借記錄費用",""],
    rentalsPerReservation:["每筆平均租借","套次"],hosted:["非取消發起","場"],
    withdrawn:["取消報名紀錄","筆"],uniqueGames:["有效報名桌遊","款"],
    itemCount:["商品訂購件數","件"],pendingPaymentCount:["待付款訂單","筆"],pendingRate:["待付款占比","%"]
};
const prefLabels={slot:"常用預約時段",capacity:"常用桌型",game:"最常租借桌遊",type:"偏好桌遊類型",product:"常訂商品"};
const twoDecimals=new Set(["bookings","orders","averageAmount","people","rentalsPerReservation","pendingRate"]);

export function comparisonValue(key,value,spread=false){
    if(value==null)return "—";
    const force=twoDecimals.has(key);
    const amount=key.endsWith("Amount");
    const unit=metrics[key][1];
    const number=Number(value).toLocaleString("zh-TW",{minimumFractionDigits:force?2:0,maximumFractionDigits:2});
    return (amount?"NT$":"")+number+(unit==="%"?(spread?" 個百分點":"%"):unit?" "+unit:"");
}

export function selectionModel(){
    const entries=new Map();
    return {
        get list(){return [...entries.values()];},
        has:id=>entries.has(id),
        add({id,name}){
            if(entries.size>=5||entries.has(id))return false;
            const index=palette.findIndex(color=>![...entries.values()].some(m=>m.color===color));
            entries.set(id,{id,name,color:palette[index],point:points[index]});
            return true;
        },
        remove:id=>entries.delete(id),
        clear:()=>entries.clear()
    };
}

export function insight({stats,members},key){
    const {count,average,spread,equal,highest}=stats[key];
    const label=metrics[key][0];
    const sample="共 "+members.length+" 人，"+label+"有效樣本 "+count+"/"+members.length+" 人。";
    if(!count)return sample+" 本期間無可用數值。";
    const mean="所選會員平均 "+comparisonValue(key,average)+"。";
    if(count===1)return sample+" "+mean+" 有效樣本不足，暫不比較高低。";
    if(equal)return sample+" 數值皆為 "+comparisonValue(key,average)+"，無差異。";
    const leaders=highest.map(i=>full(members[i])).join("、");
    return sample+" "+leaders+(highest.length>1?" 並列":" ")+"最高（"+
        comparisonValue(key,members[highest[0]].summary[key])+"）。"+mean+"最高與最低相差 "+comparisonValue(key,spread,true)+"。";
}

function el(tag,text="",cls=""){
    const n=document.createElement(tag);
    n.textContent=text;
    if(cls)n.className=cls;
    return n;
}
function button(text,action){
    const b=el("button",text);
    b.type="button";
    b.onclick=action;
    return b;
}
function marker(m){
    const dot=el("i","","compareDot");
    dot.style.backgroundColor=m.color;
    return dot;
}
function memberLabel(m){
    const span=el("span","","memberLabel");
    span.append(marker(m),el("span",full(m)));
    return span;
}
function tableFrame(title,members,average){
    const card=el("article","","matrixCard");
    const scroll=el("div","","matrixScroll");
    scroll.tabIndex=0;
    const table=el("table"),head=el("thead"),row=el("tr"),body=el("tbody");
    table.setAttribute("aria-label",title);
    row.append(el("th",average?"比較指標":"偏好項目"));
    for(const m of members){
        const th=el("th");
        th.append(memberLabel(m));row.append(th);
    }
    if(average)row.append(el("th","所選會員平均"));
    head.append(row);table.append(head,body);scroll.append(table);
    card.append(el("h2",title),el("small","","scrollHint"),scroll);
    return {card,body};
}
function matrix({members,keys,stats}){
    const {card,body}=tableFrame("數值比較",members,true);
    for(const key of keys){
        const {count,average,highest}=stats[key];
        const tr=el("tr");
        tr.append(el("th",metrics[key][0]));
        members.forEach((m,i)=>{
            const td=el("td",comparisonValue(key,m.summary[key]));
            if(highest.includes(i)){
                td.className="peak";
                td.append(el("small",highest.length>1?"並列最高":"最高"));
            }
            tr.append(td);
        });
        const mean=el("td",comparisonValue(key,average),"memberMean");
        if(count!==members.length)mean.append(el("small",count+"/"+members.length+" 人"));
        tr.append(mean);body.append(tr);
    }
    card.append(el("p","平均欄只計所選會員的有效數值，包含 0，排除 —。比率與人均指標按會員等權計算。最高標示僅比較數值大小。"));
    return card;
}
function preferences({members,report}){
    const {card,body}=tableFrame("偏好比較",members,false);
    function row(label,render){
        const tr=el("tr");
        tr.append(el("th",label));
        for(const m of members){
            const cell=el("td","","preferenceCell");
            render(cell,m);
            tr.append(cell);
        }
        body.append(tr);
    }
    for(const [key,label] of Object.entries(prefLabels)){
        if(!(key in members[0].preferences))continue;
        const names=new Map();
        if(["game","product"].includes(key))for(const m of members)for(const item of m.preferences[key]){
            const name=item.label.replace(/ #\d+$/,"");
            if(!names.has(name))names.set(name,new Set());
            names.get(name).add(item.label);
        }
        row(label,(cell,m)=>{
            const items=m.preferences[key];
            cell.textContent=preference(key,items);
            if(items.length)cell.title=items.map(x=>x.label).join("、");
            if(items.some(x=>names.get(x.label.replace(/ #\d+$/,""))?.size>1))
                cell.append(el("small",cell.title));
        });
    }
    if(report==="activities")row("發起與報名",(cell,m)=>{
        cell.textContent="發起 "+m.summary.hosted+" 場 · 報名 "+m.summary.registrationCount+" 場";
    });
    if(members[0].ranking){
        const [title,unit]={rentals:["熱門租借","套次"],activities:["常報名桌遊","場"],sales:["常訂商品與歷史小計","件"]}[report];
        row(title+" TOP 5",(cell,m)=>{
            if(!m.ranking.length)cell.textContent="資料不足";
            for(const item of m.ranking){
                const tied=m.ranking.filter(r=>r.value===item.value).length>1;
                const detail=el("div",item.name+" #"+item.id+" · "+item.value+" "+unit+(tied?"（並列）":""));
                if(report==="sales")detail.append(el("small",comparisonValue("transactionAmount",item.productAmount)));
                cell.append(detail);
            }
        });
    }
    return card;
}

const barFont='600 12px "Segoe UI","Microsoft JhengHei",sans-serif';
function memberLabels(members,key,daily){
    return {id:"memberLabels",afterDatasetsDraw(chart){
        const {ctx,chartArea:area}=chart;
        const step=area.width/members.length;
        ctx.save();
        ctx.font=barFont;
        ctx.textAlign="center";
        ctx.fillStyle="#263d5b";
        members.forEach((m,i)=>{
            const bar=chart.getDatasetMeta(daily?i:0).data[daily?0:i];
            const value=daily?m.daily[0][key]:m.summary[key];
            const y=value==null?chart.scales.y.getPixelForValue(0):Math.min(bar.base,bar.y);
            ctx.fillText(comparisonValue(key,value),bar.x,y-8,step-4);
            const name=m.name||"";
            if(ctx.measureText(name).width<=step-6)ctx.fillText(name,bar.x,area.bottom+17);
            ctx.fillText("#"+m.id,bar.x,area.bottom+33);
        });
        ctx.restore();
    }};
}

// 預留每一欄可容納數值、單位與完整編號的寬度，超出時只捲動圖表。
function fitBars(canvas,members,key,daily){
    const ctx=canvas.getContext("2d");
    ctx.save();
    ctx.font=barFont;
    const widths=members.flatMap(m=>["#"+m.id,comparisonValue(key,daily?m.daily[0][key]:m.summary[key])]
        .map(text=>ctx.measureText(text).width));
    ctx.restore();
    const axis=key.endsWith("Amount")?90:52;
    canvas.parentElement.style.minWidth=Math.ceil(axis+members.length*(Math.max(36,...widths)+8))+"px";
}

export function chartConfig(members,key,daily){
    const rows=members[0].daily;
    const line=daily&&rows.length>1;
    const number=v=>v==null?null:Number(v);
    const labels=daily?rows.map(d=>d.date):members.map(full);
    const bar={categoryPercentage:1,barPercentage:.68,maxBarThickness:64,borderRadius:5};
    const datasets=daily?members.map(m=>({
        label:full(m),data:m.daily.map(d=>number(d[key])),spanGaps:false,pointStyle:m.point,
        pointRadius:labels.length>90?0:labels.length>31?1.5:3.5,pointHoverRadius:5,borderWidth:line?2.2:0,
        borderColor:m.color,backgroundColor:m.color,...bar
    })):[{label:metrics[key][0],data:members.map(m=>number(m.summary[key])),
        backgroundColor:members.map(m=>m.color),...bar}];
    return {type:line?"line":"bar",data:{labels,datasets},plugins:line?[]:[memberLabels(members,key,daily)],options:{
        animation:false,responsive:true,maintainAspectRatio:false,
        layout:{padding:line?{}:{top:26,bottom:42}},
        interaction:{mode:"index",axis:"x",intersect:false},
        plugins:{legend:{display:false},tooltip:{callbacks:{
            title:items=>[metrics[key][0],...(daily?[items[0].label]:[])],
            label:c=>{
                const m=members[daily?c.datasetIndex:c.dataIndex];
                const value=daily?m.daily[c.dataIndex][key]:m.summary[key];
                return full(m)+" · "+comparisonValue(key,value);
            },
            afterBody:items=>daily?members.flatMap((m,i)=>
                items[0].chart.isDatasetVisible(i)&&m.daily[items[0].dataIndex][key]==null?[full(m)+" · —"]:[]):[]
        }}},
        scales:{
            x:{display:line,grid:{display:false},ticks:line?dateTicks(rows):{}},
            y:{beginAtZero:true,ticks:{precision:twoDecimals.has(key)||key.endsWith("Amount")?2:0,maxTicksLimit:6,
                callback:v=>(key.endsWith("Amount")?"NT$":"")+Number(v).toLocaleString("zh-TW",{notation:Math.abs(v)>=10000?"compact":"standard"})},
                grid:{color:"#e5edf5"},border:{display:false}}
        }
    }};
}

export function metricMessage(members,key){
    const values=members.map(m=>m.summary[key]).filter(v=>v!=null);
    const label=metrics[key][0];
    if(!values.length)return key==="rentalsPerReservation"?"沒有有效預約，無法計算平均套次。":label+"資料不足，沒有可用數值。";
    if(values.every(v=>Number(v)===0)){
        const missing=members.length-values.length;
        const prefix=missing?"有效樣本的":"所選會員於此期間的";
        const noBookings=members.every(m=>m.summary.validReservationCount===0);
        const noOrders=members.every(m=>m.summary.orderCount===0);
        const context=noBookings&&["rentalCount","rentalAmount","reservationAmount","reservedPeople"].includes(key)?
            "期間內沒有有效預約。":noOrders&&["itemCount","transactionAmount","pendingPaymentCount"].includes(key)?
                "期間內沒有非取消交易。":"";
        return prefix+label+"皆為 "+comparisonValue(key,0)+"。"+(missing?"另有 "+missing+" 人無可用數值。":context);
    }
    return "";
}

export function overlap(members,key){
    return members[0]?.daily.some((_,i)=>{
        const values=members.map(m=>m.daily[i][key]).filter(v=>v!=null).map(Number);
        return new Set(values).size<values.length;
    });
}

function watchScroll(scroll,hint){
    function update(){
        const end=scroll.scrollWidth-scroll.clientWidth;
        hint.hidden=end<=1;
        hint.textContent=scroll.scrollLeft<1?"向右捲動查看更多 →":scroll.scrollLeft>=end-1?
            "← 向左捲動查看前欄":"← 左右捲動查看 →";
    }
    scroll.onscroll=update;
    const observer=new ResizeObserver(update);
    observer.observe(scroll);
    observer.observe(scroll.firstElementChild);
    update();
    return observer;
}

export function mountComparison({reload,enter}){
    const selection=selectionModel(),root=$("#comparisonView"),tabsBox=$("#compareTabs");
    const measures={};
    const hidden=new Set(),observers=[];
    let grain="auto";
    let active=false,tab="overview",result,bar,line;
    function destroy(){
        bar?.destroy();line?.destroy();
        bar=line=null;
    }
    function clear(){
        for(const observer of observers.splice(0))observer.disconnect();
        destroy();result=null;root.hidden=true;root.replaceChildren();
    }
    function sync(){
        const members=selection.list,n=members.length;
        $("#selection").hidden=!n&&!active;
        $("#selectedCount").textContent=n+"/5";
        $("#selectedMembers").replaceChildren(...members.map(m=>{
            const chip=el("span","","selectedChip");
            const remove=button("×",()=>{selection.remove(m.id);changed();});
            remove.setAttribute("aria-label","移除 "+full(m));
            chip.append(memberLabel(m),remove);
            return chip;
        }));
        $("#selectionHint").textContent=n===5?"已達 5 人上限，請先移除一位會員。":n<2?
            "請搜尋會員並加入比較，還需要 "+(2-n)+" 人。":"";
        $("#startComparison").hidden=active;
        $("#startComparison").disabled=n<2;
        $("#emptySelection").disabled=!n;
        tabsBox.hidden=!active||n<2;
        for(const b of tabsBox.children)b.setAttribute("aria-pressed",String(b.dataset.section===tab));
        for(const b of document.querySelectorAll(".addCompare"))updateButton(b);
    }
    function updateButton(b){
        const joined=selection.has(b.dataset.id);
        b.textContent=joined?"已加入":"加入比較";
        b.disabled=joined||selection.list.length===5;
    }
    function changed(){
        for(const id of hidden)if(!selection.has(id))hidden.delete(id);
        sync();
        if(active)reload();
    }
    function start(){enter();$("#selection").scrollIntoView({block:"nearest"});}
    $("#compareMode").onclick=start;
    $("#startComparison").onclick=start;
    $("#emptySelection").onclick=()=>{selection.clear();changed();};
    for(const [section,label] of Object.entries(tabs)){
        const b=button(label,()=>{if(tab!==section){tab=section;changed();}});
        b.dataset.section=section;tabsBox.append(b);
    }
    function show(data){
        const list=selection.list;
        if(data.report!==tab||data.members.length!==list.length||data.members.some((m,i)=>m.id!==list[i].id))
            throw new Error("比較資料不一致");
        result=data;
        const members=data.members.map((m,i)=>({...list[i],...m}));
        const model={...data,members};
        root.hidden=false;
        const issues=members.filter(m=>m.issues.length);
        if(issues.length){
            const warning=el("section","","compareWarning");
            warning.append(el("h2","資料品質提醒"));
            for(const m of issues)warning.append(el("p",full(m)+" · "+m.issues.join(" ")));
            root.append(warning);
        }
        const brief=el("section","","brief"),summary=el("p");
        brief.append(el("h2","比較摘要"),summary);
        const tools=el("div","","compareMeasures"),legend=el("div","","compareLegend");
        const plots=el("div","","comparePlots"),status=el("p","","metricStatus");
        const graph=(title,id)=>{
            const card=el("article"),box=el("div","","plot"),canvas=el("canvas");
            const scroll=el("div","","chartScroll"),hint=el("small","","scrollHint");
            scroll.tabIndex=0;
            canvas.id=id;canvas.setAttribute("aria-label",title);
            box.append(canvas);scroll.append(box);
            const heading=el("h2",title),empty=el("p","","plotEmpty");
            card.append(heading,hint,scroll,empty);plots.append(card);
            return {canvas,scroll,heading,empty,card,hint};
        };
        const bars=graph("會員指標比較","compareBars"),trend=graph("每日趨勢","compareLine");
        const controls=el("div","","lineChoices"),note=el("p","","lineNote");
        const restore=button("全部顯示",()=>{hidden.clear();drawTrend();});
        const buttons=members.map(m=>{
            const b=button("",()=>{
                if(hidden.has(m.id))hidden.delete(m.id);else hidden.add(m.id);
                drawTrend();
            });
            b.append(memberLabel(m),el("small"));
            b.setAttribute("aria-controls","compareLine");
            return b;
        });
        controls.append(...buttons,restore);
        let key=measures[tab]??data.keys[0];
        const hint=timePicker(trend.hint,grain,value=>{grain=value;drawTrend();});
        trend.card.append(controls,note);
        root.append(brief,tools,legend,status,plots,matrix(model),preferences(model),el("p",notes[tab],"compareNotes"));
        for(const scroll of root.querySelectorAll(".matrixScroll,.chartScroll")){
            observers.push(watchScroll(scroll,scroll.previousElementSibling));
        }
        function render(panel,series,daily,message){
            const {canvas,empty,scroll}=panel;
            const config=chartConfig(series,key,daily);
            const available=config.data.datasets.some(d=>d.data.some(v=>v!=null));
            scroll.hidden=!available;
            empty.hidden=available;
            empty.textContent=available?"":message;
            canvas.parentElement.style.minWidth="";
            if(!available)return null;
            if(config.type==="bar")fitBars(canvas,series,key,daily);
            return new Chart(canvas,config);
        }
        function drawTrend(){
            line?.destroy();line=null;
            const grouping=resolution(members[0].daily.length,grain,key,{
                incompleteItems:members.some(m=>m.issues.some(issue=>issue.includes("數量缺漏")))
            });
            const grouped=members.map(m=>({...m,daily:trendRows(m.daily,key,grouping.unit)}));
            const isLine=grouped[0].daily.length>1;
            const shown=isLine?grouped.filter(m=>!hidden.has(m.id)):grouped;
            hint.textContent=grouping.description;
            trend.heading.textContent=grouping.title+(isLine?"趨勢":"比較")+
                (isLine?"":" · "+grouped[0].daily[0].date);
            trend.canvas.setAttribute("aria-label",trend.heading.textContent);
            controls.hidden=!isLine;
            buttons.forEach((b,i)=>{
                const visible=!hidden.has(members[i].id);
                b.setAttribute("aria-pressed",String(visible));
                b.lastChild.textContent=visible?"顯示中":"已隱藏";
            });
            restore.disabled=!hidden.size;
            note.textContent=isLine&&overlap(shown,key)?"部分折線或資料點重疊，可點選會員暫時隱藏折線。":"";
            if(!shown.length){
                trend.scroll.hidden=true;trend.empty.hidden=false;
                trend.empty.textContent="已隱藏全部折線，請選擇會員或按「全部顯示」。";
                return;
            }
            line=render(trend,shown,true,"此期間的可見會員沒有可用趨勢數值。");
        }
        function draw(next){
            key=next;
            measures[tab]=key;
            bar?.destroy();
            for(const b of tools.children)b.setAttribute("aria-pressed",String(b.dataset.metric===key));
            summary.textContent=insight(model,key);
            status.textContent=metricMessage(members,key);
            status.hidden=!status.textContent;
            legend.replaceChildren(...members.map(m=>{
                const entry=el("div");
                entry.append(memberLabel(m),el("b",comparisonValue(key,m.summary[key])));
                return entry;
            }));
            bar=render(bars,members,false,status.textContent);
            drawTrend();
        }
        for(const key of data.keys.slice(0,4)){
            const b=button(metrics[key][0],()=>draw(key));b.dataset.metric=key;tools.append(b);
        }
        draw(measures[tab]??data.keys[0]);
    }
    return {clear,show,start,
        get title(){return tabs[tab];},
        get ready(){return !!result;},
        get request(){return {memberIds:selection.list.map(m=>m.id),report:tab};},
        mode(value){
            active=value;
            $("#compareMode").setAttribute("aria-pressed",String(active));
            sync();
        },
        forget(){hidden.clear();selection.clear();clear();sync();},
        addButton({id,name}){
            const b=button("",()=>{if(selection.add({id,name}))changed();});
            b.className="addCompare";b.dataset.id=id;
            b.setAttribute("aria-label","加入比較 "+name+" #"+id);
            updateButton(b);return b;
        }
    };
}
