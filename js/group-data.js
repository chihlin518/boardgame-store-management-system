// 活動頁共用資料與 Demo 顯示規則。正式資料只由 Node.js API 取得。
export const activityDataSource = "api";

const MAX_BIGINT = 9223372036854775807n;

function validId(value) {
    const raw = typeof value === "number" && Number.isSafeInteger(value) ? String(value) : value;
    return typeof raw === "string" && raw.length <= 19 && /^[1-9]\d*$/.test(raw) && BigInt(raw) <= MAX_BIGINT;
}

export async function getActivities() {
    const { fetchActivities } = await import("./group-api.js");
    return fetchActivities();
}

export function parseEventId(search) {
    const raw = new URLSearchParams(search).get("event_id");
    if (raw === null || raw === "") throw new Error("缺少活動編號。");
    if (!validId(raw)) throw new Error("活動編號格式不正確。");
    return raw;
}

export async function getActivityById(activityId, load) {
    if (!validId(activityId)) throw new Error("活動編號格式不正確。");
    if (load) return load(String(activityId));
    const { fetchActivity } = await import("./group-api.js");
    return fetchActivity(String(activityId));
}

// 人數上限與有效報名人數都包含發起者；API 已只計算 registered。
export function remainingSeats(activity) {
    return Math.max(0, activity.max_participants - activity.participants_count);
}

// 已取消優先；結束時間可為 null，沒有結束時間時仍可由開始時間截止報名。
export function activityState(activity, now = new Date()) {
    if (activity.activity_status === "cancelled") return "cancelled";
    if (activity.activity_status === "completed" ||
        (activity.end_time && new Date(activity.end_time) <= now)) return "ended";
    if (new Date(activity.activity_time) <= now) return "closed";
    if (!["open", "full"].includes(activity.activity_status)) return "unknown";
    if (activity.activity_status === "full" || remainingSeats(activity) === 0) return "full";
    return "open";
}

export const activityStateLabels = {
    open: "招募中", full: "已額滿", closed: "報名截止", ended: "已結束",
    cancelled: "已取消", unknown: "暫不可報名"
};

export const unavailableMessages = {
    full: "此活動已額滿，無法報名。",
    closed: "此活動已截止報名。",
    ended: "此活動已結束，無法報名。",
    cancelled: "此活動已取消，無法報名。",
    unknown: "目前無法報名此活動。"
};

export function canJoinActivity(activity, now = new Date()) {
    return activityState(activity, now) === "open";
}

export function formatActivityTime(activityTime) {
    return new Intl.DateTimeFormat("zh-TW", {
        timeZone: "Asia/Taipei", year: "numeric", month: "numeric", day: "numeric",
        weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false
    }).format(new Date(activityTime));
}

export function formatActivityRange(activity) {
    const start = formatActivityTime(activity.activity_time);
    if (!activity.end_time) return start;
    const end = new Intl.DateTimeFormat("zh-TW", {
        timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hour12: false
    }).format(new Date(activity.end_time));
    return `${start}－${end}`;
}

function activityPageUrl(page, activityId) {
    if (!validId(activityId)) throw new Error("無效的活動編號");
    return `${page}.html?event_id=${activityId}`;
}

export function detailUrl(activityId) {
    return activityPageUrl("detail", activityId);
}

export function confirmUrl(activityId) {
    return activityPageUrl("confirm", activityId);
}

export function successUrl(activityId) {
    return activityPageUrl("success", activityId);
}

const recentRegistrationKey = "play-group-recent-registration-v1";

function browserSessionStorage() {
    try { return sessionStorage; } catch { return null; }
}

// 只控制完成頁文案；是否真的報名仍必須由伺服器的本人報名 API 證實。
export function markRecentRegistration(activityId, memberId, storage = browserSessionStorage(), time = Date.now()) {
    try {
        storage?.setItem(recentRegistrationKey, JSON.stringify({ activityId: String(activityId), memberId: String(memberId), time }));
    } catch { /* sessionStorage 不可用時，完成頁仍可顯示既有報名紀錄。 */ }
}

export function consumeRecentRegistration(activityId, memberId, storage = browserSessionStorage(), time = Date.now()) {
    try {
        const raw = storage?.getItem(recentRegistrationKey);
        storage?.removeItem(recentRegistrationKey);
        if (!raw) return false;
        const marker = JSON.parse(raw);
        return marker.activityId === String(activityId) && marker.memberId === String(memberId) &&
            Number.isFinite(marker.time) && time >= marker.time && time - marker.time < 5 * 60_000;
    } catch { return false; }
}
