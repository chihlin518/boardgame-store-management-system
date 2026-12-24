// 呼叫 server/ 的 API。資料庫只允許伺服器連線，瀏覽器不直接連資料庫。
// 由 API 伺服器開啟網頁時用同一個來源；用 Live Server 等其他埠開啟時，改連 localhost:3000。
const API_ORIGIN = window.PLAY_API_ORIGIN
    ?? (["localhost", "127.0.0.1"].includes(location.hostname) && location.port !== "3000"
        ? "http://127.0.0.1:3000" : location.origin);

export class ApiError extends Error {
    constructor(message, status = 0, code = null) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.code = code;
    }
}

async function accessToken() {
    const { supabase } = await import("./supabase-client.js");
    const { data, error } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (error || !token) throw new ApiError("請先登入會員。", 401);
    return token;
}

/**
 * api("products", { query: { sort: "price-low" } })
 * api("orders", { method: "POST", body: {...}, auth: true })
 */
export async function api(path, { method = "GET", query, body, auth = false } = {}) {
    const url = new URL("/api/" + path, API_ORIGIN);
    for (const [key, value] of Object.entries(query ?? {})) {
        if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
    }
    const headers = {};
    if (auth) headers.Authorization = "Bearer " + await accessToken();
    if (body !== undefined) headers["Content-Type"] = "application/json";

    let response;
    try {
        response = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
        throw new ApiError("無法連線到 API 伺服器，請確認 server 已啟動。");
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(data?.error ?? "操作未完成，請稍後再試。", response.status, data?.code);
    return data;
}
