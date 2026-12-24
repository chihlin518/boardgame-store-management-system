export const timezone = "Asia/Taipei";
export const maxDays = 366;
const day = 86400000;

export function taipeiToday(now = new Date()) {
    return new Intl.DateTimeFormat("sv-SE", {
        timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit"
    }).format(now);
}

export function shiftDate(date, offset) {
    return new Date(Date.parse(date + "T00:00:00Z") + offset * day).toISOString().slice(0, 10);
}

export function recent(days = 14, now) {
    const to = taipeiToday(now);
    return { from: shiftDate(to, 1 - days), to };
}

export function rangeError({ from, to }) {
    for (const date of [from, to]) {
        if (!/^[1-9]\d{3}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) || shiftDate(date, 0) !== date)
            return "請輸入有效的開始及結束日期。";
    }
    if (from > to) return "起始日期不得晚於結束日期。";
    if ((Date.parse(to) - Date.parse(from)) / day >= maxDays) return "查詢區間最多 366 天。";
    return "";
}
