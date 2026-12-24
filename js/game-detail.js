import { gameGuides } from "./game-guides.js";
import { setupGallery } from "./gallery.js";

const root = new URL("../", import.meta.url);
const text = value => typeof value === "string" ? value.trim() : "";
const strings = values => Array.isArray(values) ? values.map(text).filter(Boolean) : [];

export function gameDetails(game) {
    const stored = game.game_details ?? {};
    const guide = gameGuides.get(game.game_name) ?? {};
    const steps = strings(stored.steps);
    const images = new Set();
    for (const path of [text(game.image_url), ...strings(stored.gallery_urls)]) {
        if (!path) continue;
        try {
            const url = new URL(path.replace(/^\//, ""), root);
            if (["https:", "http:"].includes(url.protocol) || url.href.startsWith(root.href)) {
                images.add(url.href);
            }
        } catch { /* 單張網址格式不正確時仍可查看文字。 */ }
    }
    return {
        subtitle: text(stored.subtitle) || guide.subtitle || "",
        difficulty: text(stored.difficulty) || guide.difficulty || "未提供",
        intro: text(stored.intro) || guide.intro || text(game.description) || "詳細介紹尚未提供。",
        steps: steps.length ? steps : guide.steps ?? [],
        audience: text(stored.audience) || guide.audience || "",
        images: [...images]
    };
}

export async function loadGamePhotos(game, urls) {
    const photos = await Promise.all(urls.map(async (url, index) => {
        const photo = new Image();
        photo.alt = game.game_name + (index ? `・照片 ${index + 1}` : "・封面");
        photo.src = url;
        try {
            await photo.decode();
            return photo;
        } catch { return null; }
    }));
    return photos.filter(Boolean);
}

async function loadGallery(modal, game, urls) {
    const ready = await loadGamePhotos(game, urls);
    if (!modal.isConnected || !ready.length) return;
    modal.querySelector(".carousel-track").replaceChildren(...ready);
    modal.classList.add("has-photos");
    modal.querySelector(".cover-photo").disabled = false;
    setupGallery(modal);
}

export function renderGameInfo(container, game, detail) {
    const find = selector => container.querySelector(selector);
    const players = game.min_players === game.max_players
        ? game.min_players : `${game.min_players}－${game.max_players}`;
    const info = {
        players: game.min_players && game.max_players ? players + " 人" : "未提供",
        duration: game.play_time ? game.play_time + " 分鐘" : "未提供",
        difficulty: detail.difficulty,
        category: game.game_type || "未分類",
        intro: detail.intro,
        audience: detail.audience
    };
    for (const [key, value] of Object.entries(info)) {
        find(`[data-info="${key}"]`).textContent = value;
    }
    const list = find('[data-info="steps"]');
    list.replaceChildren();
    for (const step of detail.steps) {
        const li = document.createElement("li");
        li.textContent = step;
        list.append(li);
    }
    list.closest("section").hidden = !detail.steps.length;
    find('[data-info="audience"]').closest("section").hidden = !detail.audience;
}

export function openGameDetail(game, trigger) {
    const template = document.querySelector("#game-detail-template");
    const modal = template.content.firstElementChild.cloneNode(true);
    const detail = gameDetails(game);
    const find = selector => modal.querySelector(selector);
    find(".game-tag").textContent = game.game_type || "桌遊";
    find("h2").textContent = game.game_name;
    find(".detail-subtitle").textContent = detail.subtitle;
    renderGameInfo(modal, game, detail);
    find(".cover-photo").disabled = true;
    modal.addEventListener("toggle", event => {
        if (event.target !== modal || event.newState !== "closed") return;
        modal.remove();
        if (document.activeElement === document.body) trigger.focus({ preventScroll: true });
    });
    document.body.append(modal);
    modal.showPopover({ source: trigger });
    if (detail.images.length) loadGallery(modal, game, detail.images);
}
