// 載入、空資料與錯誤可共用同一個狀態區，只有等待時顯示進度圖示。
export function setLoading(element, active) {
    element.toggleAttribute?.("data-loading", active);
}

export function showProgress(element, text) {
    element.classList?.remove?.("is-error");
    element.textContent = text;
    element.hidden = false;
    setLoading(element, true);
}
