import { getProducts } from "./shop-api.js";
import { colorOf, coverImage, esc, initials, messageBox, readError } from "./page-utils.js";

const grid = document.querySelector("#featured-games");
const show = messageBox(grid);
async function loadFeatured() {
    show.loading("正在載入熱門桌遊…");
    try {
        const products = await getProducts();
        const games = products.filter(item => item.game_id != null).slice(0, 4);
        grid.innerHTML = games.map(item => `
            <a class="product-card" href="shop/detail.html?product_id=${item.product_id}">
                <div class="product-image product-${colorOf(item.product_id)}">${esc(initials(item.product_name))}${coverImage(item.image_url, item.product_name)}</div>
                <div class="product-info">
                    <span class="product-tag">${esc(item.category ?? "桌遊")}</span>
                    <h3 class="product-name">${esc(item.product_name)}</h3>
                    <p class="product-description">${esc(item.description)}</p>
                </div>
            </a>`).join("");
        show(games.length ? "" : "目前沒有上架的桌遊。");
    } catch (error) {
        readError(show, error, loadFeatured);
    }
}
loadFeatured();
