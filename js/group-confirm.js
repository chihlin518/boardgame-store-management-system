import { setLoading, showProgress } from "./loading.js";
import {
    activityState, activityStateLabels, canJoinActivity, detailUrl, formatActivityRange,
    getActivityById, markRecentRegistration, parseEventId, remainingSeats, successUrl, unavailableMessages
} from "./group-data.js";
import { getCurrentMember, promptLogin } from "./member-access.js";

const boundSubmitButtons = new WeakSet();

async function registerForActivity(id) {
    const api = await import("./group-api.js");
    return api.registerForActivity(id);
}

async function getMyRegistration(id) {
    const api = await import("./group-api.js");
    return api.fetchMyActivityRegistration(id);
}

export async function initGroupConfirm({ search = location.search, load = getActivityById,
    loadRegistration = getMyRegistration, getMember = getCurrentMember, register = registerForActivity,
    navigate = url => location.assign(url), root = document, events = window,
    now = () => new Date(), markRecent = markRecentRegistration } = {}) {
    const main = root.querySelector("main[data-member-page]");
    const access = root.querySelector("#confirm-access");
    const accessMessage = root.querySelector("#confirm-access-message");
    const accessRetry = root.querySelector("#confirm-access-retry");
    const feedback = root.querySelector("#confirm-feedback");
    const message = root.querySelector("#confirm-message");
    const back = root.querySelector("#confirm-back");
    const retry = root.querySelector("#confirm-retry");
    const content = root.querySelector("#confirm-content");
    const cancel = root.querySelector("#confirm-cancel");
    const submit = root.querySelector("#confirm-submit");
    if (boundSubmitButtons.has(submit)) return;
    boundSubmitButtons.add(submit);
    const notice = root.querySelector("#confirm-notice");
    const guidance = root.querySelector("#confirm-guidance");
    const existing = root.querySelector("#confirm-existing");
    let id;
    let revision = 0;
    let memberId = null;
    let currentActivity = null;
    let registered = false;
    let pending = false;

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
        memberId = null;
        currentActivity = null;
        registered = false;
        submit.disabled = true;
        content.hidden = true;
        existing.hidden = true;
        notice.hidden = true;
        guidance.textContent = "正在確認報名狀態…";
        showAccess("正在確認會員身分…", false, true);
    }

    function guidanceFor(state) {
        if (registered) {
            if (state === "cancelled") return "你已報名這場活動，但活動已取消。";
            if (state === "ended") return "你已報名這場活動；活動已結束。";
            return "你已報名這場活動。";
        }
        if (state === "open") return "送出後將建立你的活動報名紀錄。";
        if (state === "closed") return "活動已開始，報名截止。";
        return unavailableMessages[state] ?? "目前無法報名此活動。";
    }

    try {
        id = parseEventId(search);
        const target = detailUrl(id);
        main.dataset.cancel = target;
        cancel.href = target;
        back.href = target;
        back.textContent = "返回活動詳細";
    } catch (error) {
        main.dataset.cancel = "index.html";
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
            showAccess("請先登入會員，才能查看報名狀態。");
            return;
        }
        memberId = String(member.member_id);
        showAccess("正在確認報名狀態…", false, true);
        try {
            const activity = await load(id);
            if (request !== revision) return;
            if (!activity) {
                message.textContent = "找不到這場活動，請從活動總覽重新選擇。";
                back.hidden = false;
                showAccess(message.textContent);
                return;
            }
            let registration;
            try {
                registration = await loadRegistration(id);
            } catch (error) {
                if (error.status !== 404 || error.code !== "registration_not_found") throw error;
            }
            if (request !== revision) return;
            if (registration && (registration.activity_id !== id || registration.registration_status !== "registered")) {
                throw new Error("報名狀態資料不一致");
            }
            const latestMember = await getMember();
            if (request !== revision) return;
            if (!latestMember || String(latestMember.member_id) !== memberId) {
                clearPrivateState();
                showAccess("會員身分已變更，請重新確認。", true);
                return;
            }

            currentActivity = activity;
            registered = Boolean(registration);
            root.querySelector("#confirm-title").textContent = activity.title;
            root.querySelector("#confirm-time").textContent = formatActivityRange(activity);
            root.querySelector("#confirm-game").textContent = activity.board_game.game_name;
            root.querySelector("#confirm-organizer").textContent = activity.organizer_name ?? "會員發起";
            root.querySelector("#confirm-capacity").textContent = `${activity.max_participants} 人`;
            root.querySelector("#confirm-attendance").textContent = `${activity.participants_count} 人`;
            root.querySelector("#confirm-remaining").textContent = `${remainingSeats(activity)} 人`;
            const state = activityState(activity, now());
            const badge = root.querySelector("#confirm-state");
            badge.className = `recruiting state-${state}`;
            badge.textContent = activityStateLabels[state];
            guidance.textContent = guidanceFor(state);
            submit.disabled = registered || !canJoinActivity(activity, now());
            existing.hidden = !registered;
            if (registered) existing.href = successUrl(id);
            notice.hidden = true;
            notice.textContent = "";
            feedback.hidden = true;
            content.hidden = false;
            if (!main.hidden) access.hidden = true;
        } catch (error) {
            if (request !== revision) return;
            currentActivity = null;
            registered = false;
            content.hidden = true;
            feedback.hidden = false;
            if (error.status === 401) {
                showAccess("登入已失效，請重新登入。", true);
                promptLogin(main.dataset.memberPage, location.href, false, main.dataset.cancel);
            } else {
                message.textContent = "目前無法確認報名狀態，請稍後再試。";
                guidance.textContent = message.textContent;
                back.hidden = false;
                retry.hidden = false;
                showAccess(message.textContent, true);
                console.error("報名狀態查詢失敗");
            }
        }
    }

    submit.addEventListener("member-action", async () => {
        if (pending || registered || !currentActivity || !canJoinActivity(currentActivity, now())) return;
        pending = true;
        submit.disabled = true;
        showProgress(submit, "報名處理中…");
        notice.hidden = true;
        notice.textContent = "";
        const request = revision;
        let succeeded = false;
        try {
            const member = await getMember();
            if (request !== revision || !member || String(member.member_id) !== memberId) {
                await refresh();
                return;
            }
            await register(id);
            if (request !== revision) return;
            const latestMember = await getMember();
            if (request !== revision || !latestMember || String(latestMember.member_id) !== memberId) {
                await refresh();
                return;
            }
            succeeded = true;
            markRecent(id, memberId);
            navigate(successUrl(id));
        } catch (error) {
            if (request !== revision) return;
            if (error.status === 401) {
                promptLogin(main.dataset.memberPage, location.href, false, main.dataset.cancel);
                return;
            }
            const knownError = ["already_registered", "activity_full", "activity_cancelled", "activity_ended", "registration_closed", "activity_not_found", "activity_unavailable"].includes(error.code);
            if (knownError) {
                await refresh();
            }
            if (!content.hidden) {
                if (knownError) {
                    guidance.textContent = error.code === "already_registered" ? "你已報名這場活動。"
                        : error.message || "目前無法報名此活動。";
                    notice.hidden = true;
                } else {
                    notice.hidden = false;
                    notice.textContent = error.message || "報名未完成，請稍後再試。";
                }
            }
            if (!error.status || error.status >= 500) console.error("活動報名失敗");
        } finally {
            pending = false;
            if (!succeeded) {
                setLoading(submit, false);
                submit.textContent = "確認報名";
                submit.disabled = registered || !currentActivity || !canJoinActivity(currentActivity, now());
            }
        }
    });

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

if (typeof document !== "undefined" && document.querySelector("#confirm-content")) initGroupConfirm();
