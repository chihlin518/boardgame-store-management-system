import {qualityMessages,displayReport} from "./report-quality.js";
import {mountExport} from "./download.js";
export {qualityMessages,displayReport};
import { mountDirectory, personalBrief } from "./member-view.js";
import { mountComparison } from "./comparison-view.js";
import {resolution,timePicker,trendRows} from "./trends.js";
import { recent, rangeError } from "./dates.js";
import { colors, categoryColor, charts, sortedDistribution } from "./charts.js";

const overview = [
    ["reservationCount", "預約筆數", "M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15l3 3 5-5"],
    ["orderCount", "全店交易筆數", "M3 8h18l-1 13H4zM8 10V6a4 4 0 0 1 8 0v4"],
    ["activityCount", "活動場次", "M3 3h18v18H3zM8 8h.5M16 16h.5M12 12h.5M8 16h.5M16 8h.5"],
    ["registrationCount", "有效報名人次", "M2 20v-2a6 6 0 0 1 12 0v2M8 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8M16 3a4 4 0 0 1 0 7M18 13q4 1 4 7"]
];
const valid = ["validReservationCount", "有效預約筆數", overview[0][2]];
const feeIcon = "M12 2v20M18 6H9a3 3 0 0 0 0 6h6a3 3 0 0 1 0 6H6";
const rules = "按台灣預約開始日統計，預約成功及已完成算有效，待確認另列。";
const pages = {
    overview: {
        title: "營運總覽", ring: "預約時段分布", metrics: overview,
        definition: rules + "全店交易按交易日計算，包含待付款、排除取消，無法區分商城與現場。活動按舉辦日統計，排除已取消活動。報名只計有效紀錄，發起者不重複計入。"
    },
    reservations: {
        title: "桌位預約", ring: "桌位容量預約分布",
        metrics: [valid, ["reservationAmount", "預約記錄金額", feeIcon],
            ["reservedPeople", "預約總人次", overview[3][2]],
            ["cancelledReservationCount", "取消預約筆數", "M3 5h18v16H3zM7 3v4m10-4v4M9 12l6 6m0-6-6 6"]],
        definition: rules + "金額及人次加總有效預約的記錄金額與預約人數。金額已含租借費，不代表實收。取消筆數只計已取消預約。容量以目前桌位資料分類。"
    },
    activities: {
        title:"活動媒合", ring:"活動狀態分布（含取消）", unit:"全部場次",
        metrics:[overview[2],overview[3],["seatCount","可容納總席數",overview[0][2]],
            ["utilizationRate","名額使用率","M5 19L19 5M7 6a2 2 0 1 1 0 4 2 2 0 1 1 0-4M17 14a2 2 0 1 1 0 4 2 2 0 1 1 0-4"]],
        extra:[["cancelledActivityCount","取消場次"],["fullRate","額滿率"]],
        definition:"按台灣活動日統計，場次及上限總席數排除已取消活動。每場每位會員只計一次有效報名，發起者也須有報名紀錄。名額使用率為總報名人次除以總席數，不代表出席率或成團率。額滿率為達上限場次除以上限有效的非取消場次。無分母顯示「—」。排行依有效報名人次。"
    },
    sales: {
        title:"全店交易及庫存", ring:"訂單狀態分布（含取消）", unit:"全部交易",
        metrics:[overview[1],["transactionAmount","交易記錄金額",feeIcon],
            ["itemCount","商品訂購件數",overview[2][2]],["pendingPaymentCount","待付款訂單筆數",overview[0][2]]],
        extra:[["cancelledOrderCount","取消交易"]],
        definition:"按台灣交易日統計全店非取消交易，含待付款及無明細交易，不區分商城與現場。記錄金額加總交易主表，並非實收或淨利，不另加預約及租借費。件數及排行取已知明細數量，商品小計為歷史單價乘件數。待付款筆數已含在交易筆數內。"
    },
    rentals: {
        title: "桌遊租借", ring: "桌遊類型租借分布",
        metrics: [["rentalCount", "桌遊租借套次", overview[2][2]], ["rentalAmount", "租借記錄費用", feeIcon],
            valid, ["rentalsPerReservation", "每筆有效預約平均租借套次", "M4 12h16M12 6h.1M12 18h.1"]],
        definition: rules + "只計有效預約，每套實體桌遊算一次，費用加總當時單價，已含在預約記錄金額內。平均為總套次除以全部有效預約筆數（含未租借），無有效預約顯示「—」。依目前類型分類，排行按款式編號統計，同分按編號由小到大。"
    }
};

const personalPages = {
    overview:{title:"個人總覽",ring:"預約時段分布",extra:[],
        metrics:[valid,pages.rentals.metrics[0],overview[3],pages.sales.metrics[1]],
        definition:"依期間天數換算每 30 日頻率（次數 × 30 ÷ 天數）。預約不等於到店，報名不等於出席。非取消交易含待付款，記錄金額不代表實收，不另加預約或租借費。"},
    reservations:{...pages.reservations,title:"個人預約",ring:"預約時段分布",
        definition:pages.reservations.definition+"人次為團體人數，不代表本人出席。"},
    rentals:{...pages.rentals,title:"個人租借"},
    activities:{title:"個人活動",ring:"關聯活動狀態（含取消）",unit:"關聯場次",
        metrics:[["hosted","非取消發起場次",overview[2][2]],["registrationCount","有效報名場次",overview[3][2]],
            ["withdrawn","取消報名紀錄",overview[0][2]],["uniqueGames","有效報名桌遊款數",overview[2][2]]],
        extra:[["cancelledActivityCount","取消活動"]],
        definition:"依活動日統計。每場只計一次有效報名，排除取消活動，不加計未報名的發起者。取消報名按活動日列示，並非取消操作日。期間款數依桌遊編號去重。"},
    sales:{...pages.sales,title:"個人交易",metrics:[["orderCount","非取消交易筆數",overview[1][2]],...pages.sales.metrics.slice(1)],
        definition:pages.sales.definition.replace("全店","本人名下")}
};

export function formatMetric(key, value) {
    if (value == null) return "—";
    if (key.endsWith("Rate")) return Number(value).toFixed(2) + "%";
    if (key === "rentalsPerReservation") return Number(value).toFixed(2);
    return (key.endsWith("Amount") ? "NT$" : "") + Number(value).toLocaleString("zh-TW", {maximumFractionDigits:2});
}
const fmt = value => formatMetric("", value);

const tones = new Map([
    ["缺貨","out"], ["低庫存","low"], ["負庫存","negative"],
    ["門檻缺漏","invalid"], ["庫存缺漏","unknown"], ["門檻異常","threshold"]
]);

// 只有單一缺貨或低庫存狀態歸入對應類別，複合異常保留所有標籤，但只計一次。
export function stockCounts(inventory) {
    if (!Array.isArray(inventory)) return null;
    const counts = {out:0,low:0,invalid:0};
    for (const {status} of inventory) {
        if (status === "缺貨") counts.out++;
        else if (status === "低庫存") counts.low++;
        else counts.invalid++;
    }
    return counts;
}

function rankingItems(data) {
    const items = data.ranking ?? data.topGames?.map(g=>({id:g.gameId,name:g.gameName,value:g.rentalCount})) ?? [];
    return items.map(item => ({...item,label:items.some(other=>other.id!==item.id && other.name===item.name)
        ? item.name+" #"+item.id : item.name}));
}

function leader(items, unit) {
    const best = Math.max(0,...items.map(item=>item.value));
    if (!best) return "—";
    const names = items.filter(item=>item.value === best).map(item=>item.label);
    const tied = names.length > 1;
    const more = names.length > 2 ? "等" : "";
    return names.slice(0,2).join("、") + more + (tied ? "並列第一（各 " : "（") + fmt(best) + " " + unit + "）";
}

// 偶數位置為一般說明，奇數位置為強調文字。資料文字一律透過文字節點呈現。
export function managementBrief(page, data, counts = data.availability?.inventory?.status === "unavailable" ? null : stockCounts(data.inventory)) {
    const s = data.summary;
    const unavailable = key => s[key] == null || data.availability?.[key]?.status === "unavailable";
    const number = (key,unit) => unavailable(key) ? "資料暫缺" : fmt(s[key]) + " " + unit;
    const demand = () => leader(data.distribution,"筆");
    switch (page) {
        case "overview":
            if (["reservationCount","orderCount","activityCount","registrationCount"].every(k=>!unavailable(k) && s[k]===0))
                return ["期間內沒有有效預約、非取消交易或活動。"];
            return ["有效預約 ", number("reservationCount","筆"), "，全店交易 ",
                unavailable("orderCount") ? "暫不可用" : number("orderCount","筆"),
                "，活動 ", number("activityCount","場"), "，有效報名 ", number("registrationCount","人次"),
                "。預約最多的時段為", s.reservationCount ? demand() : "—", "。"];
        case "reservations": {
            if (s.validReservationCount === 0) return ["期間內沒有有效預約，無法計算平均人數。"];
            const average = unavailable("reservedPeople") || !s.validReservationCount ? "—" :
                (s.reservedPeople / s.validReservationCount).toFixed(2) + " 人";
            return ["有效預約 ",number("validReservationCount","筆"), "，共 ",number("reservedPeople","人次"),
                "，平均每筆 ",average,"。預約最多的桌型為",demand(),"。"];
        }
        case "rentals":
            if (s.validReservationCount === 0) return ["期間內沒有有效預約，無法計算平均租借套次。"];
            if (s.rentalCount === 0) return ["期間內沒有租借紀錄，平均每筆有效預約 ",
                formatMetric("rentalsPerReservation",s.rentalsPerReservation), " 套次。"];
            return ["共租借 ",number("rentalCount","套次"), "，平均每筆有效預約 ",
                formatMetric("rentalsPerReservation",s.rentalsPerReservation)," 套次。熱門桌遊為",
                leader(rankingItems(data),"套次"),"。主要類型為",leader(data.distribution,"套次"),"。"];
        case "activities": {
            if (s.activityCount === 0) return ["期間內沒有非取消活動，名額使用率與未使用席位皆不適用。"];
            // 現行活動報表的警告涵蓋單場超額及無效上限，即使總席數仍足夠也不能推算。
            const invalid = unavailable("seatCount") || unavailable("registrationCount") || s.seatCount <= 0 ||
                s.seatCount < s.registrationCount || data.warnings?.length > 0;
            return ["非取消活動 ",number("activityCount","場"), "，名額使用率 ",
                formatMetric("utilizationRate",s.utilizationRate),"，未使用席位 ",
                invalid ? "資料異常，無法計算" : fmt(s.seatCount - s.registrationCount) + " 席",
                "。熱門揪團桌遊為",leader(rankingItems(data),"人次"),"。"];
        }
        case "sales": {
            const share = s.orderCount > 0 && !unavailable("pendingPaymentCount") && !unavailable("orderCount") ?
                (s.pendingPaymentCount * 100 / s.orderCount).toFixed(2) + "%" : "—";
            const text = unavailable("orderCount") ? ["期間交易資料暫不可用。"] :
                s.orderCount === 0 ? ["期間內沒有非取消交易，待付款占比不適用。"] :
                ["期間非取消交易 ",number("orderCount","筆"), "，待付款 ",number("pendingPaymentCount","筆"),"（占 ",share,"）。"];
            if (!counts) return [...text,"目前庫存暫不可用","。"];
            return [...text,"目前庫存快照","顯示缺貨 ",fmt(counts.out)+" 項","、低庫存 ",
                fmt(counts.low)+" 項","、資料異常 ",fmt(counts.invalid)+" 項","。"];
        }
    }
}

function renderStock(inventory, counts, appendRow) {
    $("#inventory").hidden = false;
    $("#inventory table").hidden = !counts || !inventory?.length;
    $("#stockCounts").hidden = !counts;
    $("#stockEmpty").hidden = Boolean(counts && inventory?.length);
    $("#stockEmpty").textContent = counts ? "目前庫存正常，沒有缺貨、低庫存或異常商品。" : "無法取得目前庫存資料。";
    if (!counts) return;
    for (const [key,label] of [["out","缺貨商品"],["low","低庫存商品"],["invalid","資料異常"]]) {
        const block = element("div",label);
        block.dataset.tone = key;
        block.append(element("b",fmt(counts[key])+" 項"));
        $("#stockCounts").append(block);
    }
    const labels = ["商品名稱","目前庫存","低庫存門檻","庫存狀態"];
    for (const item of inventory) {
        const row = appendRow($("#inventory tbody"),[item.name,fmt(item.stock),fmt(item.threshold),""],labels);
        for (const status of item.status.split(" · ")) {
            const tag = element("span",status);
            tag.className = "stockTag";
            tag.dataset.tone = tones.get(status) ?? "invalid";
            row.children[3].append(tag);
        }
    }
}

export function trendSummary(report, key, label) {
    const values = report.daily.filter(day => day[key] != null);
    const peak = Math.max(...values.map(d => Number(d[key])));
    const days = values.filter(d => Number(d[key]) === peak);
    const best = Math.max(...report.distribution.map(item => item.value));
    const leaders = report.distribution.filter(item => item.value === best);
    const unit = report.member ? (report.records.some(r=>r.kind==="activities")?"場":report.records.some(r=>r.kind==="rentals")?"套次":"筆") : report.topGames ? "套次" : "seatCount" in report.summary ? "場" : "筆";
    const popular = best > 0 ? ` 分布以${leaders[0].label}${leaders.length > 1 ? "等並列" : ""}最多（${fmt(best)} ${unit}）。` : "";
    if (key === "orderCount" && !values.length) return "暫無可用的全店交易趨勢。";
    if (report.summary[key] == null) return "期間資料不完整或無有效分母，無法比較最高值。" + popular;
    if (!peak) return `期間內${label}為 ${formatMetric(key, 0)}。` + popular;
    return `${label}最高值為 ${formatMetric(key, peak)}，出現在 ${days[0].date}${days.length > 1 ? " 等日期" : ""}。` + popular;
}
const $ = selector => document.querySelector(selector);
function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
}
function dot(color) {
    const icon = document.createElement("i");
    icon.style.background = color;
    return icon;
}

// 每次套用日期都使先前的請求失效，包括其錯誤回應。
export function reportLoader(fetchReport, view) {
    let revision = 0;
    let current;
    function clear() {
        revision++;
        view.clear();
    }
    async function load(period) {
        current = period;
        clear();
        const request = revision;
        view.loading(period);
        try {
            const report = await fetchReport(period);
            if (request === revision) view.show(report);
        } catch (error) {
            if (request !== revision) return;
            view.clear();
            view.error(error);
        }
    }
    return { load, clear, retry: () => current && load(current) };
}

// 只持久化控制項，資料與權限每次都由當前頁面重新取得。
export function restorePreferences(storageKey) {
    try {
        const { page, mode, custom, measures, expanded } = JSON.parse(sessionStorage.getItem(storageKey));
        const names = Object.keys(pages);
        // 第七批的三頁偏好可沿用，新指標預設選第一項。
        if (["overview","reservations","rentals"].includes(page) &&
            measures.activities === undefined && measures.sales === undefined) {
            measures.activities = measures.sales = 0;
        }
        if (!names.includes(page) || !["7","14","30","90","custom"].includes(mode) ||
            typeof expanded !== "boolean" || (mode === "custom" && !custom) ||
            (custom !== null && (typeof custom.from !== "string" || typeof custom.to !== "string" || rangeError(custom))) ||
            !names.every(name => Number.isInteger(measures[name]) && measures[name] >= 0 &&
                measures[name] < pages[name].metrics.length)) return null;
        return { page, mode, expanded, custom: custom && {from:custom.from, to:custom.to},
            measures: Object.fromEntries(names.map(name => [name, measures[name]])) };
    } catch { return null; }
}

export function trendMessage({ summary: s, daily }, key) {
    if (key === "orderCount" && s[key] == null) return "交易資料暫不可用";
    const adjust = "\n請調整日期範圍後再查看。";
    if (key === "rentalsPerReservation" && s.validReservationCount === 0)
        return "沒有有效預約，無法計算平均套次。" + adjust;
    const bookings = s.validReservationCount ?? s.reservationCount;
    if (["orderCount","transactionAmount","itemCount","pendingPaymentCount"].includes(key)) {
        if (s.orderCount === 0) return "期間內沒有非取消交易。" + adjust;
    } else if (["activityCount","registrationCount","seatCount","utilizationRate"].includes(key)) {
        if (key === "utilizationRate" && s.seatCount === 0) return "沒有可用席數，無法計算使用率。" + adjust;
        if (s.activityCount === 0) return "期間內沒有符合的活動。" + adjust;
    } else if (key === "cancelledReservationCount") {
        if (!bookings && s.cancelledReservationCount === 0 && !daily.some(d => d.pendingReservationCount > 0))
            return "期間內沒有預約紀錄。" + adjust;
    } else if (bookings === 0) {
        return (key === "rentalCount" || key === "rentalAmount" ? "期間內沒有符合的租借紀錄。" : "期間內沒有有效預約。") + adjust;
    }
    if (s[key] == null && !daily.some(day => day[key] != null))
        return "統計資料缺漏\n請查看下方資料品質說明。";
    return "";
}

export function mountReports(fetchReport, { waitForAdmin = false, search, member, compare, exportCsv, autoLoad = false } = {}) {
    const download=mountExport($("#export"),$("#exportStatus"),exportCsv,undefined,()=>{
        directory?.reset();
        comparison?.forget();
        memberId=null;
        loader.clear();
        configure();
        notice("請重新確認管理者權限。",true);
    });
    const graph = charts($("#line"), $("#pie"));
    const measure = $("#measure");
    const quick = $("#quick");
    let report, metrics, cards, columns;
    function appendRow(target, values, labels) {
        const row = document.createElement("tr");
        values.forEach((value,i) => {
            const cell = element("td",value);
            cell.dataset.label = labels[i];
            row.append(cell);
        });
        target.append(row);
        return row;
    }
    const storageKey = waitForAdmin ? "play.reports.admin.v1" : "play.reports.preview.v1";
    const saved = restorePreferences(storageKey);
    const state = saved ?? { page:"overview", mode:"14", custom:null, expanded:false,
        measures:Object.fromEntries(Object.keys(pages).map(name=>[name,0])) };
    let page = state.page;
    let memberId=null,personal=false,directory;
    let comparing=false,comparison;
    const personalMeasures={};
    let mode = state.mode;
    let period = mode === "custom" ? state.custom : recent(Number(mode));
    const details = $("details");
    details.open = state.expanded;
    function save() {
        if (!personal && !comparing) state.page = page;
        state.expanded = details.open;
        try { sessionStorage.setItem(storageKey, JSON.stringify(state)); }
        catch { /* 瀏覽器停用儲存時仍可操作報表。 */ }
    }
    details.ontoggle = save;
    const nav = document.querySelectorAll("[data-report]");
    function configure() {
        comparison?.mode(comparing);
        const config = personal ? personalPages[page] : pages[page];
        if(directory){
            $(".switches button").setAttribute("aria-pressed",String(!personal&&!comparing));
            $("#personal").setAttribute("aria-pressed",String(personal));
            $("#tabs").hidden=!personal || !memberId;
            for(const button of $("#tabs").children) button.setAttribute("aria-pressed",String(button.dataset.tab===page));
            $("h1").textContent=comparing?"多會員比較":personal ? "會員分析" : "營運報表";
        }
        metrics = config.metrics;
        nav.forEach(button => button.setAttribute("aria-pressed", String(!personal && !comparing && button.dataset.report === page)));
        $("#ringTitle").textContent = config.ring;
        $("#unit").textContent = config.unit ?? (page === "rentals" ? "租借套次" : "有效預約");
        $("#definitionTitle").textContent = config.title + " · 統計說明";
        $("#definition").textContent = config.definition;
        columns = [...metrics, ...(config.extra ?? [["pendingReservationCount","待確認預約"]])];
        $("#rows thead tr").replaceChildren(...["日期",...columns.map(m=>m[1])].map(label => element("th", label)));
        measure.replaceChildren();
        quick.replaceChildren();
        $(".cards").replaceChildren();
        cards = metrics.map(([, label, path], i) => {
            const card = document.createElement("article");
            // 此處只使用上方固定的圖示與標題。API 文字一律透過 textContent 呈現。
            card.innerHTML = `<div class="row">${label}<span class="icon" style="--c:${colors[i]};--t:${colors[i]}18">
                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg></span></div><b></b>`;
            $(".cards").append(card);
            measure.add(new Option(label, i));
            const button = element("button", label);
            button.prepend(dot(colors[i]));
            button.onclick = () => { measure.value = i; drawTrend(); };
            quick.append(button);
            return card.querySelector("b");
        });
        measure.selectedIndex = personal ? personalMeasures[page]??0 : state.measures[page];
    }
    configure();

    let grain="auto";
    const plot=$("#line").parentElement;
    const hint=timePicker(plot,grain,value=>{grain=value;drawTrend();});
    function drawTrend() {
        if (!report) return;
        const i = measure.selectedIndex;
        const [key, label] = metrics[i];
        [...quick.children].forEach((button, n) => button.setAttribute("aria-pressed", String(n === i)));
        (personal?personalMeasures:state.measures)[page] = i;
        save();
        const grouping=resolution(report.daily.length,grain,key,{records:report.records,
            incompleteItems:report.supplement?.missingDetails||report.records?.some(r=>r.kind==="sales"&&
                r.status!=="cancelled"&&(!r.items.length||r.items.some(i=>i.units==null)))});
        const series=trendRows(report.daily,key,grouping.unit,report.records);
        hint.textContent=grouping.description;
        plot.parentElement.querySelector("h2").textContent=grouping.title+"趨勢";
        $("#line").setAttribute("aria-label",grouping.title+"趨勢，詳細數字見每日明細");
        const message = personal && !report.last ? "期間內沒有會員紀錄，請調整日期。" :
            personal && (page==="activities" || key==="registrationCount" || key==="rentalCount" && report.summary.validReservationCount)
                ? "" : trendMessage(report,key) || (!series.some(row=>row[key]!=null)?"此粒度沒有可用數值。":"");
        $("#line").hidden = Boolean(message);
        graph.trend(message ? [] : series, key, label, colors[i], value => formatMetric(key, value));
        $("#emptyLine").hidden = !message;
        $("#emptyLine").textContent = message;
        $("#summary").textContent = message ? "" : trendSummary({...report,daily:series}, key, label);
    }
    measure.onchange = drawTrend;

    function notice(text, retry = false) {
        $("#notice").hidden = !text;
        $("#notice span").textContent = text;
        $("#retry").hidden = !retry;
    }
    function clear() {
        download.reset();
        comparison?.clear();
        $("#quality").hidden=true;
        $("#qualityText").replaceChildren();
        $("#qualityTitle").textContent="";
        directory?.clear();
        graph.clear();
        report = null;
        $("#shopView").hidden = true;
        $("#ranking").hidden = true;
        $("#rankText").textContent = "";
        $("#shortcuts").hidden = true;
        $("#rows tbody").replaceChildren();
        $("#inventory").hidden = true;
        $("#inventory tbody").replaceChildren();
        $("#stockCounts").replaceChildren();
        $("#briefText").replaceChildren();
        $("#stockEmpty").textContent = "";
        $(".legend").replaceChildren();
        for (const card of cards) card.textContent = "";
        for (const id of ["total", "summary", "statuses", "warnings", "emptyLine"]) $("#" + id).textContent = "";
    }
    function show(data) {
        state.mode = mode;
        if (mode === "custom") state.custom = { ...period };
        if(comparing){
            comparison.show(data);
            download.ready({mode:"compare",...comparison.request,...period},data);
            directory.updateScope();
            notice("");
            save();
            return;
        }
        report = displayReport(page,data);
        const { summary, supplement, daily, warnings } = report;
        const issues=qualityMessages(page,data);
        directory?.updateScope();
        $("#quality").hidden=!issues.length;
        if(issues.length){
            $("#qualityTitle").textContent=page==="sales"?"部分交易資料不完整":"資料品質提醒";
            for(const message of issues){
                const line=element("p","");
                line.append(...message.split(/(\d[\d,]*)/g).map((part,i)=>i%2?element("strong",part):part));
                $("#qualityText").append(line);
            }
        }
        const distribution = sortedDistribution(personal && page==="reservations"?"overview":page, data.distribution);
        notice("");
        $("#shopView").hidden = false;
        $("#shortcuts").hidden = false;
        metrics.forEach(([key], i) => {
            const unavailable = key === "orderCount" && summary[key] == null;
            cards[i].classList.toggle("money", key.endsWith("Amount"));
            cards[i].classList.toggle("unavailable", unavailable);
            cards[i].textContent = unavailable ? "交易資料暫不可用" : formatMetric(key, summary[key]);
            if(key==="itemCount" && issues.some(text=>/商品明細|商品數量/.test(text))){
                cards[i].append(element("small",summary.itemCount==null?"商品數量暫缺":"僅計已知數量"));
            }
        });
        const counts = data.availability?.inventory?.status === "unavailable" ? null : stockCounts(data.inventory);
        const brief = personal ? personalBrief(page,data) : managementBrief(page,data,counts);
        $("#briefText").replaceChildren(...brief.map((part,i) => i%2 ? element("strong",part) : part));
        if (personal) $("#statuses").textContent=directory.render(page,data);
        else if (page === "activities") {
            $("#statuses").textContent = `取消活動 ${fmt(supplement.cancelledActivityCount)} 場　｜　額滿率 ${formatMetric("fullRate",supplement.fullRate)}`;
        } else if (page === "sales") {
            $("#statuses").textContent = `取消交易 ${fmt(supplement.cancelledOrderCount)} 筆　｜　缺少明細或數量 ${fmt(supplement.missingDetails)} 筆`;
            renderStock(data.inventory,counts,appendRow);
        } else {
            $("#statuses").textContent = `待確認預約 ${fmt(supplement.pendingReservationCount)} 筆`;
            if (supplement.activityStatuses) {
                const { open, full, completed } = supplement.activityStatuses;
                $("#statuses").textContent += `　｜　活動招募中 ${open} 場、已額滿 ${full} 場、已完成 ${completed} 場`;
            }
        }
        if (data.ranking || data.topGames) {
            const [title,unit] = {
                rentals:["熱門桌遊","套次"], activities:["熱門揪團桌遊","人次"], sales:["熱銷商品","件"]
            }[page];
            const bars = rankingItems(data);
            $("#ranking").hidden = false;
            $("#rankTitle").textContent = (personal ? {activities:"最常有效報名桌遊",rentals:"最常租借桌遊",sales:"個人商品訂購"}[page] : title) + " TOP 5";
            $("#ranking .plot").hidden = !bars.length;
            $("#rankText").textContent = bars.length ? bars.map(b=>b.label+" "+fmt(b.value)+" "+unit+
                (page==="sales" ? "（"+formatMetric("productAmount",b.productAmount)+"）" : "")).join("　／　")
                : "期間內沒有可排行的紀錄。";
            graph.ranking($("#bars"),bars,unit);
        }
        $("#warnings").textContent = warnings.map(w => w.message).join(" ");
        drawTrend();
        const total = distribution.reduce((n, item) => n + item.value, 0);
        $(".ring").classList.toggle("empty", total === 0);
        $("#pie").hidden = total === 0;
        $("#total").textContent = fmt(total);
        if (!total) $(".legend").append(element("p", "期間內無符合紀錄。"));
        graph.distribution(distribution);
        distribution.forEach(({ label, value }) => {
            const row = element("div", label);
            row.prepend(dot(categoryColor(label)));
            row.append(element("b", fmt(value)));
            $(".legend").append(row);
        });
        const labels = ["日期",...columns.map(m=>m[1])];
        for (const day of daily) {
            appendRow($("#rows tbody"),[day.date,...columns.map(([key])=>formatMetric(key,day[key]))],labels);
        }
        download.ready({mode:personal?"member":"store",report:page,...period,
            ...(personal?{memberIds:[memberId]}:{})},report);
    }
    const loader = reportLoader(({ page, id, comparisonRequest, ...dates }) => comparisonRequest ?
        compare({...dates,...comparisonRequest}) : id ? member(dates,page,id) : fetchReport(dates, page), {
        clear, show,
        loading({ from, to }) {
            download.reset("報表載入中…");
            $("#retry").textContent = "重試";
            $("#period").textContent = `${from.replaceAll("-", "/")} – ${to.replaceAll("-", "/")}　台灣時間`;
            notice("正在查詢營運資料…");
        },
        error(error) {
            download.reset("報表載入失敗，無法匯出。");
            if(comparing||[401,403].includes(error.status)||error.code==="admin_verification_unavailable"){
                directory?.reset();
                comparison?.forget();
                memberId=null;
                if(personal)configure();
            }
            const message = error.status === 401 && error.code !== "admin_session_expired"
                ? "請先登入管理者後台。管理者驗證尚未接通，未載入營運資料。"
                : error.status ? error.message : "無法載入報表，請稍後再試。";
            notice(message+(comparing?" 請重新選取會員。":""), !comparing);
        }
    });
    const load = () => {
        if(comparing){
            const comparisonRequest=comparison.request;
            if(comparisonRequest.memberIds.length<2){
                loader.clear();
                download.reset("請至少選擇兩位會員才能匯出比較。");
                notice("");
                $("#period").textContent=period.from+" – "+period.to+"　台灣時間";
                return;
            }
            return loader.load({...period,comparisonRequest});
        }
        if(personal && !memberId){
            loader.clear();
            download.reset("請先選擇會員。");
            notice("請先在資料查詢搜尋並選擇會員。");
            $("#period").textContent=period.from+" – "+period.to+"　台灣時間";
            return;
        }
        return loader.load({ ...period, page, id:personal?memberId:null });
    };
    function home(next=state.page){
        comparing=false;
        personal=false;
        memberId=null;
        page=next;
        days.disabled=false;
        configure();
        save();
        return load();
    }
    function choose(id,tab="overview"){
        comparing=false;
        memberId=id;
        personal=true;
        page=tab;
        days.disabled=false;
        configure();
        return load();
    }
    const days = $("#days");
    if(search && member){
        if(compare)comparison=mountComparison({reload:load,enter(){
            if(comparing)return;
            comparing=true;
            personal=false;
            days.disabled=false;
            configure();
            return load();
        }});
        directory=mountDirectory({search,comparison,period:()=>period,scopeText(){
            if(comparing&&comparison.ready)return "多會員比較・"+comparison.title;
            if(!report)return "目前尚未載入報表";
            const m=report.member;
            return m ? "單一會員分析・"+personalPages[page].title+"　"+m.name+" #"+m.id :
                "全店統計・"+pages[page].title;
        },choose(id){
            const pending=choose(id);
            if(id && window.innerWidth<=800) $(".switches").scrollIntoView({block:"start"});
            return pending;
        },home:()=>home(),expired(){
            comparison?.forget();
            memberId=null;
            if(personal)choose(null);
            else {loader.clear();notice("請重新確認管理者權限。",true);}
        }});
        $("#personal").onclick=()=>choose(memberId);
        for(const [tab,config] of Object.entries(personalPages)){
            const button=element("button",config.title);
            button.dataset.tab=tab;
            button.onclick=()=>choose(memberId,tab);
            $("#tabs").append(button);
        }
    }
    $("#retry").onclick=()=>{days.disabled=false;return load();};
    $(".switches button").onclick=()=>home();
    nav.forEach(button=>button.onclick=()=>home(button.dataset.report));
    function applyRange(){
        directory?.refresh();
        if((personal && !memberId)||(comparing&&comparison.request.memberIds.length<2)){
            state.mode=mode;
            if(mode==="custom")state.custom={...period};
            save();
        }
        return load();
    }
    function selectPeriod() {
        $("#dateError").textContent = "";
        $("#custom").hidden = days.value !== "custom";
        if (!$("#custom").hidden) {
            const range = state.custom ?? period;
            $("#from").value = range.from;
            $("#to").value = range.to;
            return;
        }
        mode = days.value;
        period = recent(Number(mode));
        $("#from").value = period.from;
        $("#to").value = period.to;
        return applyRange();
    }
    days.onchange = selectPeriod;
    $("#custom").onsubmit = event => {
        event.preventDefault();
        const proposed = { from: $("#from").value, to: $("#to").value };
        const error = rangeError(proposed);
        $("#dateError").textContent = error;
        if (!error) {
            mode = "custom";
            period = proposed;
            return applyRange();
        }
    };
    window.addEventListener("pagehide", () => {
        comparison?.forget();
        directory?.reset();
        memberId=null;
        if (state.expanded !== details.open) save();
        loader.clear();
    });
    window.addEventListener("pageshow", event => { if (event.persisted) home(); });
    days.value = mode;
    $("#custom").hidden = mode !== "custom";
    $("#from").value = period.from;
    $("#to").value = period.to;
    const reload = globalThis.performance?.getEntriesByType?.("navigation")[0]?.type === "reload";
    if (waitForAdmin && !autoLoad && !reload && !saved) {
        clear();
        notice("管理者驗證尚未接通，未載入營運資料。", true);
        $("#retry").textContent = "檢查登入狀態";
        days.disabled = true;
    } else load();
}
