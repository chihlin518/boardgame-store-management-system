// 會員中心的預約、訂單與揪團共用讀取、篩選及詳情流程。
// 篩選與詳情視窗沿用 member-center.js（依 data-status 與 data-open 運作）。
import { cancelReservation, getMyReservations, TIME_SLOTS } from "./reservation-api.js";
import { getMyOrders } from "./shop-api.js";
import { esc, formatDate, formatDateWeek, formatTime, messageBox, money, readError } from "./page-utils.js";
import { fetchMyActivities } from "./group-api.js";
import { activityState, activityStateLabels, formatActivityRange, detailUrl } from "./group-data.js";
import { actionPrompt, promptLogin } from "./member-access.js";

const records = document.querySelector(".records");
const page = document.querySelector(".account-records")?.getAttribute("aria-label");
const show = records ? messageBox(records) : () => {};

// 重新套用目前的篩選條件並更新筆數。
function refreshFilter() {
    document.querySelector('[name="status"]:checked')?.dispatchEvent(new Event("change", { bubbles: true }));
}

function info(rows) {
    return rows.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("");
}

function record({ id, status, badge, badgeColor, title, summary, details, role = "", actions = "" }) {
    return `
        <article class="account-card record" data-status="${esc(status)}" data-role="${esc(role)}">
            <div class="record-meta">
                <span>${esc(summary.code)}</span>
                <strong class="badge ${badgeColor}">${esc(badge)}</strong>
            </div>
            <h3>${esc(title)}</h3>
            <dl class="record-info">${info(summary.rows)}</dl>
            <div class="record-actions">
                ${actions}
                <button type="button" class="primary-btn" data-open="${id}">查看詳情</button>
            </div>
            <dialog id="${id}" aria-labelledby="${id}-title">
                <button type="button" class="close-dialog" aria-label="關閉">×</button>
                <h2 id="${id}-title">${esc(title)}</h2>
                <dl class="record-info">${info(details)}</dl>
            </dialog>
        </article>`;
}

// ───────────────────────── 我的預約 ─────────────────────────

const BADGES = {
    confirmed: ["預約成功", "green"],
    pending: ["待確認", "yellow"],
    cancelled: ["已取消", "red"],
    completed: ["已完成", "gray"]
};

function renderReservations(list) {
    return list.map(item => {
        const [badge, color] = item.displayStatus === "已完成" && item.reservation_status !== "cancelled"
            ? BADGES.completed : BADGES[item.reservation_status] ?? [item.statusText, "gray"];
        const slot = TIME_SLOTS[formatTime(item.start_time)] ?? `${formatTime(item.start_time)}－${formatTime(item.end_time)}`;
        const when = `${formatDateWeek(item.start_time)} ${slot}`;
        const games = item.games.map(game => game.game_name).join("、") || "未借用桌遊";
        const rows = [["預約時間", when], ["預約桌號", item.table_number], ["遊玩人數", `${item.party_size ?? item.capacity} 人`]];
        return record({
            id: "reservation-" + item.reservation_id,
            status: item.displayStatus,
            badge, badgeColor: color,
            title: item.venueName,
            summary: { code: "預約編號 " + item.code, rows },
            details: [
                ...rows,
                ["預約編號", item.code],
                ["預約狀態", badge],
                ["借用桌遊", games],
                ["預約金額", item.total_amount == null ? "—" : money(item.total_amount)],
                ["預約人", [item.contact_name, item.contact_phone].filter(Boolean).join("　") || "—"],
                ...(item.note ? [["備註", item.note]] : []),
                ["地點", "PLAY! 桌遊"]
            ],
            actions: item.cancellable
                ? `<button type="button" class="secondary-btn" data-cancel="${item.reservation_id}">取消預約</button>` : ""
        });
    }).join("");
}

records?.addEventListener("click", async event => {
    const button = event.target.closest("[data-cancel]");
    if (!button) return;
    if (!await actionPrompt("確定要取消這筆預約嗎？", "取消後無法復原。", "確定取消")) return;
    if (!button.isConnected || button.disabled) return;
    button.disabled = true;
    show.loading("正在取消預約…");
    try {
        await cancelReservation(button.dataset.cancel);
        await loadRecords("預約已取消。");
    } catch (error) {
        button.disabled = false;
        if (error.status === 401) promptLogin("取消預約");
        show(error.code === "reservation_has_activity"
            ? "此預約已建立揪團活動，暫時無法取消預約。" : error.message, true);
    }
});

// ───────────────────────── 我的訂單 ─────────────────────────

const ORDER_BADGES = {
    pending_payment: ["待付款", "yellow"],
    processing: ["處理中", "blue"],
    shipped: ["已出貨", "green"],
    ready_for_pickup: ["待取貨", "green"],
    completed: ["已完成", "gray"],
    cancelled: ["已取消", "red"]
};

function renderOrders(orders) {
    return orders.map(order => {
        const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
        const subtotal = order.items.reduce((sum, item) => sum + item.subtotal, 0);
        const amount = `共 ${count} 件　${money(order.total_amount)}`;
        const [badge, color] = ORDER_BADGES[order.order_status] ?? ["未記錄", "gray"];
        const rows = [["訂購日期", formatDate(order.transaction_time)], ["訂單金額", amount]];
        return record({
            id: "order-" + order.transaction_id,
            status: badge,
            badge, badgeColor: color,
            title: order.items.map(item => item.product_name).join("、") || "訂單",
            summary: { code: "訂單編號 " + order.code, rows },
            details: [
                ...rows,
                ["訂單編號", order.code],
                ...order.items.map(item => [`${item.product_name} × ${item.quantity}`, money(item.subtotal)]),
                ["運費", money(order.shipping_fee ?? order.total_amount - subtotal)],
                ["取貨方式", !order.delivery_method ? "—" : order.delivery_method === "store" ? "門市自取" : "宅配到府"],
                ["付款方式", !order.payment_method ? "—" : order.payment_method === "transfer" ? "銀行轉帳" : order.delivery_method === "store" ? "門市付款" : "貨到付款"],
                ["收件人", [order.recipient_name, order.recipient_phone].filter(Boolean).join("　") || "—"],
                ...(order.shipping_address ? [["收件地址", `${order.postal_code ?? ""} ${order.shipping_address}`.trim()]] : []),
                ...(order.note ? [["備註", order.note]] : [])
            ]
        });
    }).join("");
}

function renderGroups(list) {
    return list.map(item => {
        const role = item.role === "host" ? "我發起的" : "我報名的";
        const state = activityState(item);
        const badge = activityStateLabels[state];
        const status = ["cancelled", "ended"].includes(state) ? badge : "進行中";
        const rows = [["活動時間", formatActivityRange(item)], ["桌遊", item.board_game.game_name],
            ["報名人數", item.participants_count + " / " + item.max_participants + " 人"]];
        return record({
            id: "group-" + (item.role === "host" ? "host" : "participant") + "-" + item.activity_id, role, status, badge,
            badgeColor: state === "open" ? "green" : state === "cancelled" ? "red" : "gray",
            title: item.title, summary: { code: role, rows },
            details: [...rows, ["活動地點", "PLAY! 桌遊"], ["狀態", badge], ["活動介紹", item.description || "—"]],
            actions: '<a class="secondary-btn" href="../group/' + detailUrl(item.activity_id) + '">活動頁面</a>'
        });
    }).join("");
}

const source = {
    "我的預約": [getMyReservations, renderReservations, "預約"],
    "我的訂單": [getMyOrders, renderOrders, "訂單"],
    "我的揪團": [fetchMyActivities, renderGroups, "揪團"]
}[page];
let revision = 0;
async function loadRecords(success = "") {
    const request = ++revision;
    const [fetchList, render, label] = source;
    records.dataset.state = "loading";
    records.replaceChildren();
    refreshFilter();
    show.loading("正在載入" + label + "紀錄…");
    try {
        const list = await fetchList();
        if (request !== revision) return;
        records.innerHTML = render(list);
        records.dataset.state = "ready";
        show(success);
    } catch (error) {
        if (request !== revision) return;
        records.dataset.state = "error";
        readError(show, error, () => loadRecords());
    }
    refreshFilter();
}

if (source && records) {
    let currentMember;
    document.addEventListener("member-ready", event => {
        if (currentMember === event.detail.member_id) return;
        currentMember = event.detail.member_id;
        loadRecords();
    });
    window.addEventListener("member-change", () => {
        revision++;
        currentMember = undefined;
        records.replaceChildren();
        records.dataset.state = "loading";
        show("");
        refreshFilter();
    });
    if (!document.querySelector(".account-main")?.hidden) loadRecords();
}
