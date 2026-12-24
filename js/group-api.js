// 活動公開讀取 API。404 代表單筆不存在；其他錯誤交由頁面顯示與重試。
import { api, ApiError } from "./api-helpers.js";

export function fetchActivities() {
    return api("activities");
}

export function fetchMyActivities() {
    return api("activities/mine", { auth: true });
}

export async function fetchActivity(activityId) {
    try {
        return await api(`activities/${activityId}`);
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
    }
}

export function registerForActivity(activityId) {
    return api(`activities/${activityId}/registrations`, { method: "POST", auth: true });
}

export function fetchMyActivityRegistration(activityId) {
    return api(`activities/${activityId}/registration`, { auth: true });
}

export function fetchAvailableActivityReservations() {
    return api("activities/available-reservations", { auth: true });
}

export function createActivity(body) {
    return api("activities", { method: "POST", auth: true, body });
}
