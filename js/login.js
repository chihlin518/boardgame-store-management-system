import { setLoading, showProgress } from "./loading.js";
import "./password-visibility.js";
import { returnUrl } from "./member-access.js";

const form = document.querySelector("#login-form");
const submit = form.querySelector('[type="submit"]');
const message = document.querySelector("#login-message");

async function showConfirmation() {
    const params = new URLSearchParams(location.hash.slice(1));
    const token = params.get("access_token");
    if (!token && !params.has("error")) return;
    history.replaceState(null, "", location.pathname + location.search);
    try {
        if (params.has("error") || !token) throw new Error();
        showProgress(message, "正在確認信箱驗證結果…");
        const { supabase } = await import("./supabase-client.js");
        const { data, error } = await supabase.auth.getUser(token);
        if (error || !data.user?.email_confirmed_at) throw new Error();
        message.textContent = "信箱驗證成功！請輸入電子郵件和密碼登入。";
    } catch {
        message.classList.add("is-error");
        message.textContent = "無法確認驗證結果。請開啟最新的驗證信，若已驗證可直接登入。";
    } finally {
        setLoading(message, false);
    }
}

if (location.hash === "#password-reset") {
    message.textContent = "密碼已重設，請使用新密碼登入。";
    history.replaceState(null, "", location.pathname);
} else {
    await showConfirmation();
}

form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    message.classList.remove("is-error");
    showProgress(message, "正在登入…");
    try {
        const { supabase, setRememberMember } = await import("./supabase-client.js");
        setRememberMember(form.elements.remember.checked);
        const { error } = await supabase.auth.signInWithPassword({
            email: form.elements.email.value.trim(),
            password: form.elements.password.value
        });
        if (error) throw error;
        const next = new URLSearchParams(location.search).get("next");
        location.replace(returnUrl(next).href);
    } catch (error) {
        setLoading(message, false);
        const errors = {
            invalid_credentials: "電子郵件或密碼錯誤，請重新輸入。",
            email_not_confirmed: "請先到信箱完成驗證，再回來登入。",
            over_request_rate_limit: "登入次數過多，請稍後再試。"
        };
        message.classList.add("is-error");
        message.textContent = errors[error.code] || "無法登入，請檢查網路連線或稍後再試。";
        submit.disabled = false;
    }
});
submit.disabled = false;
