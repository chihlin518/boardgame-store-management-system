import { shiftDate } from "./dates.js";

// 僅用於報表統計。完整日期序列由 JS 補齊，台灣時區邊界在資料庫處理。
export const bookings = `with bookings as (
    select reservation_id, table_number, total_amount, party_size,
           to_char(start_time at time zone 'Asia/Taipei','YYYY-MM-DD') as day,
           reservation_status as status,
           reservation_status in ('confirmed','completed') as valid
    from public.reservations
    where start_time >= ($1::date::timestamp at time zone 'Asia/Taipei')
      and start_time < (($2::date + 1)::timestamp at time zone 'Asia/Taipei')
)`;

export const dailyCounts = `
    count(*) filter (where valid) as valid_count,
    count(*) filter (where status = 'pending') as pending`;

export function calendar(period, rows) {
    const byDate = new Map(rows.map(row => [row.day, row]));
    const days = [];
    for (let date = period.from; ; date = shiftDate(date, 1)) {
        const row = byDate.get(date);
        days.push({
            date, validReservationCount: row?.valid_count ?? 0,
            pendingReservationCount: row?.pending ?? 0
        });
        if (date === period.to) return days;
    }
}

export function sum(rows, key) {
    return rows.reduce((n, row) => n + row[key], 0);
}

// 資料庫先把 numeric 金額換算成整數分，回傳 API 時保留兩位小數。
export function money(cents, missing) {
    if (missing) return null;
    if (!Number.isSafeInteger(cents)) throw new RangeError("金額超出安全範圍");
    return (cents / 100).toFixed(2);
}

export function distribution(rows, label) {
    const totals = new Map();
    for (const row of rows) {
        const key = label(row);
        totals.set(key, (totals.get(key) ?? 0) + row.quantity);
    }
    return [...totals].map(([label, value]) => ({ label, value }));
}
