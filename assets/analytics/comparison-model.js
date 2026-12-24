import {memberReport} from "./member-model.js";

// 前四個欄位為可切換的主指標。回應只提供本頁用到的彙總，不傳個人原始紀錄。
const fields={
    overview:["validReservationCount","rentalCount","registrationCount","transactionAmount",
        "orderCount","bookings","orders","averageAmount"],
    reservations:["validReservationCount","reservationAmount","reservedPeople","cancelledReservationCount",
        "pendingReservationCount","people","bookings"],
    rentals:["rentalCount","rentalAmount","validReservationCount","rentalsPerReservation"],
    activities:["hosted","registrationCount","withdrawn","uniqueGames"],
    sales:["orderCount","transactionAmount","itemCount","pendingPaymentCount","averageAmount","pendingRate","orders"]
};
const preferences={
    overview:["slot","capacity","game","type","product"],reservations:["slot","capacity"],
    rentals:["game","type"],activities:[],sales:["product"]
};
const pick=(source,keys)=>Object.fromEntries(keys.map(key=>[key,source[key]]));

// 金額由模型的十進位字串還原成整數分。衍生指標在比較與加總期間保留分子、分母。
function fraction(key,s,days){
    const ratio=(n,d)=>n==null||!d?null:[BigInt(n),BigInt(d)];
    const cents=s.transactionAmount==null?null:BigInt(s.transactionAmount.replace(".",""));
    switch(key){
        case "averageAmount":return ratio(cents,100n*BigInt(s.orderCount));
        case "bookings":return ratio(s.validReservationCount*30,days);
        case "orders":return ratio(s.orderCount*30,days);
        case "pendingRate":return ratio(s.pendingPaymentCount*100,s.orderCount);
        case "people":return ratio(s.reservedPeople,s.validReservationCount);
        case "rentalsPerReservation":return ratio(s.rentalCount,s.validReservationCount);
        default:return key.endsWith("Amount")?
            ratio(s[key]==null?null:s[key].replace(".",""),100):ratio(s[key],1);
    }
}
function decimal([n,d]){
    const scaled=((n<0n?-n:n)*200n+d)/(2n*d);
    return (n<0n?"-":"")+scaled/100n+"."+String(scaled%100n).padStart(2,"0");
}
const subtract=([a,b],[c,d])=>[a*d-b*c,b*d];
function stats(values){
    const valid=values.filter(Boolean);
    const count=valid.length;
    if(!count)return {count,average:null,spread:null,highest:[],lowest:[]};
    let low=valid[0],high=low,total=[0n,1n];
    for(const v of valid){
        if(subtract(v,low)[0]<0n)low=v;
        if(subtract(v,high)[0]>0n)high=v;
        total=subtract(total,[-v[0],v[1]]);
    }
    const equal=subtract(high,low)[0]===0n;
    const matches=target=>values.flatMap((v,i)=>!equal&&v&&subtract(v,target)[0]===0n?[i]:[]);
    return {count,average:decimal([total[0],total[1]*BigInt(count)]),
        spread:count<2?null:decimal(subtract(high,low)),equal,highest:matches(high),lowest:matches(low)};
}

export function comparisonData(period,report,subjects){
    const keys=fields[report],main=keys.slice(0,4);
    const fractions=Object.fromEntries(keys.map(key=>[key,[]]));
    const members=subjects.map(({id,name,rows})=>{
        const data=memberReport(period,report,{id,name},rows);
        const s={...data.summary};
        const issues=[];
        const orders=rows.filter(r=>r.kind==="sales"&&r.status!=="cancelled");
        const known=new Set(orders.filter(r=>r.items.some(i=>i.units!=null)).map(r=>r.day));
        if(orders.length&&!known.size)s.itemCount=null;
        if(report==="sales"||report==="overview"){
            if(orders.some(r=>!r.items.length||r.items.some(i=>i.units==null)))
                issues.push("商品明細或數量缺漏，件數與商品偏好僅依已知明細。");
            if(report==="sales"&&orders.some(r=>r.items.some(i=>i.price==null)))
                issues.push("商品歷史單價缺漏，相關小計暫缺。");
            if(s.transactionAmount==null)issues.push("交易記錄金額與平均金額暫缺。");
        }
        if(report==="reservations"){
            if(s.reservedPeople==null)issues.push("預約總人次與平均人數暫缺。");
            if(s.reservationAmount==null)issues.push("預約記錄金額暫缺。");
        }
        if(report==="rentals"&&s.rentalAmount==null)issues.push("歷史單價缺漏，租借記錄費用暫缺。");
        const summary={};
        for(const key of keys){
            const value=fraction(key,s,data.daily.length);
            fractions[key].push(value);
            summary[key]=value==null?null:key in s?s[key]:decimal(value);
        }
        const daily=data.daily.map(day=>{
            const result=pick(day,main);
            if(report==="sales"&&day.orderCount&&!known.has(day.date))result.itemCount=null;
            return {date:day.date,...result};
        });
        return {id,name,summary,daily,issues,preferences:pick(data.preferences,preferences[report]),
            ...(data.ranking?{ranking:data.ranking}:{})};
    });
    return {period,report,members,keys,stats:Object.fromEntries(keys.map(key=>[key,stats(fractions[key])]))};
}
