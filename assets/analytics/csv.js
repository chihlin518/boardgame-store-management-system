import {displayReport,qualityMessages} from "./report-quality.js";

// CSV 只接受明列的統計欄位。姓名、聯絡資料、自由輸入的活動標題均不輸出。
const titles={
    store:["營運總覽","桌位預約","桌遊租借","活動媒合","全店交易及庫存"],
    member:["個人總覽","個人預約","個人租借","個人活動","個人交易"],
    compare:["多會員比較總覽","多會員預約比較","多會員租借比較","多會員活動比較","多會員交易比較"]
};
const keys={
    overview:["validReservationCount","rentalCount","registrationCount","transactionAmount"],
    reservations:["validReservationCount","reservationAmount","reservedPeople","cancelledReservationCount"],
    rentals:["rentalCount","rentalAmount","validReservationCount","rentalsPerReservation"],
    activities:["hosted","registrationCount","withdrawn","uniqueGames"],
    sales:["orderCount","transactionAmount","itemCount","pendingPaymentCount"]
};
const storeKeys={...keys,overview:["reservationCount","orderCount","activityCount","registrationCount"],
    activities:["activityCount","registrationCount","seatCount","utilizationRate"]};
const extra={overview:["pendingReservationCount"],reservations:["pendingReservationCount"],
    rentals:["pendingReservationCount"],activities:["cancelledActivityCount","fullRate"],sales:["cancelledOrderCount"]};
const metrics={
    reservationCount:"有效預約（筆）",validReservationCount:"有效預約（筆）",orderCount:"非取消交易（筆）",
    activityCount:"活動場次（場）",registrationCount:"有效報名（場）",reservationAmount:"預約記錄金額（元）",
    reservedPeople:"預約總人次（人次）",cancelledReservationCount:"取消預約（筆）",pendingReservationCount:"待確認預約（筆）",
    rentalCount:"租借套次（套次）",rentalAmount:"租借記錄費用（元）",rentalsPerReservation:"每筆平均租借（套次）",
    seatCount:"可容納總席數（席）",utilizationRate:"名額使用率（%）",fullRate:"額滿率（%）",
    cancelledActivityCount:"取消活動（場）",hosted:"非取消發起（場）",withdrawn:"取消報名（筆）",
    uniqueGames:"有效報名桌遊（款）",transactionAmount:"交易記錄金額（元）",itemCount:"已知商品訂購件數（件）",
    pendingPaymentCount:"待付款訂單（筆）",cancelledOrderCount:"取消交易（筆）",people:"每筆平均人數（人）",
    bookings:"每30日預約頻率（筆）",orders:"每30日交易頻率（筆）",averageAmount:"平均每筆交易金額（元）",
    pendingRate:"待付款占比（%）"
};
const pref={slot:"時段（筆）",capacity:"桌型（筆）",game:"桌遊（套次）",type:"類型（套次）",product:"商品（件）"};
const prefKeys={overview:Object.keys(pref),reservations:["slot","capacity"],rentals:["game","type"],activities:[],sales:["product"]};
const decimalKeys=new Set(["rentalsPerReservation","people","bookings","orders"]);

// 只有通過格式檢查的數值欄可以保留負號，文字一律先檢查試算表公式前綴。
class Decimal {
    constructor(value){
        if(!/^-?\d+(\.\d{1,2})?$/.test(String(value)))throw Error("數字格式錯誤");
        this.value=String(value);
    }
}
function numeric(value,key=""){
    if(value==null)return null;
    if(typeof value==="number"&&!Number.isFinite(value))throw Error("數值無效");
    if(key.endsWith("Amount")||key.endsWith("Rate")||decimalKeys.has(key)){
        const [a,b=""]=new Decimal(value).value.split(".");
        return new Decimal(a+"."+b.padEnd(2,"0"));
    }
    return new Decimal(value);
}
function money(cents){
    if(cents==null)return null;
    if(!Number.isSafeInteger(cents))throw Error("金額精度異常");
    const digits=String(Math.abs(cents)).padStart(3,"0");
    return new Decimal((cents<0?"-":"")+digits.slice(0,-2)+"."+digits.slice(-2));
}
export function csvCell(value){
    if(value==null)return "";
    if(value instanceof Decimal)return value.value;
    if(typeof value==="number")return numeric(value).value;
    let text=String(value).replace(/\r\n?|\n/g,"\r\n");
    if(/^[\s\p{Cf}\p{Cc}]*[=+@＝＋－＠-]|^[\s\p{Cf}]*[\t\r\n]/u.test(text))text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
}
function serialize(rows){
    const width=rows.reduce((max,row)=>Math.max(max,row.length),0);
    return "\uFEFF"+rows.map(row=>row.map(csvCell).join(",")+",".repeat(width-row.length)).join("\r\n")+"\r\n";
}
const ref=id=>id==null?"":"#"+id;
function reason(k,row){
    if(k==="rentalsPerReservation"){
        if(row.validReservationCount===0)return "無有效預約";
        if(row.validReservationCount==null)return "有效預約筆數缺漏";
        if(row.rentalCount==null)return "租借套次資料缺漏";
        return "平均租借套次無法計算";
    }
    if(k==="people")return "無有效預約或人數缺漏";
    if(k==="averageAmount"||k==="pendingRate")return "無非取消交易或金額缺漏";
    if(k==="utilizationRate"||k==="fullRate")return "未有合資格場次、無席位或上限缺漏";
    if(k==="orderCount")return "交易資料不可用";
    if(k==="itemCount"&&row.orderCount)return "商品明細或數量缺漏";
    return "資料缺漏";
}
function appendStats(rows,data,fields,store){
    const label=k=>store&&k==="registrationCount"?"有效報名（人次）":metrics[k];
    rows.push(["統計範圍","日期",...fields.map(label),"缺值說明"]);
    function add(kind,s){
        const issues=fields.filter(k=>s[k]==null).map(k=>label(k)+"："+reason(k,s));
        rows.push([kind,s.date,...fields.map(k=>numeric(s[k],k)),issues.join("；")]);
    }
    add("期間統計",{...data.supplement,...data.summary});
    for(const d of data.daily)add("每日",d);
}
function appendComparison(rows,data){
    const {members,stats}=data;
    rows.push(["比較指標",...members.map(m=>ref(m.id)),"所選會員平均","有效人數","選取人數","最高會員","最低會員","最高最低差（百分比用百分點）","說明"]);
    for(const key of data.keys){
        if(!Object.hasOwn(metrics,key))throw Error("未支援的欄位");
        const s=stats[key];
        const missing=members.filter(m=>m.summary[key]==null).map(m=>ref(m.id)+" "+reason(key,m.summary));
        if(!s.count)missing.push("無有效樣本");
        else if(s.count===1)missing.push("有效樣本不足，不比較高低");
        else if(s.equal)missing.push("無差異");
        const refs=indexes=>indexes.map(i=>ref(members[i].id)).join("、");
        rows.push([metrics[key],...members.map(m=>numeric(m.summary[key],key)),numeric(s.average,key),
            s.count,members.length,refs(s.highest),refs(s.lowest),numeric(s.spread,key),missing.join("；")]);
    }
}
function appendPreferences(rows,m,page){
    for(const key of prefKeys[page]){
        const leaders=m.preferences[key];
        if(!leaders.length)rows.push(["偏好",ref(m.id),pref[key],null,null,"無可用紀錄"]);
        for(const item of leaders)rows.push(["偏好",ref(m.id),pref[key],item.label,numeric(item.value),leaders.length>1?"並列":""]);
    }
}
function appendRanking(rows,m,page,id=""){
    const list=m.ranking??m.topGames;
    if(!list)return;
    const unit={rentals:"套次",sales:"件",activities:id?"場":"人次"}[page];
    rows.push(["前五名","會員編號","項目編號","名稱","數量（"+unit+"）",...(page==="sales"?["歷史成交小計（元）","說明"]:[])]);
    if(!list.length)rows.push(["無可排行紀錄",id]);
    list.forEach((item,i)=>rows.push([i+1,id,ref(item.id??item.gameId),item.name??item.gameName,
        numeric(item.value??item.rentalCount),...(page==="sales"?[numeric(item.productAmount,"productAmount"),
            item.productAmount==null?"成交單價或數量缺漏":""]:[])]));
}

const states={confirmed:"已確認",completed:"已完成",cancelled:"已取消",pending:"待確認",open:"招募中",full:"已額滿",
    pending_payment:"待付款",processing:"處理中",ready_for_pickup:"待取貨",shipped:"已出貨"};
function appendDetails(rows,records,page){
    if(page==="overview")return;
    const headings={
        reservations:["時間","桌位容量","預約人數","預約記錄金額（元）"],
        rentals:["時間","關聯預約","桌遊編號","桌遊名稱","桌遊類型","歷史租借費用（元）"],
        activities:["桌遊編號","桌遊名稱","報名人次","上限","本人發起","有效報名","取消報名紀錄"],
        sales:["已知件數","交易記錄金額（元）"]
    };
    rows.push(["業務明細","日期","編號","狀態",...headings[page],"說明"]);
    if(!records.length)rows.push(["期間內無相關明細"]);
    for(const r of records){
        const known=r.items?.filter(x=>x.units!=null)??[];
        const fields={
            reservations:()=>[r.slot,numeric(r.capacity),numeric(r.people),money(r.cents)],
            rentals:()=>[r.slot,ref(r.booking),ref(r.gameId),r.game,r.category,money(r.cents)],
            activities:()=>[ref(r.gameId),r.game,numeric(r.participants),numeric(r.capacity),r.hosted?"是":"否",
                r.joined&&r.status!=="cancelled"?"是":"否",numeric(r.withdrawn)],
            sales:()=>[known.length?numeric(known.reduce((n,i)=>n+i.units,0)):null,money(r.cents)]
        }[page]();
        const issues=headings[page].filter((_,i)=>fields[i]==null||fields[i]==="").map(k=>k+"缺漏");
        if(known.length&&known.length<r.items.length)issues.push("僅計已知件數");
        rows.push(["紀錄",r.day,ref(r.id),Object.hasOwn(states,r.status)?states[r.status]:"未知狀態",...fields,issues.join("；")]);
    }
    if(page==="sales"){
        rows.push(["交易明細","交易編號","商品編號","商品名稱","成交單價（元）","件數","小計（元）","說明"]);
        for(const r of records)for(const item of r.items)rows.push(["商品",ref(r.id),ref(item.gameId),item.game,
            money(item.price),numeric(item.units),money(item.cents),item.price==null||item.units==null||item.cents==null?"單價、件數或小計缺漏":""]);
    }
}

export function createCsv({mode,report:page,from,to,memberIds},raw){
    const title=titles[mode][Object.keys(keys).indexOf(page)];
    if(!title||raw.period.from!==from||raw.period.to!==to)throw Error("報表期間不符");
    const store=mode==="store",single=mode==="member";
    const id=single?memberIds[0]:"";
    if(single&&(!/^[1-9]\d{0,18}$/.test(id)||id!==raw.member.id))throw Error("會員不符");
    if(store&&(raw.member||raw.members))throw Error("報表模式不符");
    const filename=["PLAY",title,...(single?[id]:[]),from.replaceAll("-",""),to.replaceAll("-","")].join("_")+".csv";
    const rows=[["報表","開始日期","結束日期","時區","資料粒度","會員編號"],
        [title,from,to,"Asia/Taipei",mode==="compare"?"期間比較":"期間統計與每日",ref(id||null)]];
    const data=single?displayReport(page,raw):raw;
    if(mode==="compare"){
        if(data.report!==page||memberIds.length!==data.members.length||data.members.some((m,i)=>m.id!==memberIds[i]))
            throw Error("比較對象不符");
        appendComparison(rows,data);
        for(const m of data.members)for(const issue of m.issues)rows.push(["資料品質",ref(m.id),issue]);
    }else{
        const supplements=store?extra[page]:page==="overview"?[]:extra[page].filter(k=>k!=="fullRate");
        appendStats(rows,data,[...(store?storeKeys:keys)[page],...supplements],store);
        for(const message of qualityMessages(page,data))rows.push(["資料品質",message]);
        if(store&&page==="overview")for(const [state,label] of [["open","招募中"],["full","已額滿"],["completed","已完成"]])
            rows.push(["活動狀態",label,numeric(data.supplement.activityStatuses[state])]);
        if(single){
            const p=data.preferences;
            const more={overview:["orderCount","bookings","orders","averageAmount"],reservations:["people"],sales:["averageAmount"]};
            for(const k of more[page]??[]){
                const v=k==="averageAmount"?p.average:k==="orderCount"?data.summary.orderCount:p[k];
                rows.push(["延伸統計",metrics[k],numeric(v,k),v==null?reason(k,data.summary):""]);
            }
            appendDetails(rows,data.records,page);
        }
        const group={overview:"時段",reservations:single?"時段":"桌型",rentals:"桌遊類型",activities:"活動狀態",sales:"交易狀態"};
        for(const d of data.distribution)rows.push(["分布",group[page],d.label,numeric(d.value)]);
        if(store&&page==="sales"){
            rows.push(["庫存提醒（目前快照，不受查詢日期影響）","商品名稱","庫存","低庫存門檻","狀態"]);
            if(data.availability?.inventory?.status==="unavailable"||!data.inventory)rows.push(["庫存資料不可用"]);
            else if(!data.inventory.length)rows.push(["目前無庫存警示"]);
            else for(const p of data.inventory)rows.push(["庫存",p.name,numeric(p.stock),numeric(p.threshold),p.status]);
        }
    }
    if(!store){
        rows.push(["偏好比較","會員編號","指標","項目","數量","說明"]);
        for(const m of single?[{...data,id}]:data.members)appendPreferences(rows,m,page);
    }
    if(mode==="compare")for(const m of data.members)appendRanking(rows,m,page,ref(m.id));
    else appendRanking(rows,data,page,ref(id||null));
    return {filename,csv:serialize(rows)};
}
