import { setLoading, showProgress } from "./loading.js";
import { applySavedMember } from "./auth.js";
import { updateCurrentMember } from "./supabase-client.js";

const form = document.querySelector("#profile-form");
const fields = form.elements;
const save = form.querySelector('[type="submit"]');
const status = document.querySelector("#profile-message");
let memberId;
let dirty = false;

function notify(message, error = false) {
    setLoading(status, false);
    status.classList.toggle("is-error", error);
    status.textContent = message;
}

document.addEventListener("member-ready", ({ detail: member }) => {
    // 登入狀態更新時，保留同一位會員尚未送出的編輯。
    if (memberId === member.member_id && dirty) return;
    if (memberId !== member.member_id) notify("");
    memberId = member.member_id;
    dirty = false;
    fields.nickname.value = member.name;
    fields.avatar.value = String(member.avatar_id);
    for (const key of ["email", "phone", "postal_code", "address"]) {
        fields.namedItem(key).value = member[key] ?? "";
    }
    save.disabled = false;
});

form.addEventListener("input", () => {
    dirty = true;
    notify("");
});

form.addEventListener("submit", async event => {
    event.preventDefault();
    if (save.disabled || !memberId) return;
    const editing = memberId;
    const controls = form.querySelectorAll("input, button");
    controls.forEach(control => control.disabled = true);
    showProgress(status, "正在儲存變更…");
    try {
        const member = await updateCurrentMember(editing, fields);
        if (memberId !== editing) return;
        dirty = false;
        applySavedMember(member);
        notify("會員資料已儲存。");
    } catch {
        if (memberId === editing) {
            notify("儲存失敗，請檢查網路及登入狀態後重試。", true);
        }
    } finally {
        controls.forEach(control => control.disabled = false);
    }
});
