import { setLoading, showProgress } from "./loading.js";
import "./password-visibility.js";
import { setupPasswordRules } from "./password-rules.js";

const form = document.querySelector("#forgot-form, #reset-form, #change-form");
const fields = form.elements;
const submit = form.querySelector('[type="submit"]');
const message = form.querySelector(".password-message");
const resetting = form.id === "reset-form";
const changing = form.id === "change-form";
const validatePassword = fields.new_password ? setupPasswordRules(form) : null;
let recovery;
let busy = false;
let finished = false;

function notify(text, error = false) {
    setLoading(message, false);
    message.textContent = text;
    message.classList.toggle("is-error", error);
}

function invalidLink() {
    recovery = null;
    submit.disabled = true;
    fields.new_password.disabled = true;
    fields.confirm_password.disabled = true;
    document.querySelector("#request-again").hidden = false;
    notify("重設連結無效或已過期，請重新申請。", true);
}

async function prepareRecovery() {
    const params = new URLSearchParams(location.hash.slice(1));
    history.replaceState(null, "", location.pathname);
    const access_token = params.get("access_token");
    const refresh_token = params.get("refresh_token");
    if (params.get("type") !== "recovery" || !access_token || !refresh_token || params.has("error")) {
        return invalidLink();
    }

    try {
        const { createRecoveryClient } = await import("./supabase-client.js");
        const client = createRecoveryClient();
        const { data, error } = await client.auth.setSession({ access_token, refresh_token });
        if (error || !data.user?.email) return invalidLink();
        recovery = client;
        document.querySelector("#recovery-account").textContent = "重設帳號：" + data.user.email;
        fields.new_password.disabled = false;
        fields.confirm_password.disabled = false;
        submit.disabled = false;
        notify("");
    } catch {
        invalidLink();
    }
}

async function sendLink(auth) {
    const { error } = await auth.resetPasswordForEmail(fields.email.value.trim(), {
        redirectTo: new URL("reset-password.html", location.href).href
    });
    if (error) throw error;
    notify("如果這個信箱已註冊，請到信箱查看重設連結。");
}

async function updatePassword(auth) {
    const password = fields.new_password.value;
    const changes = { password };
    if (changing) {
        const { data, error } = await auth.getUser();
        if (error || !data.user?.email || data.user.email !== fields.username.value) {
            notify("登入狀態已變更，請重新登入後再修改。", true);
            return;
        }
        // 即使測試專案未強制要求原密碼，也先完成身分驗證。
        changes.current_password = fields.current_password.value;
        const verified = await auth.signInWithPassword({
            email: data.user.email,
            password: changes.current_password
        });
        if (verified.error) throw verified.error;
        if (verified.data.user.id !== data.user.id) throw new Error("會員已變更");
    }

    const { error } = await auth.updateUser(changes);
    if (error) throw error;
    form.reset();
    finished = true;
    if (resetting) {
        fields.new_password.disabled = true;
        fields.confirm_password.disabled = true;
        showProgress(message, "密碼已重設，正在返回登入頁…");
        recovery = null;
        await auth.signOut({ scope: "local" }).catch(() => {});
        location.replace("login.html#password-reset");
    } else {
        form.closest("dialog").close();
        const status = document.querySelector("#profile-message");
        status.classList.remove("is-error");
        status.textContent = "密碼已更新，下次登入請使用新密碼。";
    }
}

function handleError(error) {
    if (resetting && [401, 403].includes(error.status)) return invalidLink();
    const errors = {
        invalid_credentials: "目前密碼不正確，請重新輸入。",
        invalid_password: "目前密碼不正確，請重新輸入。",
        same_password: "新密碼不可與原密碼相同。",
        weak_password: "密碼強度不足，請使用更長且不易猜測的密碼。",
        over_email_send_rate_limit: "寄信次數過多，請稍後再試。",
        over_request_rate_limit: "操作過於頻繁，請稍後再試。",
        reauthentication_needed: "請重新登入再修改密碼。"
    };
    notify(errors[error.code] || "操作未完成，請檢查網路連線或稍後再試。", true);
}

form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy || finished || submit.disabled) return;
    if (validatePassword && !validatePassword()) return;
    if (changing && fields.current_password.value === fields.new_password.value) {
        notify("新密碼不可與原密碼相同。", true);
        return;
    }
    busy = true;
    if (changing) form.closest("dialog").querySelector(".close-dialog").disabled = true;
    submit.disabled = true;
    showProgress(message, form.id === "forgot-form" ? "正在寄送重設連結…" : "正在更新密碼…");
    const inputs = form.querySelectorAll("input");
    inputs.forEach(input => input.readOnly = true);
    try {
        const { supabase } = await import("./supabase-client.js");
        if (form.id === "forgot-form") await sendLink(supabase.auth);
        else await updatePassword(resetting ? recovery.auth : supabase.auth);
    } catch (error) {
        handleError(error);
    } finally {
        busy = false;
        if (changing) form.closest("dialog").querySelector(".close-dialog").disabled = false;
        inputs.forEach(input => input.readOnly = false);
        submit.disabled = finished || (resetting && !recovery);
    }
});

if (resetting) {
    prepareRecovery();
} else {
    submit.disabled = false;
}

if (changing) {
    const dialog = form.closest("dialog");
    dialog.addEventListener("cancel", event => {
        if (busy) event.preventDefault();
    });
    dialog.addEventListener("close", () => {
        form.reset();
        finished = false;
        submit.disabled = busy;
        notify("");
    });
    document.querySelector('[data-open="password"]').addEventListener("click", () => {
        fields.username.value = document.querySelector("#email").value;
    });
}
