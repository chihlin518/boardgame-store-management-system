// 純彙總函式，正式查詢與離線驗收站各自提供資料，不讀取資料庫或登入資訊。
import { calendar, money, sum } from "./bookings.js";

const labels = new Map(Object.entries({
    open: "招募中", full: "已額滿", completed: "已完成", cancelled: "已取消",
    pending_payment: "待付款", processing: "處理中", shipped: "已出貨", ready_for_pickup: "待取貨"
}));
const rate = (n,d) => d > 0 ? Math.round(n * 10000 / d) / 100 : null;

function group(rows, key) {
    const groups = new Map();
    for (const row of rows) {
        if (!groups.has(row[key])) groups.set(row[key], []);
        groups.get(row[key]).push(row);
    }
    return groups;
}

function series(period, rows, metrics) {
    const byDay = group(rows, "day");
    const daily = calendar(period, []).map(({date}) => ({date, ...metrics(byDay.get(date) ?? [])}));
    const distribution = [...group(rows,"status")].map(([status, items]) => ({
        label: labels.get(status) ?? status, value: sum(items,"quantity")
    }));
    return { period, daily, distribution, warnings: [] };
}

function topFive(rows) {
    return rows.filter(r => r.value > 0 && r.id != null)
        .sort((a,b) => b.value - a.value || (BigInt(a.id) < BigInt(b.id) ? -1 : 1)).slice(0,5);
}

function eventMetrics(rows) {
    const active = rows.filter(r => r.status !== "cancelled");
    const eligible = active.filter(r => r.capacity > 0);
    const filled = eligible.filter(r => r.joined >= r.capacity).length;
    const registrationCount = sum(active,"joined");
    const seatCount = eligible.length === active.length ? sum(active,"capacity") : null;
    return { activityCount: active.length, registrationCount, seatCount,
        utilizationRate: rate(registrationCount,seatCount), fullRate: rate(filled,eligible.length),
        cancelledActivityCount: rows.length - active.length };
}

export function activityReport(period, rows) {
    const result = series(period,rows,eventMetrics);
    const {fullRate,cancelledActivityCount,...summary} = eventMetrics(rows);
    const active = rows.filter(r => r.status !== "cancelled");
    if (summary.seatCount == null) result.warnings.push({message:"部分活動缺少有效上限，席數及使用率暫缺，額滿率只計上限有效的活動。"});
    if (active.some(r => r.capacity > 0 && r.joined > r.capacity))
        result.warnings.push({message:"有活動報名人次超出上限，使用率依原始紀錄顯示。"});
    const ranking = topFive([...group(active,"id")].map(([id,items]) => ({
        id, name:items[0].name || "未命名桌遊", value:sum(items,"joined")
    })));
    return { ...result, summary, supplement:{fullRate,cancelledActivityCount}, ranking };
}

export function stockAlerts(products) {
    const alerts = [];
    for (const {name,stock,threshold} of products) {
        const issues = [];
        if (stock == null) issues.push("庫存缺漏");
        else if (stock < 0) issues.push("負庫存");
        else if (stock === 0) issues.push("缺貨");
        else if (stock <= threshold) issues.push("低庫存");
        if (threshold == null) issues.push("門檻缺漏");
        else if (threshold < 0) issues.push("門檻異常");
        if (issues.length) alerts.push({name,stock,threshold,status:issues.join(" · ")});
    }
    return alerts.sort((a,b) => Number(b.stock === 0) - Number(a.stock === 0) ||
        (a.stock ?? Infinity) - (b.stock ?? Infinity) || a.name.localeCompare(b.name,"zh-TW"));
}

function saleMetrics(rows) {
    const active = rows.filter(r => r.status !== "cancelled");
    return {
        orderCount:sum(active,"quantity"),
        transactionAmount:money(sum(active,"cents"),sum(active,"missing_amount")),
        itemCount:sum(active,"items"),
        pendingPaymentCount:sum(active.filter(r=>r.status==="pending_payment"),"quantity"),
        cancelledOrderCount:sum(rows,"quantity") - sum(active,"quantity")
    };
}

export function salesReport(period, rows, products, inventory) {
    const result = series(period,rows,saleMetrics);
    const {cancelledOrderCount,...summary} = saleMetrics(rows);
    const active = rows.filter(r => r.status !== "cancelled");
    const missingDetails = sum(active,"missing_details");
    if (missingDetails) result.warnings.push({message:`${missingDetails} 筆非取消交易缺少商品明細或數量。件數與排行只計已知明細，交易筆數及金額仍保留。`});
    if (summary.transactionAmount == null) result.warnings.push({message:"部分交易缺少金額，受影響日期及期間總額顯示「—」。"});
    if (sum(active,"missing_price")) result.warnings.push({message:"部分商品缺少歷史單價，相關商品小計顯示「—」。"});
    const ranking = topFive(products.map(p => ({id:p.id,name:p.name || "未命名商品",
        value:p.quantity, productAmount:money(p.cents,p.missing_price)})));
    return {...result, summary, supplement:{cancelledOrderCount,missingDetails}, ranking,
        inventory:stockAlerts(inventory)};
}
