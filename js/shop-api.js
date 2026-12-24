// 桌遊商城 API（後端：server/shop.js）。購物車存在瀏覽器，結帳時才送到資料庫。
import { api, ApiError } from "./api-helpers.js";
import { getBoardGames } from "./reservation-api.js";

export const SHIPPING_FEES = { home: 80, store: 0 };

// 舊版商城 API 沒有桌遊詳細欄位時，封面與介紹共用同一次查詢。
let gamesById;
function loadGames() {
    gamesById ??= getBoardGames().then(games => new Map(games.map(g => [String(g.game_id), g])))
        .catch(() => { gamesById = null; return new Map(); });
    return gamesById;
}
async function resolveCovers(products) {
    const pending = products.filter(p => p.game_id && (!p.image_url || /^\/?images\/games\//.test(p.image_url)));
    if (!pending.length) return products;
    const games = await loadGames();
    for (const item of pending) {
        const url = games.get(String(item.game_id))?.image_url;
        if (url) item.image_url = url;
    }
    return products;
}

/** 商品列表。sort：default／newest／price-low／price-high */
export function getProducts({ search, sort, category } = {}) {
    return api("products", { query: { search, sort, category } }).then(resolveCovers);
}

/** 商品分類與數量：[{ category, count }] */
export function getCategories() {
    return api("categories");
}

export async function getProduct(productId) {
    const product = await api(`products/${Number(productId)}`);
    if (product.game_id && !Object.hasOwn(product, "game_details")) {
        const game = (await loadGames()).get(String(product.game_id));
        if (game) {
            product.game_name = game.game_name;
            product.game_type = game.game_type;
            product.game_description = game.description;
            product.game_details = game.game_details;
            product.image_url = game.image_url || product.image_url;
        }
    }
    return product;
}

// ───────── 購物車 ─────────

const cartKey = "play-cart";

/** [{ product_id, quantity, selected }]，selected 表示要結帳的商品（預設勾選）。 */
export function getCart() {
    try {
        const items = JSON.parse(localStorage.getItem(cartKey)) ?? [];
        return items
            .filter(item => Number.isInteger(item.product_id) && Number.isInteger(item.quantity) && item.quantity > 0)
            .map(item => ({ ...item, selected: item.selected !== false }));
    } catch {
        return [];
    }
}

export function getSelectedCart() {
    return getCart().filter(item => item.selected);
}

export function setCartSelected(productId, selected) {
    return saveCart(getCart().map(item =>
        productId === "all" || item.product_id === Number(productId) ? { ...item, selected } : item));
}

function saveCart(items) {
    localStorage.setItem(cartKey, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent("cart-change", { detail: items }));
    return items;
}

export function getCartCount() {
    return getCart().reduce((sum, item) => sum + item.quantity, 0);
}

export function addToCart(productId, quantity = 1) {
    const id = Number(productId);
    const items = getCart();
    const item = items.find(entry => entry.product_id === id);
    if (item) {
        item.quantity = Math.min(item.quantity + quantity, 99);
        item.selected = true;
    } else {
        items.push({ product_id: id, quantity: Math.min(quantity, 99), selected: true });
    }
    return saveCart(items);
}

export function setCartQuantity(productId, quantity) {
    const id = Number(productId);
    if (quantity < 1) return removeFromCart(id);
    return saveCart(getCart().map(item =>
        item.product_id === id ? { ...item, quantity: Math.min(quantity, 99) } : item));
}

export function removeFromCart(productId) {
    return saveCart(getCart().filter(item => item.product_id !== Number(productId)));
}

export function clearCart() {
    return saveCart([]);
}

/**
 * 以資料庫價格與庫存試算購物車：
 * { items: [{ product_id, product_name, product_price, stock_quantity, quantity, subtotal, enough_stock }], count, subtotal, shipping, total }
 */
export async function getCartDetails(deliveryMethod = "home", { selectedOnly = false } = {}) {
    const cart = getCart();
    const items = (selectedOnly ? cart.filter(item => item.selected) : cart)
        .map(({ product_id, quantity }) => ({ product_id, quantity }));
    if (!items.length) return { items: [], count: 0, subtotal: 0, shipping: 0, total: 0 };
    let quote;
    try {
        quote = await api("cart/quote", { method: "POST", body: { items, delivery_method: deliveryMethod } });
    } catch (error) {
        // 商品已下架：從購物車移除後重新試算。
        const missing = /編號 (\d+)/.exec(error.message)?.[1];
        if (error.status !== 404 || !missing) throw error;
        removeFromCart(Number(missing));
        return getCartDetails(deliveryMethod, { selectedOnly });
    }
    const selected = new Map(cart.map(item => [item.product_id, item.selected]));
    quote.items = quote.items.map(item => ({ ...item, selected: selected.get(item.product_id) ?? true }));
    await resolveCovers(quote.items);
    return quote;
}

/**
 * 結帳（需登入）。deliveryMethod：home 宅配（運費 80）／store 門市自取；
 * paymentMethod：cash_on_receipt 貨到或門市付款／transfer 銀行轉帳（訂單為待付款）。
 * recipient：{ name, phone, email, postalCode, address, note }，宅配需郵遞區號與地址。
 * 預設結購物車中勾選的商品，成功後從購物車移除。回傳訂單 { transaction_id, total_amount, items, ... }
 */
export async function checkout({ deliveryMethod = "home", paymentMethod = "cash_on_receipt", items, recipient = {} } = {}) {
    const fromCart = !items;
    const list = (items ?? getSelectedCart()).map(({ product_id, quantity }) => ({ product_id, quantity }));
    if (!list.length) throw new ApiError("沒有要結帳的商品。", 400);
    const order = await api("orders", {
        method: "POST", auth: true,
        body: {
            items: list,
            delivery_method: deliveryMethod,
            payment_method: paymentMethod,
            recipient_name: recipient.name,
            recipient_phone: recipient.phone,
            recipient_email: recipient.email,
            postal_code: recipient.postalCode,
            shipping_address: recipient.address,
            note: recipient.note
        }
    });
    if (fromCart) {
        const bought = new Set(list.map(item => item.product_id));
        saveCart(getCart().filter(item => !bought.has(item.product_id)));
    }
    return order;
}

export function orderCode(order) {
    const date = new Date(order.transaction_time)
        .toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" }).replaceAll("-", "");
    return "SH" + date + String(order.transaction_id).padStart(3, "0");
}

/** 自己的一筆訂單（需登入）。 */
export async function getOrder(orderId) {
    const order = await api(`orders/${Number(orderId)}`, { auth: true });
    return { ...order, code: orderCode(order) };
}

/** 目前會員的訂單（需登入，新到舊），每筆含 code 與 items。 */
export async function getMyOrders() {
    return (await api("orders/mine", { auth: true })).map(order => ({ ...order, code: orderCode(order) }));
}
