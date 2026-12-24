import { actionPrompt, dismissLoginPrompt, loginUrl, promptLogin, requireLogin } from "./member-access.js";

const root = new URL("../", import.meta.url);
const memberUrl = file => new URL("member/" + file, root).href;
const accountLoading = document.querySelector(".account-loading");
const center = document.querySelector(".account-main");
const protectedPage = document.querySelector("main[data-member-page]");
const guest = document.querySelector(".header-actions .primary-btn");
const menu = document.createElement("details");
menu.className = "account-menu";
menu.hidden = true;
menu.innerHTML = `
    <summary aria-label="會員選單">
        <span class="avatar" aria-hidden="true"></span><span></span>
    </summary>
    <nav aria-label="帳號選單"><strong></strong><small></small></nav>`;
guest.after(menu);

const pages = {
    "我的預約": "reservations.html",
    "我的訂單": "orders.html",
    "我的揪團": "groups.html",
    "會員資料": "profile.html"
};
const sidebar = document.querySelector(".account-aside nav");
for (const label of [...Object.keys(pages), "登出"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    if (pages[label] && location.href.split(/[?#]/)[0] === memberUrl(pages[label])) {
        button.setAttribute("aria-current", "page");
    }
    menu.querySelector("nav").append(button);
}

document.addEventListener("click", event => {
    if (!menu.contains(event.target)) menu.open = false;
});
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu.open) {
        menu.open = false;
        menu.querySelector("summary").focus();
    }
});

async function navigate(event) {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const label = button.textContent.trim();
    if (pages[label]) {
        location.assign(memberUrl(pages[label]));
    } else if (label === "登出") {
        button.disabled = true;
        try {
            const { supabase, setRememberMember } = await import("./supabase-client.js");
            const { error } = await supabase.auth.signOut({ scope: "local" });
            if (error) throw error;
            setRememberMember(false);
            showGuest();
        } catch {
            await actionPrompt("登出未完成", "請檢查網路連線後重試。");
        } finally {
            button.disabled = false;
        }
    }
}

menu.querySelector("nav").addEventListener("click", navigate);
sidebar?.addEventListener("click", navigate);

function showGuest(returnAfterLogin = false) {
    if (accountLoading) accountLoading.hidden = true;
    revision++;
    menu.open = false;
    menu.hidden = true;
    guest.hidden = false;
    if (protectedPage) {
        protectedPage.hidden = true;
        if (!returnAfterLogin) return location.replace(protectedPage.dataset.cancel);
        promptLogin(protectedPage.dataset.memberPage, location.href, false, protectedPage.dataset.cancel);
    }
    if (center) {
        center.hidden = true;
        location.replace(returnAfterLogin ? loginUrl().href : memberUrl("login.html"));
    }
}

function showMember(member) {
    if (accountLoading) accountLoading.hidden = true;
    dismissLoginPrompt();
    guest.hidden = true;
    menu.querySelector("summary span:last-child").textContent = member.name;
    menu.querySelector("strong").textContent = member.name;
    menu.querySelector("small").textContent = member.email;
    const avatar = menu.querySelector(".avatar");
    avatar.dataset.avatar = member.avatar_id;
    menu.hidden = false;
    if (protectedPage) protectedPage.hidden = false;
    if (!center) return;
    document.querySelector("#account-error").hidden = true;
    center.querySelector(".identity strong").textContent = member.name;
    center.querySelector(".identity .avatar").dataset.avatar = member.avatar_id;
    center.hidden = false;
    document.dispatchEvent(new CustomEvent("member-ready", { detail: member }));
}

let revision = 0;
export function applySavedMember(member) {
    if (!center || center.hidden) return;
    revision++;
    showMember(member);
}

async function refresh() {
    const request = ++revision;
    try {
        const { getCurrentMember } = await import("./supabase-client.js");
        const member = await getCurrentMember();
        if (request !== revision) return;
        if (!member) return showGuest(true);
        showMember(member);
    } catch {
        if (request !== revision) return;
        if (center) center.hidden = true;
        if (protectedPage) {
            protectedPage.hidden = true;
            promptLogin("", location.href, true, protectedPage.dataset.cancel);
        }
        if (accountLoading) accountLoading.hidden = true;
        const notice = document.querySelector("#account-error");
        if (notice) notice.hidden = false;
        menu.hidden = true;
        guest.hidden = false;
    }
}

async function init() {
    try {
        const { supabase } = await import("./supabase-client.js");
        let userId;
        supabase.auth.onAuthStateChange((event, session) => {
            const nextId = session?.user?.id ?? null;
            const changed = userId !== undefined && userId !== nextId;
            userId = nextId;
            // 等 Supabase 釋放 session 鎖再查詢會員資料。
            setTimeout(() => {
                if (changed) {
                    window.dispatchEvent(new Event("member-change"));
                    // 切換帳號時清除前一位會員的交易結果並重新驗證。
                    if (document.querySelector("[data-result]")) {
                        document.querySelectorAll("[data-result]").forEach(node => node.hidden = true);
                        location.reload();
                        return;
                    }
                }
                refresh();
            }, 0);
        });
        window.addEventListener("pageshow", event => {
            if (event.persisted) refresh();
        });
    } catch {
        refresh();
    }
}

init();

// 先中止原操作，通過後才導頁或通知負責送出的模組。
let checking = false;
async function checkAction(event) {
    const control = event.type === "submit"
        ? event.target.closest("form[data-login]")
        : event.target.closest("a[data-login], button[data-login]");
    if (!control) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (checking) return;
    checking = true;
    try {
        const member = await requireLogin(control.dataset.login, control.href || location.href);
        if (!member) return;
        if (control.href) location.assign(control.href);
        else control.dispatchEvent(new CustomEvent("member-action", { bubbles: true, detail: member }));
    } finally {
        checking = false;
    }
}
document.addEventListener("click", checkAction, true);
document.addEventListener("submit", checkAction, true);
window.addEventListener("pagehide", () => {
    dismissLoginPrompt();
    if (protectedPage) protectedPage.hidden = true;
    if (center) center.hidden = true;
});
