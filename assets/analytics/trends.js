import {shiftDate} from "./dates.js";

const labels={auto:"自動",day:"每日",week:"每週",month:"每月"};
const registered=r=>r.kind==="activities"&&r.status!=="cancelled"&&r.joined;
const gameIdsAvailable=records=>records&&!records.some(r=>registered(r)&&r.gameId==null);
export function resolution(length,mode,key,{records,incompleteItems}={}){
    const auto=length<=31?"day":length<=90?"week":"month";
    const requested=mode==="auto"?auto:mode;
    let unit=requested,note="";
    if(length===1){
        unit="day";
        if(requested!=="day")note="僅一天，改用單日圖。";
    }else if(key==="uniqueGames"&&!gameIdsAvailable(records)&&requested!=="day"){
        unit="day";
        note="缺少跨日去重所需的桌遊編號，保留每日款數。";
    }else if(key==="itemCount"&&incompleteItems){
        unit="day";
        note="明細不完整，只列每日已知件數。";
    }
    const title=length===1?"單日":labels[unit];
    return {unit,title,description:(mode==="auto"?"自動 · ":"")+title+"　"+note};
}

// API 已切成台灣曆日。UTC 僅用來計算該日期的星期，不依瀏覽器所在時區。
function bucket(date,unit){
    if(unit==="month")return date.slice(0,7);
    const weekday=new Date(date+"T00:00:00Z").getUTCDay();
    return shiftDate(date,-((weekday+6)%7));
}
function sum(rows,key){
    if(rows.some(row=>row[key]==null))return null;
    if(key.endsWith("Amount")){
        const cents=rows.reduce((n,r)=>{
            const [whole,part=""]=String(r[key]).split(".");
            return n+BigInt(whole+part.padEnd(2,"0"));
        },0n);
        const digits=String(cents<0n?-cents:cents).padStart(3,"0");
        return (cents<0n?"-":"")+digits.slice(0,-2)+"."+digits.slice(-2);
    }
    return rows.reduce((total,row)=>total+row[key],0);
}
function aggregate(rows,key,games){
    if(key==="uniqueGames")return games?.size??0;
    const ratio={rentalsPerReservation:["rentalCount","validReservationCount",1],
        utilizationRate:["registrationCount","seatCount",100]}[key];
    if(!ratio)return sum(rows,key);
    const n=sum(rows,ratio[0]),d=sum(rows,ratio[1]);
    return n==null||!d?null:Math.round(n*(100*ratio[2])/d)/100;
}
export function trendRows(daily,key,unit,records){
    if(unit==="day"||key==="uniqueGames"&&!gameIdsAvailable(records))return daily;
    const groups=new Map(),games=new Map();
    for(const day of daily){
        const id=bucket(day.date,unit);
        if(!groups.has(id))groups.set(id,[]);
        groups.get(id).push(day);
    }
    if(key==="uniqueGames")for(const event of records){
        if(!registered(event)||event.day<daily[0].date||event.day>daily.at(-1).date)continue;
        const id=bucket(event.day,unit);
        if(!games.has(id))games.set(id,new Set());
        games.get(id).add(event.gameId);
    }
    return [...groups].map(([id,rows])=>{
        const start=rows[0].date,end=rows.at(-1).date;
        return {date:start===end?start:start+" ～ "+end,[key]:aggregate(rows,key,games.get(id))};
    });
}

export function dateTicks(rows){
    const years=rows[0].date.slice(0,4)!==rows.at(-1).date.slice(-10,-6);
    return {maxRotation:0,autoSkip:true,maxTicksLimit:7,callback(i){
        const label=this.getLabelForValue(i);
        if(rows.length===1&&label.length===10)return label;
        return label.split(" ～ ").map((d,index)=>(index?"至 ":"")+
            (years?d:d.slice(5)).replaceAll("-","/"));
    }};
}

export function timePicker(parent,mode,change){
    const container=document.createElement("div"),select=document.createElement("select");
    const hint=document.createElement("small");
    container.className="timePicker";
    select.setAttribute("aria-label","趨勢時間粒度");
    for(const [value,name] of Object.entries(labels))select.add(new Option(name,value));
    select.value=mode;
    select.onchange=()=>change(select.value);
    hint.setAttribute("aria-live","polite");
    container.append("時間粒度",select,hint);
    parent.before(container);
    return hint;
}
