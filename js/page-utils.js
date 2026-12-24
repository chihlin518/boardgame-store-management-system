// 頁面共用的小工具：金額格式、跳脫文字、狀態訊息。
import { promptLogin } from "./member-access.js";
import { setLoading, showProgress } from "./loading.js";

export function money(value) {
    return "NT$ " + Math.round(Number(value) || 0).toLocaleString("en-US");
}

const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => entities[char]);
}

export function formatDate(value) {
    return new Date(value).toLocaleDateString("zh-TW", {
        timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit"
    });
}

export function formatDateWeek(value) {
    const date = new Date(value);
    const week = date.toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei", weekday: "narrow" });
    return `${formatDate(date)}（${week}）`;
}

export function formatTime(value) {
    return new Date(value).toLocaleTimeString("zh-TW", {
        timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hour12: false
    });
}

// 今天（台灣時間），格式 2026-12-13。
export function todayInTaipei() {
    return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" });
}

// 在 anchor 前面（或裡面最前面）放一個訊息區，回傳顯示函式。
export function messageBox(anchor, { prepend = false } = {}) {
    const box = document.createElement("p");
    box.className = "api-message";
    box.setAttribute("role", "status");
    box.hidden = true;
    if (prepend) anchor.prepend(box);
    else anchor.before(box);
    function show(text, isError = false, retry = null) {
        setLoading(box, false);
        box.textContent = text ?? "";
        box.hidden = !text;
        box.classList.toggle("is-error", isError);
        box.setAttribute("role", isError ? "alert" : "status");
        if (isError && retry) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "secondary-btn";
            button.textContent = "重新載入";
            button.addEventListener("click", () => {
                button.disabled = true;
                retry();
            });
            box.append(button);
        }
    }
    show.loading = text => {
        box.setAttribute("role", "status");
        showProgress(box, text);
    };
    return show;
}

// 只重試讀取請求，不自動重送預約、報名或訂單。
export function readError(show, error, retry = () => location.reload()) {
    if (error.status === 401) promptLogin("查看這筆資料");
    const transient = !error.status || error.status >= 500 || error.status === 429;
    show(error.message, true, transient ? retry : null);
}

// 依序輪流使用頁面既有的色塊樣式。
const colors = ["yellow", "blue", "green", "red"];
export function colorOf(id) {
    return colors[(Number(id) - 1 + colors.length * 100) % colors.length];
}

// 商品沒有圖片時，用名稱前兩字當作色塊文字。
export function initials(name) {
    const text = String(name ?? "").replace(/^桌遊(?=.{2})/, "");
    return [...text].slice(0, 2).join("");
}

// 資料庫的圖片路徑（相對網站根目錄，例如 images/games/catan/cover.jpg）轉成網址。
// 回傳蓋在色塊上的 <img>；圖片不存在時自動移除，保留原本的色塊與文字。
const siteRoot = new URL("../", import.meta.url);
export function coverImage(path, alt = "") {
    if (!path) return "";
    const src = /^https?:\/\//.test(path) ? path : new URL(String(path).replace(/^\//, ""), siteRoot).href;
    return `<img class="cover-img" src="${esc(src)}" alt="${esc(alt)}" loading="lazy">`;
}

// 圖片載入失敗（例如檔案還沒放進 images/）時移除，露出底下的色塊。error 事件不會冒泡，所以在捕獲階段監聽。
document.addEventListener("error", event => {
    if (event.target instanceof HTMLImageElement && event.target.classList.contains("cover-img")) event.target.remove();
}, true);
