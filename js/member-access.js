const root = new URL("../", import.meta.url);
const memberPages = ["reservations.html", "orders.html", "groups.html", "profile.html"];
const destinations = new Set([
    ...memberPages.map(file => "member/" + file),
    "reservation/confirm.html", "reservation/success.html", "shop/success.html", "shop/checkout.html", "shop/detail.html",
    "group/create.html", "group/confirm.html", "group/detail.html", "group/success.html"
]);

// 只接受站內指定頁面，不把外部網址、登入憑證或表單內容帶回登入頁。
export function returnUrl(next) {
    if (memberPages.includes(next)) next = "member/" + next;
    const [path, query] = (next || "").split("?");
    if (!destinations.has(path)) return new URL("index.html", root);
    const url = new URL(path, root);
    const allowed = {
        booking_date: /^\d{4}-\d{2}-\d{2}$/,
        booking_time: /^(13|15|17|19):00$/,
        booking_people: /^[2-8]$/,
        game: /^(catan|dixit|rummikub|hanabi)$/,
        venue: /^(table-4|table-6|private-room)$/,
        games: /^[1-9]\d*(,[1-9]\d*){0,4}$/,
        reservation_id: /^[1-9]\d*$/,
        product_id: /^[1-9]\d*$/,
        order: /^[1-9]\d*$/,
        event_id: /^\d+$/
    };
    const params = new URLSearchParams(query);
    for (const [key, pattern] of Object.entries(allowed)) {
        const value = params.get(key);
        if (value && pattern.test(value)) url.searchParams.set(key, value);
    }
    return url;
}

export function loginUrl(target = location.href) {
    const url = new URL(target, location.href);
    const login = new URL("member/login.html", root);
    if (url.href.startsWith(root.href)) {
        const safe = returnUrl(url.href.slice(root.href.length));
        login.searchParams.set("next", safe.href.slice(root.href.length));
    }
    return login;
}

export async function getCurrentMember() {
    const client = await import("./supabase-client.js");
    return client.getCurrentMember();
}

export async function isLoggedIn() {
    return Boolean(await getCurrentMember());
}

export async function getMemberId() {
    return (await getCurrentMember())?.member_id ?? null;
}

let activeDialog;
// 操作確認與登入提示共用外觀，預設焦點放在不會改動資料的選項。
export function actionPrompt(title, message, confirmLabel) {
    return new Promise(resolve => {
        const dialog = document.createElement("dialog");
        dialog.className = "login-prompt";
        dialog.setAttribute("aria-label", title);
        dialog.innerHTML = '<h2></h2><p></p><div><button type="button" autofocus></button></div>';
        dialog.querySelector("h2").textContent = title;
        dialog.querySelector("p").textContent = message;
        const close = dialog.querySelector("button");
        close.className = confirmLabel ? "secondary-btn" : "primary-btn";
        close.textContent = confirmLabel ? "返回" : "我知道了";
        close.onclick = () => dialog.close();
        if (confirmLabel) {
            const proceed = document.createElement("button");
            proceed.type = "button";
            proceed.className = "primary-btn";
            proceed.textContent = confirmLabel;
            proceed.onclick = () => dialog.close("confirm");
            close.after(proceed);
        }
        dialog.onclose = () => {
            dialog.remove();
            resolve(dialog.returnValue === "confirm");
        };
        document.body.append(dialog);
        dialog.showModal();
    });
}

export function dismissLoginPrompt() {
    if (!activeDialog) return;
    activeDialog.onclose = null;
    activeDialog.close();
    activeDialog.remove();
    activeDialog = null;
}

export function promptLogin(action, target, failed = false, cancelUrl) {
    if (activeDialog) return;
    const dialog = document.createElement("dialog");
    activeDialog = dialog;
    dialog.className = "login-prompt";
    dialog.setAttribute("aria-labelledby", "login-prompt-title");
    dialog.setAttribute("aria-describedby", "login-prompt-description");
    dialog.innerHTML = `
        <h2 id="login-prompt-title">請先登入會員</h2>
        <p id="login-prompt-description"></p>
        <div>
            <button type="button" class="secondary-btn" autofocus>稍後再說</button>
            <a class="primary-btn">前往登入</a>
        </div>`;
    const proceed = dialog.querySelector("a");
    if (failed) {
        dialog.querySelector("h2").textContent = "暫時無法確認登入狀態";
        dialog.querySelector("p").textContent = "請檢查網路連線後再試一次。";
        proceed.textContent = "重新載入";
        proceed.href = location.href;
    } else {
        dialog.querySelector("p").textContent = "登入後即可" + action + "。";
        proceed.href = loginUrl(target).href;
    }
    dialog.querySelector("button").onclick = () => dialog.close();
    dialog.onclose = () => {
        activeDialog = null;
        dialog.remove();
        if (cancelUrl) location.replace(cancelUrl);
    };
    document.body.append(dialog);
    dialog.showModal();
}

export async function requireLogin(action = "使用這項功能", target = location.href) {
    try {
        const member = await getCurrentMember();
        if (member) return member;
        promptLogin(action, target);
    } catch {
        promptLogin(action, target, true);
    }
    return null;
}
