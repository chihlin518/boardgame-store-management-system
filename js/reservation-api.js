// 桌遊與場地預約 API（後端：server/reservations.js）。
import { api } from "./api-helpers.js";

export const TIME_SLOTS = {
    "13:00": "13:00－15:00",
    "15:00": "15:00－17:00",
    "17:00": "17:00－19:00",
    "19:00": "19:00－21:00"
};
export const SLOT_HOURS = 2;

// 頁面場地方案。價格只供畫面試算，實際金額以資料庫 store_tables.hourly_rate 計算。
export const VENUES = {
    "table-4": { name: "舒適四人桌", capacity: 4, hourlyPrice: 200 },
    "table-6": { name: "歡樂六人桌", capacity: 6, hourlyPrice: 300 },
    "private-room": { name: "多人獨立包廂", capacity: 8, hourlyPrice: 450 }
};

const STATUS_TEXT = { pending: "待確認", confirmed: "預約成功", cancelled: "已取消", completed: "已完成" };

/** 該時段可預約、坐得下的桌子：[{ table_number, capacity, table_name, hourly_rate, venue }] */
export function getAvailableTables({ date, time, people }) {
    return api("tables", { query: { date, time, people } });
}

/**
 * 桌遊型錄：[{ game_id, game_name, game_type, min_players, max_players, play_time,
 *            image_url, description, game_details, rental_fee, copies }]
 * 給了 date、time 時，copies 為該時段還能借的套數。
 */
export function getBoardGames({ people, type, date, time } = {}) {
    return api("games", { query: { people, type, date, time } });
}

/**
 * 建立預約（需登入）。venue：table-4／table-6／private-room，或直接給 tableNumber（例如 "A01"）。
 * gameIds 為借用的桌遊（最多 5 款），金額由伺服器依桌子與桌遊計算。
 * 回傳預約明細（含 games、total_amount）。
 */
export function createReservation({ date, time, people, venue, tableNumber, gameIds = [],
    contactName, contactPhone, contactEmail, note }) {
    return api("reservations", {
        method: "POST", auth: true,
        body: {
            date, time, people: Number(people), venue, table_number: tableNumber,
            game_ids: gameIds.map(Number),
            contact_name: contactName, contact_phone: contactPhone, contact_email: contactEmail, note
        }
    });
}

/** 取消自己尚未開始的預約（需登入）。 */
export function cancelReservation(reservationId) {
    return api(`reservations/${Number(reservationId)}/cancel`, { method: "POST", auth: true });
}

export function reservationCode(reservation) {
    const date = new Date(reservation.start_time)
        .toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" }).replaceAll("-", "");
    return "BG" + date + String(reservation.reservation_id).padStart(3, "0");
}

// 加上 code、venueName、statusText、displayStatus（即將到來／已完成／已取消）。
function decorate(row) {
    let displayStatus = "即將到來";
    if (row.reservation_status === "cancelled") displayStatus = "已取消";
    else if (row.reservation_status === "completed" || new Date(row.end_time).getTime() <= Date.now()) displayStatus = "已完成";
    return {
        ...row,
        code: reservationCode(row),
        venueName: row.table_name ?? VENUES[row.venue]?.name ?? `${row.table_number} 桌`,
        statusText: STATUS_TEXT[row.reservation_status] ?? row.reservation_status,
        displayStatus
    };
}

/** 自己的一筆預約（需登入）。 */
export async function getReservation(reservationId) {
    return decorate(await api(`reservations/${Number(reservationId)}`, { auth: true }));
}

/** 目前會員的預約（需登入，新到舊）。filter 可為 即將到來／已完成／已取消。 */
export async function getMyReservations({ filter } = {}) {
    const list = (await api("reservations/mine", { auth: true })).map(decorate);
    return filter ? list.filter(row => row.displayStatus === filter) : list;
}
