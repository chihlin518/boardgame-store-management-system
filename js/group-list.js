import { setLoading, showProgress } from "./loading.js";
import { activityState, activityStateLabels, canJoinActivity, detailUrl, formatActivityTime, getActivities, remainingSeats } from "./group-data.js";

// 保留第一批測試使用的匯出名稱；實際判斷集中在 group-data.js。
export { activityState, detailUrl, remainingSeats } from "./group-data.js";

export const groupFilterKey = "play-group-list-filters-v1";
const defaultFilters = { search: "", category: "all", sort: "default" };
const categories = new Set(["all", "策略遊戲", "派對遊戲", "家庭遊戲", "合作遊戲", "推理遊戲", "卡牌遊戲"]);
const oldCategories = { strategy: "策略遊戲", party: "派對遊戲", family: "家庭遊戲" };
const sorts = new Set(["default", "date", "remaining"]);

export function readGroupFilters(storage) {
    try {
        const saved = storage?.getItem(groupFilterKey);
        if (!saved) return { ...defaultFilters };
        const filters = JSON.parse(saved);
        const category = oldCategories[filters?.category] ?? filters?.category;
        if (typeof filters?.search !== "string" || filters.search.length > 200 ||
            !categories.has(category) || !sorts.has(filters.sort)) return { ...defaultFilters };
        return { search: filters.search, category, sort: filters.sort };
    } catch {
        return { ...defaultFilters };
    }
}

export function saveGroupFilters(storage, filters) {
    try {
        if (filters.search === "" && filters.category === "all" && filters.sort === "default") {
            storage?.removeItem(groupFilterKey);
        } else {
            storage?.setItem(groupFilterKey, JSON.stringify(filters));
        }
    } catch {
        // 無法使用 sessionStorage 時，仍可在目前頁面操作篩選。
    }
}

export function selectActivities(activities, { search = "", category = "all", sort = "default" } = {}, now = new Date()) {
    const term = search.trim().normalize("NFKC").toLocaleLowerCase("zh-TW");
    const selected = activities.filter(activity => {
        const matchesCategory = category === "all" || activity.board_game.game_type === category;
        const matchesSearch = !term || [activity.title, activity.board_game.game_name]
            .some(value => value.normalize("NFKC").toLocaleLowerCase("zh-TW").includes(term));
        return matchesCategory && matchesSearch;
    });
    if (sort === "default") selected.sort((a, b) =>
        Number(canJoinActivity(b, now)) - Number(canJoinActivity(a, now)) ||
        Date.parse(a.activity_time) - Date.parse(b.activity_time));
    if (sort === "date") selected.sort((a, b) => Date.parse(a.activity_time) - Date.parse(b.activity_time));
    if (sort === "remaining") selected.sort((a, b) =>
        remainingSeats(b) - remainingSeats(a) || Date.parse(a.activity_time) - Date.parse(b.activity_time));
    return selected;
}

function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = String(value);
    return node;
}

function activityCard(activity, now) {
    const state = activityState(activity, now);
    const card = element("article", "group-panel event");
    const badgeRow = element("div", "event-labels");
    badgeRow.append(element("span", `recruiting state-${state}`, activityStateLabels[state]));
    badgeRow.append(document.createTextNode(activity.board_game.game_type ?? "未分類"));
    const date = formatActivityTime(activity.activity_time);
    const attendance = element("div", "attendance");
    const seats = element("div", "seats");
    seats.setAttribute("aria-hidden", "true");
    for (let index = 0; index < activity.max_participants; index++) {
        seats.append(element("i", index < activity.participants_count ? "taken" : ""));
    }
    attendance.append(seats, element("strong", "", `${activity.participants_count} / ${activity.max_participants} 人`));
    const link = element("a", "primary-btn", "查看活動");
    link.href = detailUrl(activity.activity_id);
    card.append(
        badgeRow,
        element("h3", "", activity.title),
        element("p", "", date),
        element("p", "", `桌遊：${activity.board_game.game_name}`),
        element("p", "remaining", state === "open"
            ? `剩餘 ${remainingSeats(activity)} 個名額`
            : `剩餘名額 ${remainingSeats(activity)} 個（不可報名）`),
        attendance,
        link
    );
    return card;
}

export async function initGroupList({ load = getActivities, root = document, storage, now = () => new Date() } = {}) {
    const list = root.querySelector("#events");
    const status = root.querySelector("#events-status");
    const retry = root.querySelector("#events-retry");
    const search = root.querySelector('.catalog-search input[type="search"]');
    const sort = root.querySelector("#sort");
    const categories = root.querySelector(".catalog-filters");
    if (storage === undefined) {
        try { storage = window.sessionStorage; } catch { storage = null; }
    }
    let activities = [];
    let loaded = false;

    function currentFilters() {
        const category = categories.querySelector('input[name="category"]:checked')?.value ?? "all";
        return { search: search.value, category, sort: sort.value };
    }

    function applySavedFilters() {
        const filters = readGroupFilters(storage);
        search.value = filters.search;
        sort.value = filters.sort;
        for (const radio of categories.querySelectorAll('input[name="category"]')) {
            radio.checked = radio.value === filters.category;
        }
    }

    function render() {
        const currentTime = now();
        const selected = selectActivities(activities, currentFilters(), currentTime);
        list.replaceChildren(...selected.map(activity => activityCard(activity, currentTime)));
        status.hidden = selected.length > 0;
        if (!selected.length) {
            status.textContent = activities.length
                ? "沒有符合條件的活動，請調整搜尋或分類。"
                : "目前沒有活動，歡迎稍後再來看看。";
        }
    }

    function changed() {
        saveGroupFilters(storage, currentFilters());
        if (loaded) render();
    }

    let revision = 0;
    async function refresh() {
        const request = ++revision;
        loaded = false;
        list.replaceChildren();
        showProgress(status, "正在載入活動…");
        retry.hidden = true;
        try {
            const result = await load();
            if (request !== revision) return;
            activities = result;
            loaded = true;
            render();
        } catch {
            if (request !== revision) return;
            activities = [];
            loaded = false;
            list.replaceChildren();
            status.textContent = "目前無法取得活動，請稍後再試。";
            retry.hidden = false;
            console.error("活動總覽載入失敗");
        } finally {
            if (request === revision) setLoading(status, false);
        }
    }

    search.addEventListener("input", changed);
    sort.addEventListener("change", changed);
    categories.addEventListener("change", changed);
    retry.addEventListener("click", refresh);
    // 重新載入與瀏覽器上一頁都從同一份條件更新控制項與卡片。
    window.addEventListener("pageshow", event => {
        applySavedFilters();
        if (event.persisted) refresh();
        else if (loaded) render();
    });
    applySavedFilters();
    await refresh();
}

if (typeof document !== "undefined" && document.querySelector("#events")) initGroupList();
