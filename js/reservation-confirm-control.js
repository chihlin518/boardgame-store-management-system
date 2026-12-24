export function setupReservationConfirmControl({ form, agreement, button, events = window }) {
    function checkAgreement() {
        if (button.disabled) return false;
        agreement.setCustomValidity(agreement.checked ? "" : "請先勾選確認預約資訊及聯絡資料無誤。");
        return agreement.reportValidity();
    }

    function guard(event) {
        if (event.type === "submit" ? event.target !== form : !button.contains(event.target)) return;
        if (checkAgreement()) return;
        event.preventDefault();
        event.stopImmediatePropagation();
    }

    // 在 auth.js 的 document 捕獲事件前檢查，避免同時跳出登入提示。
    events.addEventListener("click", guard, true);
    events.addEventListener("submit", guard, true);
    agreement.addEventListener("input", () => agreement.setCustomValidity(""));
    button.disabled = false;
    return { checkAgreement, setSending(value) { button.disabled = value; } };
}
