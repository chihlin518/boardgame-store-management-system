import { mountReports } from "./reports.js";

// requireAuth / api 由 reports.html 先載入的 common.js、api.js 提供。
// 未登入：requireAuth 導向 login.html，且不發任何查詢。
if (requireAuth()) {
    document.getElementById("logout").onclick = () => logoutAdmin();
    mountReports((query, page) => api("admin/analytics/" + page, { query }), {
        waitForAdmin: true,
        autoLoad: true,
        compare: body => api("admin/analytics/compare", { method: "POST", body }),
        exportCsv: body => api("admin/analytics/export", { method: "POST", body }),
        search: body => api("admin/analytics/search", { method: "POST", body }),
        member: (query, section, id) => api("admin/analytics/members/" + id + "/" + section, { query })
    });
}
