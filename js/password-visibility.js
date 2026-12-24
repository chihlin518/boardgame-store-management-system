// 每個密碼欄位各自切換，送出或離開頁面時恢復遮蔽。
for (const input of document.querySelectorAll('input[type="password"]')) {
    const wrapper = document.createElement("div");
    wrapper.className = "password-field";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "password-toggle";
    button.setAttribute("aria-controls", input.id);
    button.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
            <path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/>
            <circle cx="12" cy="12" r="3"/>
            <path class="eye-slash" d="M4 4L20 20"/>
        </svg>`;
    input.before(wrapper);
    wrapper.append(input, button);

    const label = input.labels[0]?.textContent.trim() || "密碼";
    function setVisible(visible) {
        input.type = visible ? "text" : "password";
        button.setAttribute("aria-label", (visible ? "隱藏" : "顯示") + label);
    }

    button.addEventListener("click", () => setVisible(input.type === "password"));
    const hide = () => setVisible(false);
    input.form.addEventListener("reset", hide);
    input.form.addEventListener("submit", hide);
    window.addEventListener("pagehide", hide);
    hide();
}
