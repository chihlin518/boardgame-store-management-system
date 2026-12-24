// 預約流程：選擇場地 → 選擇桌遊 → 確認資訊 → 預約成功。
// 各步驟以網址傳遞 booking_date、booking_time、booking_people、venue、games（桌遊編號，逗號分隔），
// 空桌、桌遊與建立預約都向 API 查詢（js/reservation-api.js）。
import { createReservation, getAvailableTables, getBoardGames, getReservation, SLOT_HOURS, TIME_SLOTS, VENUES } from "./reservation-api.js";
import { colorOf, coverImage, esc, formatDate, formatTime, messageBox, readError, money, todayInTaipei } from "./page-utils.js";
import { openGameDetail } from "./game-detail.js";
import { setupReservationConfirmControl } from "./reservation-confirm-control.js";
import { promptLogin } from "./member-access.js";

const HOURS = SLOT_HOURS;
const MAX_GAMES = 5;
const VENUE_STYLE = {
    "table-4": { color: "yellow", label: "四人桌" },
    "table-6": { color: "blue", label: "六人桌" },
    "private-room": { color: "green", label: "獨立包廂" }
};

const params = new URLSearchParams(location.search);
const pick = (key, test) => (test(params.get(key) ?? "") ? params.get(key) : "");
const state = {
    booking_date: pick("booking_date", value => /^\d{4}-\d{2}-\d{2}$/.test(value)),
    booking_time: pick("booking_time", value => Object.hasOwn(TIME_SLOTS, value)),
    booking_people: pick("booking_people", value => /^[1-8]$/.test(value)),
    venue: pick("venue", value => Object.hasOwn(VENUES, value)),
    games: [...new Set((params.get("games") ?? "").split(",").filter(id => /^\d+$/.test(id)).map(Number))]
};

let gamesById = new Map();
const gameFee = game => Number(game.rental_fee ?? 0);
const selectedGames = () => state.games.map(id => gamesById.get(id)).filter(Boolean);
const venueCost = () => (VENUES[state.venue]?.hourlyPrice ?? 0) * HOURS;
const gamesCost = () => selectedGames().reduce((sum, game) => sum + gameFee(game), 0);
const hasSlot = () => state.booking_date && state.booking_time && state.booking_people;

function startOf(date = state.booking_date, time = state.booking_time) {
    return new Date(`${date}T${time}:00+08:00`);
}

function queryString(extra = {}) {
    const query = new URLSearchParams();
    for (const key of ["booking_date", "booking_time", "booking_people", "venue"]) {
        if (state[key]) query.set(key, state[key]);
    }
    if (state.games.length) query.set("games", state.games.join(","));
    for (const [key, value] of Object.entries(extra)) query.set(key, value);
    return query.toString();
}

function updateLinks() {
    for (const link of document.querySelectorAll("[data-booking-link]")) link.search = queryString();
}

function renderSummary() {
    for (const row of document.querySelectorAll("[data-booking]")) {
        const key = row.dataset.booking;
        let text = "";
        if (key === "booking_date" && state.booking_date) text = state.booking_date.replaceAll("-", "/");
        else if (key === "booking_time") text = TIME_SLOTS[state.booking_time] ?? "";
        else if (key === "booking_people" && state.booking_people) text = state.booking_people + " 人";
        else if (key === "venue") text = VENUES[state.venue]?.name ?? "";
        else if (key === "games") text = selectedGames().map(game => game.game_name).join("、");
        row.textContent = text || "尚未選擇";
        row.classList.toggle("pending-text", !text);
    }
}

function refresh() {
    renderSummary();
    updateLinks();
    renderCosts?.();
}

let renderCosts = null;

// 下一步前檢查必填資料，未完成就留在本頁並提示。
function reportSelection(field, message) {
    field.setCustomValidity(message);
    field.reportValidity();
    // 其他選項也能滿足條件，不把錯誤永久留在第一個選項。
    field.setCustomValidity("");
}

function guardNext(link, check, show, findField) {
    link?.addEventListener("click", event => {
        const problem = check();
        if (!problem) return;
        event.preventDefault();
        const field = findField();
        if (field) reportSelection(field, problem);
        else show(problem, true);
    });
}

function missingSlot() {
    if (!state.booking_date || !state.booking_time) return "請選擇遊玩日期與時段。";
    if (startOf() <= new Date()) return "這個時段已經過了，請改選其他時段。";
    if (!state.booking_people) return "請選擇遊玩人數。";
    if (!state.venue) return "請選擇遊玩場地。";
    return "";
}

// ───────────────────────── 步驟一：選擇場地 ─────────────────────────

async function initVenuePage(list) {
    const fields = document.querySelectorAll(".booking-fields [name]");
    const dateField = document.querySelector('.booking-fields [name="booking_date"]');
    const timeField = document.querySelector('.booking-fields [name="booking_time"]');
    const radios = list.querySelectorAll('input[name="venue"]');
    const show = messageBox(document.querySelector(".booking-fields"));
    const today = todayInTaipei();

    dateField.min = today;
    for (const field of fields) {
        if (state[field.name]) field.value = state[field.name];
    }
    if (!dateField.value || dateField.value < today) dateField.value = today;
    if (state.venue) list.querySelector(`input[value="${state.venue}"]`).checked = true;

    for (const radio of radios) {
        const note = radio.closest(".venue-card").querySelector(".venue-info p");
        note.dataset.base = note.textContent.trim();
    }

    // 今天已經過去的時段不能選。
    function disablePastSlots() {
        const now = new Date();
        for (const option of timeField.options) {
            option.disabled = Boolean(option.value) && startOf(dateField.value, option.value) <= now;
        }
        if (timeField.selectedOptions[0]?.disabled) {
            timeField.value = [...timeField.options].find(option => option.value && !option.disabled)?.value ?? "";
        }
    }

    function readFields() {
        for (const field of fields) state[field.name] = field.value;
        state.venue = list.querySelector('input[name="venue"]:checked')?.value ?? "";
    }

    renderCosts = () => {
        document.querySelector(".summary-total strong").textContent = money(venueCost());
    };

    let request = 0;
    async function checkTables() {
        const current = ++request;
        if (!hasSlot()) {
            show("");
            return;
        }
        show.loading("正在查詢空桌…");
        try {
            const tables = await getAvailableTables({
                date: state.booking_date, time: state.booking_time, people: state.booking_people
            });
            if (current !== request) return;
            const open = new Set(tables.map(table => table.venue));
            for (const radio of radios) {
                const venue = VENUES[radio.value];
                const tooSmall = Number(state.booking_people) > venue.capacity;
                const full = !open.has(radio.value);
                radio.disabled = tooSmall || full;
                const note = radio.closest(".venue-card").querySelector(".venue-info p");
                note.textContent = note.dataset.base + (tooSmall ? "・人數超過" : full ? "・此時段已訂滿" : "・尚有空位");
            }
            const checked = list.querySelector('input[name="venue"]:checked');
            if (!checked || checked.disabled) {
                const first = [...radios].find(radio => !radio.disabled);
                if (checked) checked.checked = false;
                if (first) first.checked = true;
            }
            readFields();
            refresh();
            show(open.size ? "" : "這個時段已沒有空桌，請改選其他時段。", !open.size);
        } catch (error) {
            if (current === request) readError(show, error, checkTables);
        }
    }

    function onChange() {
        disablePastSlots();
        readFields();
        refresh();
        checkTables();
    }

    for (const field of fields) field.addEventListener("change", onChange);
    for (const radio of radios) radio.addEventListener("change", onChange);
    guardNext(document.querySelector('.booking-summary .primary-btn[data-booking-link]'), missingSlot, show, () => {
        if (!state.booking_date || dateField.value < today) return dateField;
        if (!state.booking_time || startOf() <= new Date()) return timeField;
        if (!state.booking_people) return document.querySelector('[name="booking_people"]');
        return list.querySelector('input[name="venue"]:enabled');
    });
    window.addEventListener("pageshow", event => event.persisted && onChange());
    onChange();
}

// ───────────────────────── 步驟二：選擇桌遊 ─────────────────────────

function gameCard(game) {
    const checked = state.games.includes(game.game_id) ? " checked" : "";
    const disabled = game.copies > 0 ? "" : " disabled";

    return `
        <article class="game-card" data-type="${esc(game.game_type)}" data-name="${esc(game.game_name)}">
            <span class="game-image game-${colorOf(game.game_id)}">${esc(game.game_name)}${coverImage(game.image_url, game.game_name)}</span>
            <div class="game-info">
                <span class="game-tag">${esc(game.game_type ?? "桌遊")}</span>
                <span class="game-name">${esc(game.game_name)}</span>
                <span class="game-meta">${game.min_players}－${game.max_players} 人・${game.play_time ?? "—"} 分鐘</span>
                <span class="game-description">${esc(game.description ?? "")}${game.description ? "<br>" : ""}${game.copies > 0 ? `此時段可借用 ${game.copies} 套` : "此時段已全部借出"}</span>
                <div class="game-card-bottom">
                    <strong>${money(gameFee(game))}</strong>
                    <label class="game-select">
                        <input type="checkbox" name="games[]" value="${game.game_id}"
                               aria-label="選擇${esc(game.game_name)}"${checked}${disabled}>
                    </label>
                </div>
                <button type="button" class="game-detail-btn" data-detail="${game.game_id}"
                        aria-haspopup="dialog" aria-label="查看${esc(game.game_name)}詳情">查看詳情</button>
            </div>
        </article>`;
}

async function initGamesPage(list) {
    const show = messageBox(list);
    const filters = document.querySelector(".game-filters");
    const search = document.querySelector('[name="game_search"]');
    list.addEventListener("click", event => {
        const button = event.target.closest("button[data-detail]");
        if (!button) return;
        const game = gamesById.get(Number(button.dataset.detail));
        if (game) openGameDetail(game, button);
    });

    renderCosts = () => {
        const games = selectedGames();
        const box = document.querySelector(".selected-games");
        box.innerHTML = `<h3>已選擇桌遊（${games.length}）</h3>` + (games.length
            ? games.map(game => `<div class="selected-game-row"><span>${esc(game.game_name)}</span><strong>${money(gameFee(game))}</strong></div>`).join("")
            : '<p class="pending-text">尚未選擇</p>');
        const costs = document.querySelectorAll(".booking-cost .summary-row span:last-child");
        costs[0].textContent = money(venueCost());
        costs[1].textContent = money(gamesCost());
        document.querySelector(".summary-total strong").textContent = money(venueCost() + gamesCost());
    };

    function applyFilters() {
        const type = filters.querySelector("input:checked")?.value ?? "all";
        const keyword = search.value.trim().toLowerCase();
        let visible = 0;
        for (const card of list.querySelectorAll(".game-card")) {
            card.hidden = (type !== "all" && card.dataset.type !== type) ||
                (keyword && !card.dataset.name.toLowerCase().includes(keyword));
            if (!card.hidden) visible++;
        }
        show(visible ? "" : "找不到符合的桌遊。");
    }

    list.innerHTML = "";
    show.loading("正在載入桌遊…");
    renderSummary();
    updateLinks();
    filters.replaceChildren();
    document.querySelector(".selected-games").replaceChildren();
    document.querySelectorAll(".booking-cost .summary-row span:last-child, .summary-total strong")
        .forEach(value => value.textContent = "—");
    const next = document.querySelector('.booking-summary .primary-btn[data-booking-link]');
    next.inert = true;
    try {
        const games = await getBoardGames({
            people: state.booking_people || undefined,
            date: state.booking_date || undefined,
            time: state.booking_time || undefined
        });
        gamesById = new Map(games.map(game => [game.game_id, game]));
        state.games = state.games.filter(id => gamesById.get(id)?.copies > 0);
        list.innerHTML = games.map(gameCard).join("");
        const types = [...new Set(games.map(game => game.game_type).filter(Boolean))];
        filters.innerHTML = ['<label class="filter-option"><input type="radio" name="category" value="all" checked><span>全部</span></label>',
            ...types.map(type => `<label class="filter-option"><input type="radio" name="category" value="${esc(type)}"><span>${esc(type)}</span></label>`)
        ].join("");
        if (games.length) applyFilters();
        else show("目前沒有適合這個人數的桌遊。");
        refresh();
        next.inert = false;
    } catch (error) {
        readError(show, error);
        return;
    }

    list.addEventListener("change", event => {
        if (event.target.name !== "games[]") return;
        const id = Number(event.target.value);
        if (event.target.checked && state.games.length >= MAX_GAMES) {
            event.target.checked = false;
            return reportSelection(event.target, `一次最多借用 ${MAX_GAMES} 款桌遊。`);
        }
        state.games = event.target.checked ? [...state.games, id] : state.games.filter(item => item !== id);
        if (state.games.length) show("");
        refresh();
    });
    filters.addEventListener("change", applyFilters);
    search.addEventListener("input", applyFilters);
    guardNext(next, () => {
        const problem = missingSlot();
        if (problem) return problem + "請回上一步修改。";
        return state.games.length ? "" : "請至少選擇一款桌遊。";
    }, show, () => missingSlot() ? null : list.querySelector('.game-card:not([hidden]) input[type="checkbox"]:enabled'));
}

// ───────────────────────── 步驟三：確認資訊 ─────────────────────────

async function initConfirmPage(form) {
    const content = document.querySelector(".booking-content");
    const show = messageBox(content, { prepend: true });
    const button = document.querySelector('.booking-summary button[data-login]');
    const agreement = document.querySelector('[name="confirm_agreement"]');
    const asideShow = messageBox(button);

    const venue = VENUES[state.venue];
    const style = VENUE_STYLE[state.venue];
    const image = document.querySelector(".confirm-venue .venue-image");
    if (venue) {
        image.className = `venue-image venue-${style.color}`;
        image.textContent = style.label;
        document.querySelector(".confirm-venue-info h3").textContent = venue.name;
    }

    renderCosts = () => {
        const games = selectedGames();
        document.querySelector(".confirm-game-list").closest(".booking-panel")
            .querySelector(".panel-title").textContent = `已選擇桌遊（${games.length}）`;
        document.querySelector(".confirm-game-list").innerHTML = games.map(game => `
            <article class="confirm-game">
                <div class="confirm-game-image game-${colorOf(game.game_id)}">${esc(game.game_name)}${coverImage(game.image_url, game.game_name)}</div>
                <div class="confirm-game-info">
                    <span class="game-tag">${esc(game.game_type ?? "桌遊")}</span>
                    <h3>${esc(game.game_name)}</h3>
                    <p>${game.min_players}－${game.max_players} 人・${game.play_time ?? "—"} 分鐘</p>
                    <p>租借數量：1</p>
                </div>
                <strong class="confirm-game-price">${money(gameFee(game))}</strong>
            </article>`).join("") || '<p class="pending-text">尚未選擇桌遊</p>';
        document.querySelector(".booking-summary .summary-list").innerHTML = `
            <div class="summary-row"><dt>場地費用</dt><dd>${money(venueCost())}</dd></div>
            <div class="confirm-cost-detail">${money(venue?.hourlyPrice ?? 0)} × ${HOURS} 小時</div>
            <div class="summary-row"><dt>桌遊費用</dt><dd>${money(gamesCost())}</dd></div>
            ${games.map(game => `<div class="confirm-cost-detail">${esc(game.game_name)} ${money(gameFee(game))}</div>`).join("")}`;
        document.querySelector(".booking-summary .summary-total strong").textContent = money(venueCost() + gamesCost());
    };

    const problem = missingSlot();
    if (problem) {
        show(problem + "請回到上一步重新選擇。", true);
    }
    renderSummary();
    updateLinks();
    const gameList = document.querySelector(".confirm-game-list");
    gameList.replaceChildren();
    gameList.closest(".booking-panel").querySelector(".panel-title").textContent = "已選擇桌遊";
    document.querySelector(".booking-summary .summary-list").replaceChildren();
    document.querySelector(".booking-summary .summary-total strong").textContent = "—";
    if (!problem) show.loading("正在載入預約明細…");
    try {
        gamesById = new Map((await getBoardGames()).map(game => [game.game_id, game]));
        refresh();
        if (!problem) show("");
    } catch (error) {
        readError(show, error);
        return;
    }

    const confirmControl = setupReservationConfirmControl({ form, agreement, button });

    // 登入會員時帶入姓名、電話與電子郵件。
    import("./member-access.js").then(({ getCurrentMember }) => getCurrentMember()).then(member => {
        if (!member) return;
        const fill = (name, value) => {
            const field = form.elements[name];
            if (field && !field.value && value) field.value = value;
        };
        fill("customer_name", member.name);
        fill("customer_phone", member.phone);
        fill("customer_email", member.email);
    }).catch(() => {});

    let sending = false;
    document.addEventListener("member-action", async event => {
        if (event.target !== button && event.target !== form) return;
        if (sending || button.disabled) return;
        const issue = missingSlot();
        if (issue) return asideShow(issue, true);
        if (!form.reportValidity()) return;
        if (!confirmControl.checkAgreement()) return;

        sending = true;
        confirmControl.setSending(true);
        asideShow.loading("正在送出預約…");
        try {
            const reservation = await createReservation({
                date: state.booking_date, time: state.booking_time,
                people: state.booking_people, venue: state.venue,
                gameIds: state.games,
                contactName: form.elements.customer_name.value,
                contactPhone: form.elements.customer_phone.value,
                contactEmail: form.elements.customer_email.value,
                note: form.elements.customer_note?.value
            });
            location.assign("success.html?" + queryString({
                reservation_id: reservation.reservation_id,
                table: reservation.table_number
            }));
        } catch (error) {
            asideShow(error.message, true);
            if (error.status === 401) promptLogin("確認預約");
            sending = false;
            confirmControl.setSending(false);
        }
    });
}

// ───────────────────────── 步驟四：預約成功 ─────────────────────────

async function initSuccessPage(codeBox) {
    const id = params.get("reservation_id");
    const card = codeBox.closest(".success-card");
    const show = messageBox(card, { prepend: true });
    if (!/^[1-9]\d*$/.test(id ?? "") || !Number.isSafeInteger(Number(id))) {
        show("找不到這筆預約，請到「我的預約」查看。", true);
        return;
    }
    show.loading("正在載入預約…");
    try {
        const item = await getReservation(id);
        if (item.reservation_status !== "confirmed" || item.displayStatus === "已完成") {
            show(`這筆預約目前為「${item.displayStatus === "已完成" ? "已完成" : item.statusText}」，請到「我的預約」查看。`);
            return;
        }
        codeBox.querySelector("strong").textContent = item.code;
        const rows = card.querySelectorAll(".success-details .summary-list dd");
        rows[0].textContent = formatDate(item.start_time);
        rows[1].textContent = formatTime(item.start_time) + "－" + formatTime(item.end_time);
        rows[2].textContent = (item.party_size ?? item.capacity) + " 人";
        rows[3].textContent = item.venueName + "（" + item.table_number + " 桌）";
        rows[4].textContent = item.games.map(game => game.game_name).join("、") || "未選擇";
        card.querySelector(".success-total strong").textContent = money(item.total_amount);
        card.querySelectorAll("[data-result]").forEach(node => node.hidden = false);
        show("");
    } catch (error) {
        readError(show, error);
    }
}

// 由各頁訊息區接手首次載入提示。
document.querySelector("[data-initial-loading]")?.remove();

// ───────────────────────── 依頁面啟動 ─────────────────────────

const venueList = document.querySelector(".venue-list");
const gameList = document.querySelector(".game-list");
const confirmForm = document.querySelector(".confirm-form");
const successCode = document.querySelector(".success-booking-id");

if (venueList) initVenuePage(venueList);
else if (gameList) initGamesPage(gameList);
else if (confirmForm) initConfirmPage(confirmForm);
else if (successCode) initSuccessPage(successCode);
else refresh();
