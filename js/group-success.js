import { setLoading } from "./loading.js";
import { activityState, consumeRecentRegistration, detailUrl, formatActivityRange,
    getActivityById, parseEventId } from "./group-data.js";
import { getCurrentMember, promptLogin } from "./member-access.js";

async function fetchMyActivityRegistration(id) {
    const api = await import("./group-api.js");
    return api.fetchMyActivityRegistration(id);
}

export async function initGroupSuccess({ search = location.search, root = document, events = window,
    getMember = getCurrentMember, loadRegistration = fetchMyActivityRegistration,
    loadActivity = getActivityById, consumeRecent = consumeRecentRegistration,
    now = () => new Date() } = {}) {
    const main = root.querySelector("main[data-member-page]");
    const access = root.querySelector("#success-access");
    const accessMessage = root.querySelector("#success-access-message");
    const accessRetry = root.querySelector("#success-access-retry");
    const feedback = root.querySelector("#success-feedback");
    const message = root.querySelector("#success-message");
    const back = root.querySelector("#success-back");
    const retry = root.querySelector("#success-retry");
    const content = root.querySelector("#success-content");
    let id;
    let revision = 0;

    function showAccess(text, allowRetry = false, loading = false) {
        setLoading(access, loading);
        setLoading(feedback, loading);
        feedback.hidden = false;
        message.textContent = text;
        retry.hidden = !allowRetry;
        access.hidden = false;
        accessMessage.textContent = text;
        accessRetry.hidden = !allowRetry;
    }

    function clearPrivateState() {
        revision++;
        content.hidden = true;
        showAccess("正在確認會員身分…", false, true);
    }

    try {
        id = parseEventId(search);
        main.dataset.cancel = detailUrl(id);
    } catch (error) {
        message.textContent = error.message;
        back.hidden = false;
        showAccess(error.message);
        return;
    }

    async function refresh() {
        clearPrivateState();
        const request = revision;
        feedback.hidden = false;
        back.hidden = true;
        retry.hidden = true;

        let member;
        try {
            member = await getMember();
        } catch {
            if (request === revision) showAccess("暫時無法確認登入狀態，請重試。", true);
            return;
        }
        if (request !== revision) return;
        if (!member) {
            showAccess("請先登入會員，才能查看報名紀錄。");
            return;
        }
        const memberId = String(member.member_id);
        showAccess("正在確認報名紀錄…", false, true);
        try {
            // 只讀本人報名；完成頁初始載入、重新整理與 pageshow 均不送出 POST。
            const registration = await loadRegistration(id);
            if (request !== revision) return;
            if (registration.activity_id !== id || registration.registration_status !== "registered") {
                throw new Error("報名狀態資料不一致");
            }
            const activity = await loadActivity(id);
            if (request !== revision) return;
            if (!activity) {
                message.textContent = "找不到這場活動。";
                back.hidden = false;
                showAccess(message.textContent);
                return;
            }
            const latestMember = await getMember();
            if (request !== revision) return;
            if (!latestMember || String(latestMember.member_id) !== memberId) {
                clearPrivateState();
                showAccess("會員身分已變更，請重新確認。", true);
                return;
            }

            const state = activityState(activity, now());
            const recent = consumeRecent(id, memberId);
            const heading = root.querySelector("#success-heading-text");
            const status = root.querySelector("#success-status");
            if (state === "cancelled") {
                heading.textContent = "活動已取消";
                status.textContent = "你仍可查看這筆報名紀錄，但活動已取消。";
            } else if (state === "ended") {
                heading.textContent = "我的報名紀錄";
                status.textContent = "活動已結束。這是你的歷史報名紀錄。";
            } else {
                heading.textContent = recent ? "報名成功！" : "我的報名紀錄";
                status.textContent = recent ? "你的有效報名已確認，請留意活動資訊。" : "你已報名此活動。";
            }
            root.querySelector("#success-title").textContent = activity.title;
            root.querySelector("#success-game").textContent = activity.board_game.game_name;
            root.querySelector("#success-time").textContent = formatActivityRange(activity);
            root.querySelector("#success-detail").href = detailUrl(id);
            feedback.hidden = true;
            content.hidden = false;
            if (!main.hidden) access.hidden = true;
        } catch (error) {
            if (request !== revision) return;
            content.hidden = true;
            if (error.status === 401) {
                showAccess("登入已失效，請重新登入。", true);
                promptLogin(main.dataset.memberPage, location.href, false, main.dataset.cancel);
                return;
            }
            const notFound = error.status === 404 && error.code === "registration_not_found";
            message.textContent = notFound ? "查無你的有效報名紀錄。"
                : "目前無法確認報名紀錄，請稍後再試。";
            back.hidden = false;
            retry.hidden = notFound;
            showAccess(message.textContent, !notFound);
            if (!notFound) console.error("報名結果查詢失敗");
        }
    }

    retry.addEventListener("click", refresh);
    accessRetry.addEventListener("click", refresh);
    if (typeof MutationObserver !== "undefined") {
        new MutationObserver(() => { if (!main.hidden && !content.hidden) access.hidden = true; })
            .observe(main, { attributes: true, attributeFilter: ["hidden"] });
    }
    events.addEventListener("member-change", refresh);
    events.addEventListener("pagehide", clearPrivateState);
    events.addEventListener("pageshow", event => { if (event.persisted) refresh(); });
    await refresh();
}

if (typeof document !== "undefined" && document.querySelector("#success-content")) initGroupSuccess();
