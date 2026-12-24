import { setLoading, showProgress } from "./loading.js";
import { detailUrl } from "./group-data.js";
import { getCurrentMember, promptLogin } from "./member-access.js";

async function loadAvailableReservations() {
    const api = await import("./group-api.js");
    return api.fetchAvailableActivityReservations();
}

async function publishActivity(body) {
    const api = await import("./group-api.js");
    return api.createActivity(body);
}

const dateFormat = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei", year: "numeric", month: "numeric", day: "numeric", weekday: "short"
});
const timeFormat = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hour12: false
});

function validPositiveInteger(value) {
    return Number.isSafeInteger(value) && value > 0;
}

export function activityCapacityRange(reservation, game) {
    const values = [reservation?.party_size, reservation?.capacity, game?.min_players, game?.max_players];
    if (values.some(value => !validPositiveInteger(value))) {
        return { reason: "預約或桌遊人數資料不完整，暫時不能發起。" };
    }
    const maximum = Math.min(reservation.party_size, reservation.capacity, game.max_players);
    if (game.min_players > maximum) {
        return { reason: `這款桌遊至少需要 ${game.min_players} 人，超過此預約可設定的 ${maximum} 人。` };
    }
    return { minimum: game.min_players, maximum };
}

export function activityCreationDraft(reservation, game, values) {
    const range = activityCapacityRange(reservation, game);
    if (range.reason) throw new Error(range.reason);
    const title = typeof values.title === "string" ? values.title.trim() : "";
    if (!title || title.length > 100) throw new Error("活動名稱須為 1 至 100 個字。");
    const maxParticipants = Number(values.max_participants);
    if (!/^[1-9]\d*$/.test(String(values.max_participants)) || !Number.isSafeInteger(maxParticipants) ||
        maxParticipants < range.minimum || maxParticipants > range.maximum) {
        throw new Error(`活動人數上限須介於 ${range.minimum} 至 ${range.maximum} 人。`);
    }
    return {
        reservation_id: reservation.reservation_id,
        game_id: game.game_id,
        title,
        description: values.description?.trim() ?? "",
        max_participants: maxParticipants,
        join_as_organizer: values.join_as_organizer === true
    };
}

export function activityFieldProblems(reservation, game, values) {
    const title = typeof values.title === "string" ? values.title.trim() : "";
    const titleError = !title ? "請輸入活動名稱，不能只有空格。" :
        title.length > 100 ? "活動名稱最多 100 個字。" : "";
    const range = reservation && game ? activityCapacityRange(reservation, game) : null;
    let capacityError = "";
    let validCapacity = false;
    if (range && !range.reason) {
        const raw = String(values.max_participants ?? "");
        const number = Number(raw);
        if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(number)) {
            capacityError = `請輸入 ${range.minimum} 至 ${range.maximum} 人的整數。`;
        } else if (number < range.minimum) {
            capacityError = `至少需設定 ${range.minimum} 人；可設定範圍為 ${range.minimum} 至 ${range.maximum} 人。`;
        } else if (number > range.maximum) {
            capacityError = `最多只能設定 ${range.maximum} 人；可設定範圍為 ${range.minimum} 至 ${range.maximum} 人。`;
        } else validCapacity = true;
    }
    return { titleError, capacityError, validCapacity, range };
}

export async function initGroupCreate({ root = document, events = window, getMember = getCurrentMember,
    load = loadAvailableReservations, create = publishActivity,
    navigate = url => location.assign(url) } = {}) {
    const node = id => root.querySelector(`#create-${id}`);
    const main = root.querySelector("main[data-member-page]");
    const access = node("access");
    const accessMessage = node("access-message");
    const accessRetry = node("access-retry");
    const feedback = node("feedback");
    const message = node("message");
    const retry = node("retry");
    const bookingLink = node("booking-link");
    const form = node("form");
    const reservationSelect = node("reservation");
    const title = node("title");
    const date = node("date");
    const time = node("time");
    const venue = node("venue");
    const gameSelect = node("game");
    const gameHelp = node("game-help");
    const capacity = node("capacity");
    const capacityHelp = node("capacity-help");
    const description = node("description");
    const join = node("join");
    const seats = node("seats");
    const formMessage = node("form-message");
    const submit = node("submit");
    let reservations = [];
    let memberId = null;
    let revision = 0;
    let sending = false;

    function showAccess(text, canRetry = false, loading = false) {
        setLoading(access, loading);
        setLoading(feedback, loading);
        feedback.hidden = false;
        message.textContent = text;
        retry.hidden = !canRetry;
        access.hidden = false;
        accessMessage.textContent = text;
        accessRetry.hidden = !canRetry;
    }

    function option(select, value, text, disabled = false) {
        const item = root.createElement("option");
        item.value = value;
        item.textContent = text;
        item.disabled = disabled;
        select.append(item);
    }

    function selectedReservation() {
        return reservations.find(row => row.reservation_id === reservationSelect.value);
    }

    function selectedGame(reservation = selectedReservation()) {
        return reservation?.games.find(game => game.game_id === gameSelect.value);
    }

    function updateSeats(validCapacity, range) {
        const max = Number(capacity.value);
        const count = join.checked ? 1 : 0;
        seats.textContent = validCapacity
            ? `建立後有效人數 ${count} 人，剩餘 ${Math.max(0, max - count)} 個名額。${join.checked ? "發起者占用一席。" : "發起者尚未參加。"}`
            : range && !range.reason ? `請先設定 ${range.minimum} 至 ${range.maximum} 人，才能預覽剩餘名額。` :
                join.checked ? "發起者參加時會占用一席。" : "發起者不參加，初始人數為零。";
    }

    function updateSubmit() {
        const reservation = selectedReservation();
        const game = selectedGame(reservation);
        const problems = activityFieldProblems(reservation, game,
            { title: title.value, max_participants: capacity.value });
        title.setCustomValidity(problems.titleError);
        capacity.setCustomValidity(problems.capacityError);
        gameSelect.setCustomValidity(problems.range?.reason || "");
        submit.disabled = sending || !memberId || form.hidden;
        updateSeats(problems.validCapacity, problems.range);
        if (!sending && !formMessage.dataset.serverError) formMessage.textContent = "";
    }

    function clearGame() {
        gameSelect.replaceChildren();
        option(gameSelect, "", "請先選擇預約");
        gameSelect.value = "";
        gameSelect.disabled = true;
        capacity.value = "";
        capacity.min = "1";
        capacity.max = "";
        capacity.disabled = true;
        gameHelp.textContent = "僅能選擇該預約已借用的桌遊。";
        capacityHelp.textContent = "包含所有有效報名者。";
        updateSubmit();
    }

    function changeReservation() {
        const reservation = selectedReservation();
        clearGame();
        formMessage.textContent = "";
        delete formMessage.dataset.serverError;
        date.textContent = reservation ? dateFormat.format(new Date(reservation.start_time)) : "選擇預約後自動帶入";
        time.textContent = reservation ? `${timeFormat.format(new Date(reservation.start_time))}－${timeFormat.format(new Date(reservation.end_time))}` : "選擇預約後自動帶入";
        venue.textContent = reservation ? `${reservation.table_name || "桌位"}（${reservation.capacity} 人）` : "選擇預約後自動帶入";
        if (!reservation) return;
        gameSelect.replaceChildren();
        option(gameSelect, "", "請選擇主要桌遊");
        for (const game of reservation.games) {
            const range = activityCapacityRange(reservation, game);
            option(gameSelect, game.game_id,
                range.reason ? `${game.game_name}（${range.reason}）` : game.game_name,
                Boolean(range.reason));
        }
        gameSelect.disabled = false;
        gameHelp.textContent = reservation.games.some(game => activityCapacityRange(reservation, game).reason)
            ? "部分桌遊的最低人數超過可設定上限，已停用。"
            : "僅能選擇該預約已借用的桌遊。";
        updateSubmit();
    }

    function changeGame() {
        const reservation = selectedReservation();
        const game = selectedGame(reservation);
        capacity.value = "";
        capacity.disabled = true;
        formMessage.textContent = "";
        delete formMessage.dataset.serverError;
        if (reservation && game) {
            const range = activityCapacityRange(reservation, game);
            gameHelp.textContent = range.reason || `「${game.game_name}」支援 ${game.min_players}－${game.max_players} 人。`;
            capacityHelp.textContent = range.reason || `預約 ${reservation.party_size} 人、桌位 ${reservation.capacity} 人；活動上限可設 ${range.minimum}－${range.maximum} 人。`;
            if (!range.reason) {
                capacity.min = String(range.minimum);
                capacity.max = String(range.maximum);
                capacity.value = String(range.maximum);
                capacity.disabled = false;
            }
        } else {
            capacityHelp.textContent = "選擇桌遊後顯示可設定的人數範圍。";
        }
        updateSubmit();
    }

    function clearPrivateState() {
        revision++;
        memberId = null;
        reservations = [];
        form.hidden = true;
        submit.disabled = true;
        title.value = "";
        description.value = "";
        formMessage.textContent = "";
        reservationSelect.replaceChildren();
        option(reservationSelect, "", "請選擇預約");
        reservationSelect.value = "";
        clearGame();
        showAccess("正在確認會員身分…", false, true);
    }

    async function refresh() {
        clearPrivateState();
        const request = revision;
        feedback.hidden = false;
        retry.hidden = true;
        bookingLink.hidden = true;
        let member;
        try { member = await getMember(); }
        catch {
            if (request === revision) showAccess("暫時無法確認會員身分，請重試。", true);
            return;
        }
        if (request !== revision) return;
        if (!member) {
            showAccess("請先登入會員，才能發起揪團。");
            return;
        }
        const currentId = String(member.member_id);
        showAccess("正在查詢可用預約…", false, true);
        try {
            const list = await load();
            if (request !== revision) return;
            if (!Array.isArray(list)) throw new Error("預約資料格式不正確");
            const latest = await getMember();
            if (request !== revision) return;
            if (!latest || String(latest.member_id) !== currentId) {
                clearPrivateState();
                showAccess("會員身分已變更，請重新確認。", true);
                return;
            }
            reservations = list;
            memberId = currentId;
            if (!list.length) {
                setLoading(feedback, false);
                message.textContent = "目前沒有可用的已確認桌位預約，請先完成桌位與桌遊預約。";
                bookingLink.hidden = false;
                if (!main.hidden) access.hidden = true;
                return;
            }
            for (const row of list) {
                option(reservationSelect, row.reservation_id,
                    `${dateFormat.format(new Date(row.start_time))} ${timeFormat.format(new Date(row.start_time))}・${row.table_name || "桌位"}`);
            }
            feedback.hidden = true;
            form.hidden = false;
            if (!main.hidden) access.hidden = true;
            updateSubmit();
        } catch (error) {
            if (request !== revision) return;
            memberId = null;
            message.textContent = error.status === 401 ? "登入已失效，請重新登入。" : "目前無法取得可用預約，請稍後再試。";
            retry.hidden = false;
            showAccess(message.textContent, true);
            if (error.status === 401) {
                promptLogin(main.dataset.memberPage, location.href, false, main.dataset.cancel);
            } else console.error("查詢可用預約失敗");
        }
    }

    reservationSelect.addEventListener("change", changeReservation);
    gameSelect.addEventListener("change", changeGame);
    for (const field of [title, capacity]) {
        field.addEventListener("input", () => {
            delete formMessage.dataset.serverError;
            updateSubmit();
        });
    }
    join.addEventListener("input", updateSubmit);
    form.addEventListener("member-action", async () => {
        if (sending || submit.disabled || !form.reportValidity()) return;
        const reservation = selectedReservation();
        const game = selectedGame(reservation);
        let body;
        try {
            body = activityCreationDraft(reservation, game, { title: title.value,
                description: description.value, max_participants: capacity.value,
                join_as_organizer: join.checked });
        } catch (error) {
            updateSubmit();
            formMessage.textContent = error.message;
            return;
        }
        sending = true;
        submit.disabled = true;
        showProgress(submit, "發布中…");
        formMessage.textContent = "";
        const request = revision;
        let succeeded = false;
        try {
            const current = await getMember();
            if (request !== revision) return;
            if (!current || String(current.member_id) !== memberId) {
                await refresh();
                return;
            }
            const result = await create(body);
            if (request !== revision) return;
            succeeded = true;
            navigate(detailUrl(result.activity_id));
        } catch (error) {
            if (request !== revision) return;
            if (error.status === 401) {
                promptLogin(main.dataset.memberPage, location.href, false, main.dataset.cancel);
                return;
            }
            const conflict = ["reservation_already_used", "reservation_unavailable", "reservation_started",
                "reservation_not_found", "no_reserved_games", "game_not_reserved", "capacity_unavailable"].includes(error.code);
            if (conflict) await refresh();
            formMessage.textContent = error.message || "活動建立失敗，請稍後再試。";
            formMessage.dataset.serverError = "true";
            if (form.hidden) message.textContent = formMessage.textContent;
            if (!error.status || error.status >= 500) console.error("建立活動失敗");
        } finally {
            sending = false;
            if (!succeeded) {
                setLoading(submit, false);
                submit.textContent = "發布揪團";
                updateSubmit();
            }
        }
    });
    retry.addEventListener("click", refresh);
    accessRetry.addEventListener("click", refresh);
    if (typeof MutationObserver !== "undefined") {
        new MutationObserver(() => { if (!main.hidden && (form.hidden === false || bookingLink.hidden === false)) access.hidden = true; })
            .observe(main, { attributes: true, attributeFilter: ["hidden"] });
    }
    events.addEventListener("member-change", refresh);
    events.addEventListener("pagehide", clearPrivateState);
    events.addEventListener("pageshow", event => { if (event.persisted) refresh(); });
    await refresh();
}

if (typeof document !== "undefined" && document.querySelector("#create-form")) initGroupCreate();
