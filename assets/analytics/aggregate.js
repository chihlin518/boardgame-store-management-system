// 由 server/analytics 的彙總邏輯產生：瀏覽器端只做彙總，資料由 rpc_analytics_* 提供。
import { shiftDate } from "./dates.js";
import { TIME_SLOTS } from "./slots.js";

// 僅用於報表統計。完整日期序列由 JS 補齊，台灣時區邊界在資料庫處理。

function calendar(period, rows) {
    const byDate = new Map(rows.map(row => [row.day, row]));
    const days = [];
    for (let date = period.from; ; date = shiftDate(date, 1)) {
        const row = byDate.get(date);
        days.push({
            date, validReservationCount: row?.valid_count ?? 0,
            pendingReservationCount: row?.pending ?? 0
        });
        if (date === period.to) return days;
    }
}

function sum(rows, key) {
    return rows.reduce((n, row) => n + row[key], 0);
}

// 資料庫先把 numeric 金額換算成整數分，回傳 API 時保留兩位小數。
function money(cents, missing) {
    if (missing) return null;
    if (!Number.isSafeInteger(cents)) throw new RangeError("金額超出安全範圍");
    return (cents / 100).toFixed(2);
}

function distribution(rows, label) {
    const totals = new Map();
    for (const row of rows) {
        const key = label(row);
        totals.set(key, (totals.get(key) ?? 0) + row.quantity);
    }
    return [...totals].map(([label, value]) => ({ label, value }));
}
// 純彙總函式，正式查詢與離線驗收站各自提供資料，不讀取資料庫或登入資訊。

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

function activityReport(period, rows) {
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

function stockAlerts(products) {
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

function salesReport(period, rows, products, inventory) {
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

// 各自分組後才合併日期。零報名活動仍計一場，發起者只依報名紀錄計入。
const overviewSql = "overviewSql";

function summarize(period, rows, orders = null) {
    const counts = new Map();
    for (const row of orders ?? []) {
        if (row.status !== "cancelled") counts.set(row.day,(counts.get(row.day) ?? 0) + row.quantity);
    }
    const slots = new Map(TIME_SLOTS.map(time => [time, 0]));
    const activityStatuses = { open: 0, full: 0, completed: 0 };
    const summary = { reservationCount: 0, orderCount: orders ? 0 : null, activityCount: 0, registrationCount: 0 };
    const supplement = { pendingReservationCount: 0, activityStatuses };
    const daily = rows.map(row => {
        for (const [time, count] of Object.entries(row.times ?? {}))
            slots.set(time, (slots.get(time) ?? 0) + count);
        for (const key of Object.keys(activityStatuses)) activityStatuses[key] += row[key];
        supplement.pendingReservationCount += row.pending;
        summary.reservationCount += row.reservations;
        const orderCount = orders ? counts.get(row.date) ?? 0 : null;
        if (orders) summary.orderCount += orderCount;
        summary.activityCount += row.activities;
        summary.registrationCount += row.registrations;
        return {
            date: row.date, reservationCount: row.reservations, pendingReservationCount: row.pending,
            orderCount, activityCount: row.activities, registrationCount: row.registrations
        };
    });
    const distribution = [...slots].sort(([a],[b]) => a.localeCompare(b)).map(([label,value]) => ({ label, value }));
    if (orders) return { period, summary, supplement, daily, distribution, warnings: [],
        availability: { orderCount: { status:"available" } } };
    const message = "無法確認全店交易資料的可見性，交易筆數暫不可用。";
    return { period, summary, supplement, daily, distribution,
        availability: { orderCount: { status: "unavailable", reason: "transactions_unavailable" } },
        warnings: [{ field: "orderCount", code: "transactions_unavailable", message }] };
}

async function queryOverview(client, period) {
    const orders = await canRead(client,["transactions"])
        ? (await client.query(orderCountsSql,[period.from,period.to])).rows : null;
    const { rows } = await client.query(overviewSql, [period.from, period.to]);
    if (!rows.length) throw new Error("缺少日期序列");
    return summarize(period, rows, orders);
}



// 預約主表直接加總。桌位分類另查，不讓任何明細影響金額及人數。
const reservationSql = "reservationSql";

const capacitySql = "capacitySql";

async function queryReservations(client, period) {
    const args = [period.from, period.to];
    const { rows } = await client.query(reservationSql, args);
    const capacities = await client.query(capacitySql, args);
    const totals = new Map(rows.map(row => [row.day, row]));
    const daily = calendar(period, rows).map(day => {
        const row = totals.get(day.date);
        return {
            ...day, reservationAmount: money(row?.cents ?? 0, row?.missing_amount),
            reservedPeople: row?.missing_people ? null : row?.people ?? 0,
            cancelledReservationCount: row?.cancelled ?? 0
        };
    });
    const missingAmountCount = sum(rows, "missing_amount");
    const missingPartySizeCount = sum(rows, "missing_people");
    const warnings = [];
    if (missingAmountCount) warnings.push({ code: "missing_amount", field: "reservationAmount",
        message: `${missingAmountCount} 筆有效預約缺少金額，受影響日期與期間總額顯示「—」。` });
    if (missingPartySizeCount) warnings.push({ code: "missing_party_size", field: "reservedPeople",
        message: `${missingPartySizeCount} 筆有效預約缺少人數，受影響日期與期間總人次顯示「—」。` });
    return {
        period, daily, warnings,
        summary: {
            validReservationCount: sum(rows, "valid_count"),
            reservationAmount: money(sum(rows, "cents"), missingAmountCount),
            reservedPeople: missingPartySizeCount ? null : sum(rows, "people"),
            cancelledReservationCount: sum(rows, "cancelled")
        },
        supplement: { pendingReservationCount: sum(rows, "pending"), missingAmountCount, missingPartySizeCount },
        distribution: distribution(capacities.rows, row => row.capacity > 0 ? row.capacity + " 人桌" : "未知容量")
    };
}


// 分母只看預約主表，含沒有租借的預約。每筆 reservation_games 代表一套實體桌遊。
const denominatorSql = "denominatorSql";
const rentalSql = "rentalSql";

function metrics(rows, validReservationCount) {
    const rentalCount = sum(rows, "quantity");
    const rentalAmount = money(sum(rows, "cents"), sum(rows, "missing_fee"));
    const rentalsPerReservation = validReservationCount
        ? Math.round(rentalCount * 100 / validReservationCount) / 100 : null;
    return { rentalCount, rentalAmount, validReservationCount, rentalsPerReservation };
}

async function queryRentals(client, period) {
    const args = [period.from, period.to];
    const counts = await client.query(denominatorSql, args);
    const { rows } = await client.query(rentalSql, args);
    const byDay = new Map();
    const games = new Map();
    let unmatched = 0;
    for (const row of rows) {
        if (!byDay.has(row.day)) byDay.set(row.day, []);
        byDay.get(row.day).push(row);
        if (row.game_id == null) {
            unmatched += row.quantity;
            continue;
        }
        if (!games.has(row.game_id)) games.set(row.game_id, {
            gameId: row.game_id, gameName: row.game_name?.trim() || "未命名桌遊", rentalCount: 0
        });
        games.get(row.game_id).rentalCount += row.quantity;
    }
    const topGames = [...games.values()].sort((a,b) =>
        b.rentalCount - a.rentalCount || (BigInt(a.gameId) < BigInt(b.gameId) ? -1 : 1)).slice(0,5);
    const daily = calendar(period, counts.rows).map(day => ({
        ...day, ...metrics(byDay.get(day.date) ?? [], day.validReservationCount)
    }));
    const missingFeeCount = sum(rows, "missing_fee");
    const warnings = [];
    if (missingFeeCount) warnings.push({ field: "rentalAmount", code: "missing_fee",
        message: `${missingFeeCount} 套缺少歷史單價，受影響日期與期間總費用顯示「—」。` });
    if (unmatched) warnings.push({ field: "topGames", code: "missing_game",
        message: `${unmatched} 套無法識別款式，計入套次及未分類，不列入排行榜。` });
    return {
        period, daily, topGames, warnings,
        summary: metrics(rows, sum(counts.rows, "valid_count")),
        supplement: { pendingReservationCount: sum(counts.rows, "pending"), missingFeeCount },
        distribution: distribution(rows, row => row.game_type?.trim() || "未分類")
    };
}



// 每場只出現一列。發起者也必須有有效報名，不從 activities.member_id 補人。
const activitySql = "activitySql";

async function queryActivities(client,period) {
    const {rows} = await client.query(activitySql,[period.from,period.to]);
    return activityReport(period,rows);
}



// 01 和 05 共用同一個日期範圍及交易主表。NULL 狀態沿用 shop.js 的非取消判定，另列未知。

const orderCountsSql = "orderCountsSql";

// 先將商品明細縮成每筆交易一列，無明細仍保留主表金額。
const salesSql = "salesSql";

const productSql = "productSql";

const inventorySql = "inventorySql";

async function querySales(client,period) {
    const args = [period.from,period.to];
    const sales = await client.query(salesSql,args);
    const products = await client.query(productSql,args);
    const inventory = await client.query(inventorySql);
    return salesReport(period,sales.rows,products.rows,inventory.rows);
}


const canRead = async () => true;
export const builders = { overview: queryOverview, reservations: queryReservations, rentals: queryRentals, activities: queryActivities, sales: querySales };
