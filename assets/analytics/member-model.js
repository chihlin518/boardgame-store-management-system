// 只處理同一會員、同一期間的業務紀錄。金額輸入為整數分。
import { calendar, money, sum } from "./bookings.js";
import { stockAlerts } from "./operations.js";

export const kinds = ["members","reservations","rentals","activities","products","sales"];
export const sections = ["overview","reservations","rentals","activities","sales"];
export const keywords = text => text.trim().toLowerCase().split(/\s+/).filter(Boolean);

export function mask({id,name,phone,email,created}) {
    return {id,name,created,phone:phone ? "••••" + (phone.length > 4 ? phone.slice(-3) : "") : null,
        email:email ? email.slice(0,1) + "•••@•••" : null};
}

export function publicRow(row) {
    if (row.kind === "members") return {kind:"members",...mask(row)};
    if (row.kind === "products") return {...row,status:stockAlerts([row])[0]?.status ?? "正常"};
    return row;
}

function groups(rows,key) {
    const map = new Map();
    for (const row of rows) {
        if (!map.has(row[key])) map.set(row[key],[]);
        map.get(row[key]).push(row);
    }
    return map;
}

const valid = r => ["confirmed","completed"].includes(r.status);
const active = r => r.status !== "cancelled";
const amount = rows => money(sum(rows,"cents"),rows.some(r=>r.cents == null));
const ratio = (n,d) => d && n != null ? Math.round(n*100/d)/100 : null;

function metrics(rows) {
    const bookings = rows.filter(r=>r.kind==="reservations");
    const confirmed = bookings.filter(valid);
    const games = rows.filter(r=>r.kind==="rentals" && valid(r));
    const events = rows.filter(r=>r.kind==="activities");
    const joined = events.filter(r=>active(r) && r.joined);
    const sales = rows.filter(r=>r.kind==="sales");
    const orders = sales.filter(active);
    return {
        validReservationCount:confirmed.length,reservationAmount:amount(confirmed),
        reservedPeople:confirmed.some(r=>r.people==null)?null:sum(confirmed,"people"),
        cancelledReservationCount:bookings.filter(r=>!active(r)).length,
        pendingReservationCount:bookings.filter(r=>r.status==="pending").length,
        rentalCount:games.length,rentalAmount:amount(games),
        rentalsPerReservation:ratio(games.length,confirmed.length),
        hosted:events.filter(r=>active(r)&&r.hosted).length, registrationCount:joined.length,
        withdrawn:sum(events,"withdrawn"), uniqueGames:new Set(joined.map(r=>r.gameId)).size,
        cancelledActivityCount:events.filter(r=>!active(r)).length,
        orderCount:orders.length,transactionAmount:amount(orders),
        itemCount:sum(orders.flatMap(r=>r.items),"units"),
        pendingPaymentCount:orders.filter(r=>r.status==="pending_payment").length,
        cancelledOrderCount:sales.length-orders.length
    };
}

function distribution(rows,label) {
    const counts = new Map();
    for(const row of rows) {
        const key = label(row);
        counts.set(key,(counts.get(key)??0)+1);
    }
    return [...counts].map(([label,value])=>({label,value}));
}

function rank(rows,products=false) {
    return [...groups(rows,"gameId")].filter(([id])=>id!=null).map(([id,list])=>({
        id,name:list[0].game || "未命名", value:products?sum(list,"units"):list.length,
        ...(products?{productAmount:amount(list)}:{})
    })).filter(r=>r.value>0).sort((a,b)=>b.value-a.value || a.id.localeCompare(b.id,"en",{numeric:true}));
}

const statuses = {open:"招募中",full:"已額滿",completed:"已完成",cancelled:"已取消",
    pending_payment:"待付款",processing:"處理中",ready_for_pickup:"待取貨",shipped:"已出貨"};

export function memberReport(period,section,member,rows) {
    const byDay = groups(rows,"day");
    const daily = calendar(period,[]).map(({date})=>({date,...metrics(byDay.get(date)??[])}));
    const summary=metrics(rows);
    const records=rows.filter(r=>r.kind===section).sort((a,b)=>b.day.localeCompare(a.day));
    const orders=rows.filter(r=>r.kind==="sales" && active(r));
    const items=orders.flatMap(r=>r.items);
    const games=rows.filter(r=>r.kind==="rentals" && valid(r));
    const bookings=rows.filter(r=>r.kind==="reservations" && valid(r));
    const slots=distribution(bookings,r=>r.slot);
    const types=distribution(games,r=>r.category || "未分類");
    const products=rank(items,true);
    const rentals=rank(games);
    const events=rank(records.filter(r=>section==="activities" && active(r) && r.joined));
    const warnings=[];
    if (summary.reservationAmount==null || summary.reservedPeople==null || summary.rentalAmount==null)
        warnings.push({message:"預約金額、人數或歷史租金有缺漏，受影響的數值顯示 —。"});
    if (summary.transactionAmount==null || orders.some(r=>!r.items.length) || items.some(i=>i.units==null || i.cents==null))
        warnings.push({message:"部分交易金額、明細、件數或歷史單價缺漏。保留交易，排行只計已知件數。"});
    const ranking={rentals,activities:events,sales:products}[section]?.slice(0,5);
    const status=distribution(records,r=>statuses[r.status]??r.status);
    const capacities=distribution(bookings,r=>r.capacity>0?r.capacity+" 人桌":"未知容量");
    const days=daily.length;
    const leaders=items=>{
        const best=Math.max(0,...items.map(r=>r.value));
        return items.filter(r=>r.value===best).map(r=>({label:r.label??(r.name+" #"+r.id),value:r.value}));
    };
    return {period,member:mask(member),last:[...byDay.keys()].sort().at(-1)??null,
        summary,daily,records,ranking,warnings,supplement:summary,
        distribution:section==="rentals"?types:["activities","sales"].includes(section)?status:slots,
        preferences:{slot:leaders(slots),capacity:leaders(capacities),game:leaders(rentals),
            type:leaders(types),product:leaders(products),days,
            people:ratio(summary.reservedPeople,bookings.length),
            bookings:ratio(bookings.length*30,days),orders:ratio(orders.length*30,days),
            average:ratio(summary.transactionAmount,orders.length)}};
}
