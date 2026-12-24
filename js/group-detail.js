import { setLoading } from "./loading.js";
import {
    activityState, activityStateLabels, canJoinActivity, confirmUrl, formatActivityRange,
    getActivityById, parseEventId, remainingSeats
} from "./group-data.js";

export async function initGroupDetail({ search = location.search, load = getActivityById, root = document, now = () => new Date() } = {}) {
    const feedback = root.querySelector("#detail-feedback");
    const message = root.querySelector("#detail-message");
    const back = feedback.querySelector("a");
    const retry = root.querySelector("#detail-retry");
    const content = root.querySelector("#detail-content");
    content.hidden = true;
    feedback.hidden = false;
    back.hidden = true;
    message.textContent = "正在載入活動…";

    let id;
    try {
        id = parseEventId(search);
    } catch (error) {
        setLoading(feedback, false);
        message.textContent = error.message;
        back.hidden = false;
        return;
    }

    async function refresh() {
        setLoading(feedback, true);
        content.hidden = true;
        feedback.hidden = false;
        back.hidden = true;
        retry.hidden = true;
        message.textContent = "正在載入活動…";
        try {
            const activity = await load(id);
            if (!activity) {
                message.textContent = "找不到這場活動，請從活動總覽重新選擇。";
                back.hidden = false;
                return;
            }
            root.querySelector("#detail-title").textContent = activity.title;
            root.querySelector("#detail-description").textContent = activity.description ?? "";
            root.querySelector("#detail-organizer").textContent = activity.organizer_name ?? "會員發起";
            root.querySelector("#detail-time").textContent = formatActivityRange(activity);
            root.querySelector("#detail-game").textContent = activity.board_game.game_name;
            root.querySelector("#detail-type").textContent = activity.board_game.game_type ?? "未分類";
            root.querySelector("#detail-attendance").textContent = `${activity.participants_count} / ${activity.max_participants} 人`;
            const currentTime = now();
            const state = activityState(activity, currentTime);
            root.querySelector("#detail-remaining").textContent = state === "open"
                ? `尚有 ${remainingSeats(activity)} 個名額`
                : `剩餘名額 ${remainingSeats(activity)} 個（不可報名）`;
            const badge = root.querySelector("#detail-state");
            badge.className = `recruiting state-${state}`;
            badge.textContent = activityStateLabels[state];
            const seats = root.querySelector("#detail-seats");
            seats.replaceChildren(...Array.from({ length: activity.max_participants }, (_, index) => {
                const seat = root.createElement ? root.createElement("i") : document.createElement("i");
                if (index < activity.participants_count) seat.className = "taken";
                return seat;
            }));

            const join = root.querySelector("#detail-join");
            const unavailable = root.querySelector("#detail-unavailable");
            const joinable = canJoinActivity(activity, currentTime);
            join.hidden = !joinable;
            unavailable.hidden = joinable;
            if (joinable) join.href = confirmUrl(activity.activity_id);
            else unavailable.textContent = activityStateLabels[state];

            feedback.hidden = true;
            content.hidden = false;
        } catch {
            message.textContent = "目前無法取得活動資料，請稍後再試。";
            back.hidden = false;
            retry.hidden = false;
            console.error("活動詳細載入失敗");
        } finally {
            setLoading(feedback, false);
        }
    }
    retry.addEventListener("click", refresh);
    await refresh();
    window.addEventListener("pageshow", event => { if (event.persisted) refresh(); });
}

if (typeof document !== "undefined" && document.querySelector("#detail-content")) initGroupDetail();
