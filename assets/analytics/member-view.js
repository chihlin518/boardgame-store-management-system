const $=s=>document.querySelector(s);
const names={members:"會員",reservations:"預約",rentals:"租借",activities:"活動",products:"商品",sales:"交易"};
const state={confirmed:"已確認",completed:"已完成",pending:"待確認",cancelled:"已取消",open:"招募中",
    full:"已額滿",pending_payment:"待付款",processing:"處理中",shipped:"已出貨",ready_for_pickup:"待取貨"};
const nt=c=>c==null?"—":"NT$"+(c/100).toLocaleString("zh-TW",{maximumFractionDigits:2});
const fixed=n=>n==null?"—":n.toFixed(2);
const contact=m=>[m.phone,m.email].filter(Boolean).join(" · ")||"無聯絡資料";
function node(tag,text) {
    const el=document.createElement(tag);
    el.textContent=text;
    return el;
}
function button(title,click) {
    const b=node("button",title);
    b.type="button";
    b.onclick=click;
    return b;
}
function title(r) {
    const name=r.name||r.game;
    return names[r.kind]+(name?" · "+name:"")+" #"+r.id;
}
function roles(r) {
    return [r.hosted?"本人發起":"",r.joined?(r.status==="cancelled"?"原報名（活動取消）":"有效報名"):"",
        r.withdrawn?"取消報名 × "+r.withdrawn:""].filter(Boolean).join("、");
}
function info(r) {
    if(r.kind==="members") return contact(r);
    if(r.kind==="products") return (r.category??"未分類")+" · 庫存 "+(r.stock??"—")+" · 門檻 "+(r.threshold??"—")+" · "+r.status;
    const status=state[r.status]??r.status;
    const common=[r.day,r.slot,status];
    if(r.kind==="activities") common.push(r.game,r.participants+" / "+(r.capacity??"—")+" 人",roles(r));
    else if(r.kind==="reservations") common.push(r.capacity?r.capacity+" 人桌":"未知桌型",(r.people??"—")+" 人",nt(r.cents));
    else if(r.kind==="rentals") common.push(r.category,nt(r.cents),"預約 #"+r.booking);
    else common.push(nt(r.cents));
    return common.filter(Boolean).join(" · ");
}

const units={slot:"筆",capacity:"筆",game:"套次",type:"套次",product:"件"};
export function preference(key,list) {
    if(!list.length)return "資料不足";
    const labels=list.map(r=>["game","product"].includes(key)?r.label.replace(/ #\d+$/,""):r.label);
    return (list.length>1?"並列 · ":"")+list.map((r,i)=>{
        const label=labels.indexOf(labels[i])===labels.lastIndexOf(labels[i])?labels[i]:r.label;
        return label+"（"+r.value.toLocaleString("zh-TW")+" "+units[key]+"）";
    }).join("、");
}

export function personalBrief(page,{preferences:p,summary:s,last}) {
    const top=key=>preference(key,p[key]);
    if(!last) return ["期間內無業務紀錄，請調整日期。"];
    return [{
        overview:"期間 "+p.days+" 天，換算每 30 日有效預約 "+fixed(p.bookings)+" 筆、非取消交易 "+fixed(p.orders)+
            " 筆。有效報名 "+s.registrationCount+" 場，非取消交易 "+s.orderCount+" 筆。",
        reservations:"常用時段 "+top("slot")+"，常用桌型 "+top("capacity")+"。平均每筆 "+fixed(p.people)+" 人。",
        rentals:"常租桌遊 "+top("game")+"，偏好類型 "+top("type")+"。租借費已含於預約記錄金額。",
        activities:"非取消發起 "+s.hosted+" 場，有效報名 "+s.registrationCount+" 場。發起與報名分開計算，不代表實際出席。",
        sales:"最常訂購 "+top("product")+"。非取消交易平均每筆 "+(p.average==null?"—":"NT$"+p.average.toLocaleString("zh-TW",{minimumFractionDigits:2,maximumFractionDigits:2}))+"。"
    }[page]];
}

function badge(status){
    const tag=node("span",Object.hasOwn(state,status)?state[status]:status||"未知狀態");
    tag.className="recordStatus";
    tag.dataset.status=status;
    return tag;
}
function identified(text,id){
    const label=node("span",text||"—");
    if(id){
        label.title=(text||"")+" #"+id;
        label.setAttribute("aria-label",label.title);
        label.tabIndex=0;
    }
    return label;
}
function knownItems(items){
    const known=items.filter(i=>i.units!=null);
    if(!known.length)return "—";
    return known.reduce((n,i)=>n+i.units,0)+(known.length<items.length?"（部分）":"");
}
const columns={
    reservations:[
        ["預約編號",r=>"#"+r.id],["日期",r=>r.day],["時間",r=>r.slot],
        ["預約狀態",r=>badge(r.status)],["桌型",r=>r.capacity?r.capacity+" 人桌":"未知容量"],
        ["預約人數",r=>r.people,true],["預約記錄金額",r=>nt(r.cents),true]
    ],
    rentals:[
        ["桌遊名稱",r=>identified(r.game,r.gameId)],["日期",r=>r.day],["時間",r=>r.slot],
        ["桌遊類型",r=>r.category],["關聯預約",r=>"#"+r.booking],
        ["預約狀態",r=>badge(r.status)],["租借記錄費用",r=>nt(r.cents),true]
    ],
    activities:[
        ["活動名稱",r=>identified(r.name,r.id)],["日期",r=>r.day],["桌遊名稱",r=>identified(r.game,r.gameId)],
        ["活動狀態",r=>badge(r.status)],["報名／上限",r=>(r.participants??"—")+" / "+(r.capacity??"—"),true],
        ["會員參與身分",roles]
    ],
    sales:[
        ["交易編號",r=>"#"+r.id],["日期",r=>r.day],["交易狀態",r=>badge(r.status)],
        ["已知商品件數",r=>knownItems(r.items),true],["交易記錄金額",r=>nt(r.cents),true]
    ],
    items:[
        ["商品名稱",i=>identified(i.game,i.gameId)],["歷史成交單價",i=>nt(i.price),true],
        ["件數",i=>i.units,true],["明細小計",i=>nt(i.cents),true]
    ]
};

// 桌機表格與手機卡片共用欄位定義及同一份 DOM。
export function recordTable(page,rows,open){
    const fields=[...columns[page]];
    if(open)fields.push(["查看",r=>{
        const view=button("查看",()=>open(r));
        view.setAttribute("aria-label","查看"+title(r));
        return view;
    }]);
    const box=node("div",""),table=node("table",""),head=node("thead",""),body=node("tbody","");
    box.className="records";
    box.tabIndex=0;
    table.setAttribute("aria-label",open?"個人期間紀錄":"交易商品明細");
    function row(item){
        const tr=node("tr","");
        for(const [label,value,numeric] of fields){
            const cell=node(item?"td":"th","");
            if(numeric)cell.className="numeric";
            if(item){
                cell.dataset.label=label;
                cell.append(value(item)??"—");
            }else{
                cell.scope="col";
                cell.textContent=label;
            }
            tr.append(cell);
        }
        return tr;
    }
    head.append(row());
    for(const item of rows)body.append(row(item));
    table.append(head,body);
    box.append(table);
    return box;
}

export function transactionNote({items,cents}){
    if(!items.length)return "此交易缺少商品明細，仍保留交易主表記錄。";
    if(items.some(i=>i.units==null||i.price==null||i.cents==null))return "商品數量或歷史單價缺漏，無法核對明細合計。";
    if(cents==null)return "交易主表金額缺漏，無法核對明細合計。";
    const subtotal=items.reduce((n,i)=>n+i.cents,0);
    return cents===subtotal?"":"商品明細合計 "+nt(subtotal)+"，與交易主表金額不同，統計沿用主表金額。";
}

export function mountDirectory({search,period,choose,home,expired,scopeText,comparison}) {
    const input=$("#lookup"),scope=$("#scope"),list=$("#hits"),count=$("#hitCount"),pager=$("#pager");
    const panel=$("#record"),profile=$("#profile"),history=$("#history");
    const range=$("#reportScope");
    let revision=0,current,selected;
    function updateScope(){
        if(panel.hidden||!scopeText)return;
        range.hidden=false;
        range.replaceChildren(node("strong","目前報表｜"+scopeText()),node("small","以下統計依已套用日期計算，庫存為目前快照。"));
    }
    function hideRecord(){
        panel.hidden=true;
        panel.replaceChildren();
        range.hidden=true;
        range.replaceChildren();
    }
    function mark(id) {
        selected=id;
        for(const el of list.children) {
            const target=el.dataset.key?el:el.firstElementChild;
            target.setAttribute("aria-pressed",String(target.dataset.key===selected));
        }
    }
    function open(r) {
        mark(r.kind+r.id);
        hideRecord();
        if(r.kind==="members") return choose(r.id);
        panel.hidden=false;
        const heading=node("h2","搜尋結果詳情｜"+title(r));
        panel.append(heading);
        updateScope();
        if(r.kind==="sales"){
            const meta=node("p","交易日期 "+r.day+"　");
            meta.append(badge(r.status),r.owner?"　關聯會員 "+r.person+" #"+r.owner:"　未關聯會員");
            panel.append(meta);
            if(r.items.length)panel.append(recordTable("items",r.items));
            const note=transactionNote(r);
            if(note){
                const warning=node("p",note);
                warning.className="recordWarning";
                panel.append(warning);
            }
            panel.append(node("strong","交易記錄金額 "+nt(r.cents)));
        }else panel.append(node("p",(r.kind==="products"?"目前庫存快照 · ":"")+info(r)));
        if(r.kind==="rentals") panel.append(button("查看預約 #"+r.booking,()=>open({...r,kind:"reservations",id:r.booking,game:null,cents:r.bookingCents})));
        if(r.owner) panel.append(button((r.kind==="activities"?"發起者":"會員")+" · "+r.person+" #"+r.owner,()=>{
            hideRecord();choose(r.owner);
        }));
        if(!profile.hidden) panel.append(button("返回會員分析",()=>{hideRecord();profile.scrollIntoView({block:"nearest"});}));
        panel.append(button("返回全店統計",home),button("收合",hideRecord));
        panel.scrollIntoView({block:"nearest"});
    }
    function reset(){
        revision++;
        current=null;
        selected=null;
        list.replaceChildren();pager.replaceChildren();count.textContent="";
        input.value="";scope.value="all";hideRecord();
    }
    async function run(q=input.value.trim().replace(/\s+/g," "),category=scope.value,page=1){
        const request=++revision;
        hideRecord();
        list.replaceChildren();pager.replaceChildren();
        if(!q){current=null;count.textContent="請輸入關鍵字";return;}
        current={q,category,page};
        count.textContent="查詢中…";
        try {
            const {results,total}=await search({...period(),q,scope:category,page});
            if(request!==revision)return;
            count.textContent=total?"共 "+total+" 筆 · 第 "+page+" / "+Math.ceil(total/5)+" 頁":"查無結果，請調整條件";
            for(const r of results){
                const item=button("",()=>open(r));
                item.dataset.key=r.kind+r.id;
                item.append(node("b",title(r)),node("small",info(r)));
                if(comparison && r.kind==="members"){
                    const group=node("div","");
                    group.className="memberHit";
                    item.setAttribute("aria-label","查看 "+title(r));
                    group.append(item,comparison.addButton(r));
                    list.append(group);
                }else list.append(item);
            }
            mark(selected);
            list.scrollTop=0;
            if(total>5){
                const prev=button("上一頁",()=>run(q,category,page-1)),next=button("下一頁",()=>run(q,category,page+1));
                prev.disabled=page===1;next.disabled=page*5>=total;
                pager.append(prev,next);
            }
        } catch(error){
            if(request!==revision)return;
            if([401,403].includes(error.status)||error.code==="admin_verification_unavailable")expired();
            count.textContent=error.status?error.message:"查詢失敗，請檢查條件及權限";
            pager.append(button("重試",()=>run(q,category,page)));
        }
    }
    $("#find").onsubmit=e=>{e.preventDefault();return run();};
    scope.onchange=()=>run();
    $("#erase").onclick=reset;
    input.onsearch=()=>{if(!input.value)reset();};
    function clear(){
        hideRecord();profile.hidden=history.hidden=true;
        profile.replaceChildren();history.replaceChildren();
    }
    function render(page,data){
        const {member:m,records,last,preferences:p,summary:s}=data;
        profile.hidden=false;
        profile.append(node("h2",m.name+" · #"+m.id),node("p",contact(m)+"　註冊 "+(m.created??"—")),
            node("p","期間最近紀錄 "+(last??"—")+"（含取消，按預約開始、活動舉辦及交易日）"),
            button("返回全店統計",home),button("更換會員",()=>{choose(null);mark(null);input.focus();input.select();}));
        if(comparison)profile.append(comparison.addButton(m),button("前往比較",comparison.start));
        history.hidden=false;
        if(page==="overview"){
            history.append(node("h2","期間偏好與交易特徵"));
            const grid=node("div","");grid.className="preferences";
            for(const [key,label] of Object.entries({slot:"常用時段",capacity:"常用桌型",game:"常租桌遊",type:"租借類型",product:"常訂商品"})){
                const box=node("div",label);
                const text=node("b",preference(key,p[key]));
                if(["product","game"].includes(key)&&p[key].length){
                    text.title=p[key].map(r=>r.label).join("、");
                    text.setAttribute("aria-label",text.textContent+"，"+text.title);
                    text.tabIndex=0;
                }
                box.append(text);
                grid.append(box);
            }
            const avg=node("div","平均每筆交易記錄金額");
            avg.append(node("b",p.average==null?"—":"NT$"+p.average.toLocaleString("zh-TW",{minimumFractionDigits:2,maximumFractionDigits:2})));
            grid.append(avg);history.append(grid);
        }else{
            history.append(node("h2","期間紀錄 · "+records.length+" 筆"));
            history.append(records.length?recordTable(page,records,open):node("p","期間內沒有相關紀錄。"));
        }
        return {overview:"期間內有效預約 "+s.validReservationCount+" 筆",
            reservations:"待確認預約 "+s.pendingReservationCount+" 筆",
            rentals:"所有有效預約均計入平均分母。",
            activities:"關聯已取消活動 "+s.cancelledActivityCount+" 場，取消報名依活動日統計。",
            sales:"取消交易 "+s.cancelledOrderCount+" 筆"}[page];
    }
    return {render,clear,reset,updateScope,refresh(){
        hideRecord();
        if(current)run(current.q,current.category);
    }};
}
