import {dateTicks} from "./trends.js";

export const colors = ["#2563eb", "#30957a", "#efa35c", "#8270c6"];
const palette = new Map([
    ["13:00", colors[0]], ["15:00", colors[1]], ["17:00", colors[2]], ["19:00", colors[3]],
    ["4人桌", colors[0]], ["6人桌", colors[1]], ["8人桌", colors[2]], ["10人桌", colors[3]],
    ["策略", colors[0]], ["派對", colors[1]], ["冒險", colors[2]], ["解謎", colors[3]],
    ["招募中",colors[0]], ["已額滿",colors[3]], ["已完成",colors[1]], ["已取消","#8492a6"],
    ["待付款",colors[2]], ["處理中",colors[0]], ["已出貨",colors[3]], ["待取貨","#2397a5"],
    ["未知狀態","#64748b"], ["未知容量", "#8492a6"], ["未分類", "#8492a6"]
]);

export function categoryColor(label) {
    const key = label.trim().replace(/^(\d+)\s*人桌$/, "$1人桌");
    if (palette.has(key)) return palette.get(key);
    // 新分類依名稱固定色相，不依賴這次查詢有哪些分類。
    let hash = 0;
    for (const char of key) hash = (Math.imul(hash, 31) + char.codePointAt(0)) >>> 0;
    return `hsl(${hash % 360},55%,46%)`;
}

// 圖例與圖表共用排序結果，不改動 API 資料。同分保留原順序。
export function sortedDistribution(page, items) {
    const ordered = [...items];
    if (["rentals","activities","sales"].includes(page)) return ordered.sort((a,b) => b.value - a.value);
    function position({ label }) {
        if (page === "overview") {
            const [hours, minutes] = label.split(":").map(Number);
            return Number.isFinite(hours + minutes) ? hours * 60 + minutes : Infinity;
        }
        const capacity = Number.parseInt(label, 10);
        if (Number.isFinite(capacity)) return capacity;
        return label.includes("未知") ? Infinity : Number.MAX_SAFE_INTEGER;
    }
    return ordered.sort((a,b) => position(a) - position(b));
}

// 只掛在水平排行圖。每次重新排版都用同一字型量測，包含千分位與單位。
const rankFont = '600 13px "Segoe UI","Microsoft JhengHei",sans-serif';
const rankValue = (set, i) => set.data[i].toLocaleString("zh-TW") + " " + set.label;
const rankLabels = {
    id: "rankLabels",
    beforeLayout(chart) {
        const { ctx, data, options } = chart;
        const set = data.datasets[0];
        ctx.save();
        ctx.font = rankFont;
        const widths = set.data.map((_,i) => ctx.measureText(rankValue(set,i)).width);
        ctx.restore();
        options.layout.padding.right = Math.ceil(Math.max(0,...widths)) + 14;
    },
    afterDatasetsDraw(chart) {
        const { ctx, width } = chart;
        ctx.save();
        ctx.font = rankFont;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#1e4073";
        chart.getDatasetMeta(0).data.forEach((bar,i) => {
            const x = bar.x + 8;
            ctx.fillText(rankValue(chart.data.datasets[0],i), x, bar.y, width - x - 3);
        });
        ctx.restore();
    }
};

export function charts(lineCanvas, ringCanvas, Chart = globalThis.Chart) {
    let line, pie, bars;
    const common = { responsive: true, maintainAspectRatio: false, animation: false,
        plugins: { legend: { display: false } } };
    return {
        clear() {
            line?.destroy();
            pie?.destroy();
            bars?.destroy();
            line = pie = bars = null;
        },
        trend(daily, key, label, color, format = String) {
            line?.destroy();
            line = null;
            if (!daily.some(day => day[key] != null)) return;
            const single = daily.length === 1;
            let style = { backgroundColor: color, maxBarThickness: 56, borderRadius: 6 };
            if (!single) {
                const gradient = lineCanvas.getContext("2d").createLinearGradient(0, 0, 0, 230);
                gradient.addColorStop(0, color + "44");
                gradient.addColorStop(1, color + "03");
                style = { fill: true, backgroundColor: gradient, borderColor: color, borderWidth: 2.6,
                    pointRadius: daily.length > 15 ? 1 : 3, pointBackgroundColor: "#fff",
                    tension: .25, cubicInterpolationMode: "monotone" };
            }
            line = new Chart(lineCanvas, {
                type: single ? "bar" : "line",
                data: {
                    labels: daily.map(day => day.date),
                    datasets: [{ label, ...style, data: daily.map(day => day[key] == null ? null : Number(day[key])) }]
                },
                options: { ...common, interaction: { mode: "index", intersect: false },
                    plugins: { ...common.plugins,
                        title: { display: single, text: single ? format(daily[0][key]) : "", color: "#1e293b", font: { size: 16 } },
                        tooltip: { callbacks: {
                        label: item => label + "　" + format(item.parsed.y)
                    } } },
                    scales: {
                        x: { ticks: dateTicks(daily), grid: { display: false } },
                        y: { beginAtZero: true, ticks: { precision: key === "rentalsPerReservation" || key.endsWith("Rate") || key.endsWith("Amount") ? 2 : 0,
                            callback: format, maxTicksLimit: 6 },
                            grid: { color: "#e5edf5" }, border: { display: false } }
                    } }
            });
        },
        ranking(canvas, games, unit = "租借套次") {
            bars?.destroy();
            bars = null;
            if (!games.length) return;
            bars = new Chart(canvas, {
                plugins: [rankLabels],
                type: "bar",
                data: { labels: games.map(g => g.label), datasets: [{
                    label: unit, data: games.map(g => g.value ?? g.rentalCount),
                    backgroundColor: colors[0], borderRadius: 5, maxBarThickness: 24
                }] },
                options: { ...common, indexAxis: "y", layout: { padding: {right:0} }, scales: {
                    x: { beginAtZero: true, ticks: { precision: 0, maxRotation: 0, maxTicksLimit: 6 } },
                    y: { grid: { display: false }, ticks: { autoSkip: false, callback(value) {
                        const name = [...this.getLabelForValue(value)];
                        const limit = this.chart.width < 440 ? 8 : 24;
                        return name.length > limit ? name.slice(0,limit).join("") + "…" : name.join("");
                    } } }
                } }
            });
        },
        distribution(slots) {
            pie?.destroy();
            pie = null;
            if (!slots.some(slot => slot.value > 0)) return;
            pie = new Chart(ringCanvas, {
                type: "doughnut",
                data: { labels: slots.map(s => s.label), datasets: [{
                    data: slots.map(s => s.value), backgroundColor: slots.map(s => categoryColor(s.label)),
                    hoverBackgroundColor: slots.map(s => categoryColor(s.label)),
                    borderWidth: 2
                }] },
                options: { ...common, cutout: "72%" }
            });
        }
    };
}
