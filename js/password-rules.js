export function setupPasswordRules(form) {
    const fields = form.elements;
    const password = fields.new_password || fields.password;
    const confirm = fields.confirm_password;
    const rules = [
        ["至少 8 個字元", value => Array.from(value).length >= 8],
        ["包含英文字母", value => /[a-zA-Z]/.test(value)],
        ["包含數字", value => /[0-9]/.test(value)],
        ["兩次輸入的密碼一致", value => value !== "" && value === confirm.value]
    ];

    const list = document.createElement("ul");
    list.className = "password-rules";
    list.id = "password-rules";
    list.setAttribute("aria-label", "密碼規定");
    confirm.closest(".form-group").after(list);
    password.setAttribute("aria-describedby", list.id);
    confirm.setAttribute("aria-describedby", list.id);
    const items = rules.map(([label]) => {
        const item = document.createElement("li");
        item.textContent = label;
        list.append(item);
        return item;
    });

    function check() {
        const value = password.value;
        const passed = rules.map(([, test]) => test(value));
        items.forEach((item, index) => {
            item.classList.toggle("met", passed[index]);
            item.setAttribute("aria-label", rules[index][0] + (passed[index] ? "，已符合" : "，未符合"));
        });
        const missing = passed.slice(0, 3).indexOf(false);
        password.setCustomValidity(value && missing !== -1 ? "密碼須" + rules[missing][0] + "。" : "");
        confirm.setCustomValidity(confirm.value && !passed[3] ? "兩次輸入的密碼不一致。" : "");
    }

    form.addEventListener("input", check);
    form.addEventListener("change", check);
    form.addEventListener("reset", () => queueMicrotask(check));
    check();
    return () => {
        check();
        return form.reportValidity();
    };
}
