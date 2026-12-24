document.addEventListener("click", event => {
    const trigger = event.target.closest("[data-open]");
    if (trigger) document.getElementById(trigger.dataset.open).showModal();

    const closeButton = event.target.closest(".close-dialog");
    if (closeButton) closeButton.closest("dialog").close();
});

function refreshRecords() {
    if (document.querySelector(".records[data-state]:not([data-state='ready'])")) {
        document.querySelector("#count").textContent = "";
        document.querySelector(".empty").hidden = true;
        return;
    }
    const status = document.querySelector('[name="status"]:checked')?.value;
    if (!status) return;

    const role = document.querySelector('[name="role"]:checked')?.value;
    let visible = 0;
    document.querySelectorAll(".record").forEach(record => {
        record.hidden = (role && role !== record.dataset.role) ||
            (status !== "全部" && status !== record.dataset.status);
        if (!record.hidden) visible++;
    });
    document.querySelector("#count").textContent = "共 " + visible + " 筆";
    document.querySelector(".empty").hidden = visible !== 0;
}

function previewAvatar() {
    const choice = document.querySelector('[name="avatar"]:checked');
    if (!choice) return;
    document.querySelectorAll(".account-menu .avatar, .identity .avatar").forEach(avatar => {
        avatar.dataset.avatar = choice.value;
    });
}

document.addEventListener("change", event => {
    if (event.target.name === "avatar") previewAvatar();
    if (event.target.name === "role") {
        document.querySelector('[name="status"]').checked = true;
    }
    if (["role", "status"].includes(event.target.name)) refreshRecords();
});

refreshRecords();
document.addEventListener("member-ready", () => {
    // 等會員表單填入已儲存的頭貼編號，再套用預覽。
    queueMicrotask(previewAvatar);
});
