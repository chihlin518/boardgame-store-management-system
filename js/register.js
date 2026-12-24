import { setLoading, showProgress } from "./loading.js";
import "./password-visibility.js";
import { setupPasswordRules } from "./password-rules.js";

const form = document.querySelector(".member-form");
const submit = form.querySelector('button[type="submit"]');
const message = document.querySelector("#register-message");
const fields = form.elements;
const validatePassword = setupPasswordRules(form);

fields.agreement.addEventListener("invalid", () => {
    fields.agreement.setCustomValidity("請先勾選同意服務條款與隱私權政策。");
});
fields.agreement.addEventListener("input", () => fields.agreement.setCustomValidity(""));
form.addEventListener("reset", () => fields.agreement.setCustomValidity(""));

function notify(text, error = false) {
    setLoading(message, false);
    message.textContent = text;
    message.classList.toggle("is-error", error);
}

form.addEventListener("input", () => {
    if (submit.disabled) return;
    fields.nickname.setCustomValidity("");
    notify("");
});

form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submit.disabled) return;

    const nickname = fields.nickname.value.trim();
    const email = fields.email.value.trim();
    const password = fields.password.value;
    if (!nickname) fields.nickname.setCustomValidity("請輸入會員暱稱。");
    if (!validatePassword()) return;

    submit.disabled = true;
    showProgress(message, "正在建立帳號…");
    try {
        const { supabase } = await import("./supabase-client.js");
        // 由資料庫觸發器建立 members，不從瀏覽器重複新增。
        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: { nickname },
                emailRedirectTo: new URL("./login.html", window.location.href).href
            }
        });
        if (error) {
            const errors = {
                weak_password: "密碼不符合要求，請使用更長且不易猜測的密碼。",
                email_address_invalid: "請確認電子郵件地址。",
                over_email_send_rate_limit: "驗證信寄送次數過多，請稍後再試。",
                over_request_rate_limit: "請求過於頻繁，請稍後再試。",
                user_already_exists: "請檢查信箱，或使用原有帳號登入。"
            };
            notify(errors[error.code] || "註冊未完成，請確認資料或稍後再試。", true);
            return;
        }
        form.reset();
        if (data.session) {
            notify("帳號已建立，已登入。");
            return;
        }
        notify("沒收到驗證信嗎？請檢查垃圾郵件匣。若已註冊，請直接登入。");
        document.querySelector("#verify-email").showModal();
    } catch {
        notify("無法連線到會員服務，請檢查網路並重新整理頁面。", true);
    } finally {
        submit.disabled = false;
    }
});

// 相容先前寄出的驗證信，交由登入頁統一檢查。
const callback = new URLSearchParams(location.hash.slice(1));
if (callback.has("access_token") || callback.has("error")) {
    location.replace("./login.html" + location.hash);
} else {
    submit.disabled = false;
}
