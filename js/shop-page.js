// 桌遊商城頁面：商品列表、商品詳情、購物車、結帳、購買成功。資料來自 js/shop-api.js。
import {
    addToCart, checkout, getCartDetails, getCategories, getOrder, getProduct, getProducts,
    removeFromCart, setCartQuantity, setCartSelected, SHIPPING_FEES
} from "./shop-api.js";
import { colorOf, coverImage, esc, initials, messageBox, money, readError } from "./page-utils.js";
import { promptLogin } from "./member-access.js";
import { gameDetails, loadGamePhotos, renderGameInfo } from "./game-detail.js";

const params = new URLSearchParams(location.search);
const DELIVERY_TEXT = { home: "宅配寄送", store: "門市自取" };

function stockText(product) {
    if (product.stock_quantity <= 0) return "已售完";
    if (product.stock_quantity <= (product.low_stock_threshold ?? 5)) return `僅剩 ${product.stock_quantity} 件`;
    return "現貨供應中";
}

function flash(button, text) {
    const original = button.dataset.label ?? button.textContent.trim();
    button.dataset.label = original;
    button.textContent = text;
    clearTimeout(button.flashTimer);
    button.flashTimer = setTimeout(() => { button.textContent = original; }, 1500);
}

function productMeta(product) {
    const players = product.min_players ? `${product.min_players}－${product.max_players} 人・${product.play_time ?? "—"} 分鐘・` : "";
    return players + stockText(product);
}

// ───────────────────────── 商品列表 ─────────────────────────

function productCard(product, { withButton = true } = {}) {
    return `
        <article class="product-card">
            <div class="product-image product-${colorOf(product.product_id)}">${esc(initials(product.product_name))}${coverImage(product.image_url, product.product_name)}</div>
            <div class="product-info">
                <span class="product-tag">${esc(product.category ?? stockText(product))}</span>
                <h3 class="product-name">${esc(product.product_name)}</h3>
                <p class="product-meta">${esc(productMeta(product))}</p>
                <strong class="product-price">${money(product.product_price)}</strong>
                <div class="product-actions">
                    ${withButton ? `<button type="button" class="primary-btn" data-add="${product.product_id}"
                            ${product.stock_quantity > 0 ? "" : "disabled"}>加入購物車</button>` : ""}
                    <a class="secondary-btn" href="detail.html?product_id=${product.product_id}">查看詳情</a>
                </div>
            </div>
        </article>`;
}

function initCatalog(grid) {
    const search = document.querySelector('[name="product_search"]');
    const sort = document.querySelector('[name="product_sort"]');
    const count = document.querySelector(".product-count");
    const show = messageBox(grid);
    const filters = document.querySelector(".catalog-filters");
    const category = () => filters?.querySelector("input:checked")?.value ?? "all";

    grid.replaceChildren();
    count.textContent = "";
    // 分類與商品並行讀取，分類較慢時仍能搜尋、排序商品。
    if (filters) {
        filters.replaceChildren();
        filters.hidden = true;
        getCategories().then(categories => {
            filters.innerHTML = [{ category: "all", label: "全部" }, ...categories.map(row => ({ category: row.category, label: `${row.category}（${row.count}）` }))]
                .map((row, index) => `<label class="catalog-filter"><input type="radio" name="product_category" value="${esc(row.category)}"${index ? "" : " checked"}><span>${esc(row.label)}</span></label>`).join("");
            filters.addEventListener("change", () => load());
            filters.hidden = false;
        }).catch(() => {
            filters.hidden = true;
        });
    }

    let request = 0;
    async function load() {
        const current = ++request;
        if (!grid.children.length) show.loading("正在載入商品…");
        else show.loading("正在更新商品清單…");
        try {
            const products = await getProducts({ search: search.value, sort: sort.value, category: category() === "all" ? undefined : category() });
            if (current !== request) return;
            count.textContent = `共 ${products.length} 項商品`;
            grid.innerHTML = products.map(product => productCard(product)).join("");
            show(products.length ? "" : "找不到符合的商品。");
        } catch (error) {
            if (current !== request) return;
            grid.innerHTML = "";
            count.textContent = "";
            readError(show, error, load);
        }
    }

    let timer;
    search.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(load, 300);
    });
    sort.addEventListener("change", load);
    grid.addEventListener("click", event => {
        const button = event.target.closest("[data-add]");
        if (!button) return;
        addToCart(Number(button.dataset.add));
        flash(button, "已加入購物車 ✓");
    });
    load();
}

// ───────────────────────── 商品詳情 ─────────────────────────

async function setupProductGallery(gallery, game, images) {
    if (images.length > 1) {
        const photos = await loadGamePhotos({ game_name: game.game_name || game.product_name }, images);
        if (!photos.length) return;
        const main = gallery.querySelector(".product-main-photo");
        main.querySelector("img")?.remove();
        const first = photos[0].cloneNode();
        first.className = "cover-img";
        main.prepend(first);
        if (photos.length > 1) {
            const thumbnails = document.createElement("div");
            thumbnails.className = "product-thumbnails";
            photos.forEach((photo, index) => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = index ? "product-thumbnail" : "product-thumbnail active";
                button.append(photo);
                thumbnails.append(button);
            });
            gallery.append(thumbnails);
        }
    }
    const photo = gallery.querySelector(".product-main-photo img");
    if (!photo) return;
    photo.id = "main-product-image";
    await import("./shop-gallery.js");
}

async function initDetail(detail) {
    const actions = document.querySelector(".product-purchase-actions");
    const [addButton, buyButton] = actions.querySelectorAll("button");
    const quantity = document.querySelector("#purchase-quantity");
    const show = messageBox(detail);
    const id = params.get("product_id");

    if (!/^\d+$/.test(id ?? "")) {
        addButton.disabled = true;
        buyButton.disabled = true;
        show("此商品目前未在商城販售，請從桌遊商城選購。");
        return;
    }

    detail.hidden = true;
    document.querySelector(".breadcrumb-current").textContent = "商品詳情";
    document.querySelector(".related-products").hidden = true;
    addButton.disabled = buyButton.disabled = true;
    show.loading("正在載入商品…");
    let product;
    try {
        product = await getProduct(id);
        detail.hidden = false;
        addButton.disabled = buyButton.disabled = false;
        show("");
    } catch (error) {
        addButton.disabled = true;
        buyButton.disabled = true;
        readError(show, error);
        return;
    }

    document.title = product.product_name + "｜PLAY! 桌遊";
    document.querySelector(".breadcrumb-current").textContent = product.product_name;
    const gallery = detail.querySelector(".product-gallery");
    gallery.innerHTML = `<div class="product-main-photo product-${colorOf(product.product_id)}">
        ${esc(product.product_name)}${coverImage(product.image_url, product.product_name)}
        <div class="product-zoom-lens" aria-hidden="true"></div>
    </div>`;
    const summary = detail.querySelector(".product-detail-description");
    summary.textContent = product.description || product.game_description || "";
    let photos = [];
    if (product.game_id != null) {
        const game = {
            ...product,
            game_name: product.game_name || product.product_name,
            game_type: product.game_type || product.category,
            description: product.game_description || product.description
        };
        const guide = gameDetails(game);
        photos = guide.images;
        const subtitle = detail.querySelector(".product-english-name");
        subtitle.textContent = guide.subtitle;
        subtitle.hidden = !guide.subtitle;
        renderGameInfo(detail.closest("main"), game, guide);
        detail.querySelector(".product-specs").hidden = false;
        document.querySelector(".product-introduction").hidden = false;
        if (summary.textContent.trim() === guide.intro) summary.textContent = "";
    }
    summary.hidden = !summary.textContent;
    setupProductGallery(gallery, product, photos).catch(() => console.warn("無法啟用商品照片放大功能。"));
    document.querySelector(".product-detail-heading h1").textContent = product.product_name;
    document.querySelector(".product-detail-heading .product-tag").textContent = product.category ?? "桌遊周邊";
    document.querySelector(".product-detail-price").textContent = money(product.product_price);
    document.querySelector(".product-stock span:last-child").textContent =
        stockText(product) + (product.stock_quantity > (product.low_stock_threshold ?? 5) ? `（庫存 ${product.stock_quantity} 件）` : "");

    // 推薦其他商品。
    const related = document.querySelector(".product-detail ~ * .product-grid, main .product-grid");
    getProducts().then(products => {
        if (related) related.innerHTML = products.filter(item => item.product_id !== product.product_id)
            .slice(0, 4).map(item => productCard(item, { withButton: false })).join("");
        if (related?.children.length) document.querySelector(".related-products").hidden = false;
    }).catch(() => {});

    const max = Math.min(product.stock_quantity, 99);
    quantity.max = String(max);
    const clamp = value => Math.max(1, Math.min(max, Number.parseInt(value, 10) || 1));
    const [minus, plus] = document.querySelectorAll(".product-quantity .quantity-control button");
    minus.addEventListener("click", () => { quantity.value = clamp(Number(quantity.value) - 1); });
    plus.addEventListener("click", () => { quantity.value = clamp(Number(quantity.value) + 1); });
    quantity.addEventListener("change", () => { quantity.value = clamp(quantity.value); });

    if (max < 1) {
        addButton.disabled = true;
        buyButton.disabled = true;
        quantity.disabled = true;
        show("此商品已售完。", true);
        return;
    }

    addButton.addEventListener("click", () => {
        addToCart(product.product_id, clamp(quantity.value));
        flash(addButton, "已加入購物車 ✓");
    });
    // 立即購買：只結帳這項商品。
    buyButton.addEventListener("member-action", () => {
        setCartSelected("all", false);
        addToCart(product.product_id, clamp(quantity.value));
        location.assign("checkout.html");
    });
}

// ───────────────────────── 購物車 ─────────────────────────

function cartItem(item) {
    const name = esc(item.product_name);
    return `
        <article class="cart-item" data-id="${item.product_id}">
            <div class="cart-product">
                <input type="checkbox" class="cart-checkbox" aria-label="選擇${name}" ${item.selected ? "checked" : ""}>
                <div class="cart-item-image product-${colorOf(item.product_id)}">${esc(initials(item.product_name))}${coverImage(item.image_url, item.product_name)}</div>
                <div class="cart-item-info">
                    <span class="product-tag">${item.enough_stock ? esc(stockText(item)) : `庫存不足，剩 ${item.stock_quantity} 件`}</span>
                    <h3>${name}</h3>
                </div>
            </div>
            <span class="cart-unit-price">${money(item.product_price)}</span>
            <div class="quantity-control">
                <button type="button" data-step="-1" aria-label="減少${name}數量">−</button>
                <input type="number" aria-label="${name}數量" min="1" max="${Math.min(item.stock_quantity, 99)}" value="${item.quantity}">
                <button type="button" data-step="1" aria-label="增加${name}數量">+</button>
            </div>
            <strong class="cart-item-price">${money(item.subtotal)}</strong>
            <button type="button" class="cart-remove-btn" aria-label="移除${name}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M5 6l1 15h12l1-15"/><path d="M10 10v7"/><path d="M14 10v7"/>
                </svg>
            </button>
        </article>`;
}

async function initCart(list) {
    const heading = document.querySelector(".cart-heading p");
    const checkAll = document.querySelectorAll(".cart-check-all");
    const selectedCount = document.querySelector(".cart-selected-count");
    const selectedTotal = document.querySelector(".cart-checkout-total");
    const show = messageBox(list);

    let request = 0;
    async function render() {
        const current = ++request;
        show.loading(list.children.length ? "正在更新購物車…" : "正在載入購物車…");
        try {
            const cart = await getCartDetails("home");
            if (current !== request) return;
            list.innerHTML = cart.items.map(cartItem).join("");
            const chosen = cart.items.filter(item => item.selected);
            heading.textContent = `購物車中共有 ${cart.items.length} 項商品`;
            selectedCount.textContent = `已選購 ${chosen.reduce((sum, item) => sum + item.quantity, 0)} 件商品`;
            selectedTotal.textContent = money(chosen.reduce((sum, item) => sum + item.subtotal, 0));
            for (const box of checkAll) {
                box.checked = cart.items.length > 0 && chosen.length === cart.items.length;
                box.indeterminate = chosen.length > 0 && chosen.length < cart.items.length;
            }
            show(cart.items.length ? "" : "購物車是空的，去桌遊商城逛逛吧！");
        } catch (error) {
            if (current === request) readError(show, error, render);
        }
    }

    list.addEventListener("click", event => {
        const item = event.target.closest(".cart-item");
        if (!item) return;
        const id = Number(item.dataset.id);
        const input = item.querySelector('input[type="number"]');
        const step = event.target.closest("[data-step]");
        if (step) {
            const next = Number(input.value) + Number(step.dataset.step);
            if (next >= 1 && next <= Number(input.max)) {
                setCartQuantity(id, next);
                render();
            }
        } else if (event.target.closest(".cart-remove-btn")) {
            removeFromCart(id);
            render();
        }
    });
    list.addEventListener("change", event => {
        const item = event.target.closest(".cart-item");
        if (!item) return;
        const id = Number(item.dataset.id);
        if (event.target.matches(".cart-checkbox")) {
            setCartSelected(id, event.target.checked);
        } else if (event.target.matches('input[type="number"]')) {
            const max = Number(event.target.max) || 99;
            setCartQuantity(id, Math.max(1, Math.min(max, Number.parseInt(event.target.value, 10) || 1)));
        }
        render();
    });
    for (const box of checkAll) {
        box.addEventListener("change", () => {
            setCartSelected("all", box.checked);
            render();
        });
    }
    window.addEventListener("pageshow", event => event.persisted && render());
    list.innerHTML = "";
    heading.textContent = "";
    render();
}

// ───────────────────────── 結帳 ─────────────────────────

function checkoutProducts(items) {
    return items.map(item => `
        <article class="checkout-product">
            <div class="checkout-product-image product-${colorOf(item.product_id)}">${esc(initials(item.product_name))}${coverImage(item.image_url, item.product_name)}</div>
            <div class="checkout-product-info">
                <h3>${esc(item.product_name)}</h3>
                <p>數量：${item.quantity}</p>
            </div>
            <strong class="checkout-product-price">${money(item.subtotal ?? item.unit_price * item.quantity)}</strong>
        </article>`).join("");
}

async function initCheckout(form) {
    const submit = form.querySelector('button[type="submit"]');
    const show = messageBox(submit);
    const topShow = messageBox(form.querySelector(".checkout-panel"), { prepend: true });
    const address = [form.elements.postcode, form.elements.shipping_address];
    const delivery = () => form.elements.delivery_method.value || "home";

    function syncDelivery() {
        for (const field of address) field.required = delivery() === "home";
    }
    form.addEventListener("change", event => {
        if (event.target.name === "delivery_method") syncDelivery();
    });
    syncDelivery();

    submit.disabled = true;
    form.querySelector(".checkout-product-list").replaceChildren();
    topShow.loading("正在載入結帳商品…");
    let cart;
    try {
        cart = await getCartDetails("home", { selectedOnly: true });
    } catch (error) {
        readError(topShow, error);
        return;
    }
    form.querySelector(".checkout-panel h2").textContent = `購買商品（${cart.items.length}）`;
    form.querySelector(".checkout-product-list").innerHTML = checkoutProducts(cart.items);
    const values = form.querySelectorAll(".checkout-summary-row dd");
    values[0].textContent = `${cart.count} 件`;
    values[1].textContent = money(cart.subtotal);
    const total = form.querySelector(".checkout-total");
    total.querySelector(".checkout-home-value").textContent = money(cart.items.length ? cart.subtotal + SHIPPING_FEES.home : 0);
    total.querySelector(".checkout-store-value").textContent = money(cart.subtotal + SHIPPING_FEES.store);
    topShow("");
    const short = cart.items.find(item => !item.enough_stock);
    submit.disabled = !cart.items.length || Boolean(short);
    if (!cart.items.length) {
        topShow("沒有要結帳的商品，請先到購物車勾選商品。", true);
    } else if (short) {
        topShow(`「${short.product_name}」庫存不足，目前剩 ${short.stock_quantity} 件，請回購物車調整數量。`, true);
    }

    // 登入會員時帶入聯絡資料。
    import("./member-access.js").then(({ getCurrentMember }) => getCurrentMember()).then(member => {
        if (!member) return;
        const fill = (name, value) => {
            const field = form.elements[name];
            if (field && !field.value && value) field.value = value;
        };
        fill("customer_name", member.name);
        fill("customer_phone", member.phone);
        fill("customer_email", member.email);
        fill("postcode", member.postal_code);
        fill("shipping_address", member.address);
    }).catch(() => {});

    let sending = false;
    form.addEventListener("member-action", async () => {
        if (sending || submit.disabled) return;
        syncDelivery();
        if (!form.reportValidity()) return;
        sending = true;
        submit.disabled = true;
        show.loading("正在建立訂單…");
        try {
            const home = delivery() === "home";
            const field = name => form.elements[name]?.value.trim() ?? "";
            const order = await checkout({
                deliveryMethod: delivery(),
                paymentMethod: form.elements.payment_method.value,
                recipient: {
                    name: field("customer_name"),
                    phone: field("customer_phone"),
                    email: field("customer_email"),
                    postalCode: home ? field("postcode") : undefined,
                    address: home ? field("shipping_address") : undefined,
                    note: field("order_note")
                }
            });
            const next = new URLSearchParams({
                order: order.transaction_id,
                delivery: delivery(),
                payment: form.elements.payment_method.value
            });
            location.assign("success.html?" + next);
        } catch (error) {
            show(error.message, true);
            if (error.status === 401) promptLogin("確認訂單");
            submit.disabled = false;
            sending = false;
        }
    });
}

// ───────────────────────── 購買成功 ─────────────────────────

async function initSuccess(box) {
    const id = Number(params.get("order"));
    const details = box.querySelector(".order-details");
    const number = box.querySelector(".order-number");
    const show = messageBox(details);
    details.querySelector(".checkout-product-list").innerHTML = "";
    show.loading("正在載入訂單…");

    try {
        if (!Number.isSafeInteger(id) || id < 1) return show("找不到這筆訂單，請到「我的訂單」查看。", true);
        const order = await getOrder(id);
        if (order.order_status === "cancelled") return show("這筆訂單已取消，請到「我的訂單」查看。", true);
        const deliveryMethod = order.delivery_method;
        const payment = order.payment_method === "transfer"
            ? "銀行轉帳" : deliveryMethod === "store" ? "門市付款" : "貨到付款";
        const subtotal = order.items.reduce((sum, item) => sum + item.subtotal, 0);
        number.querySelector("strong").textContent = order.code;
        details.querySelector("h2").textContent = `購買商品（${order.items.length}）`;
        details.querySelector(".checkout-product-list").innerHTML = checkoutProducts(order.items);
        const values = details.querySelectorAll(".checkout-summary-row dd");
        values[0].textContent = DELIVERY_TEXT[deliveryMethod];
        values[1].textContent = payment;
        values[2].textContent = money(subtotal);
        values[3].textContent = money(order.shipping_fee);
        details.querySelector(".order-total strong").textContent = money(order.total_amount);
        if (deliveryMethod === "store") {
            box.querySelector(".order-notice p").textContent = "請保留訂單編號，收到取貨通知後前往門市取貨並付款。";
        }
        box.querySelectorAll("[data-result]").forEach(node => node.hidden = false);
        show("");
    } catch (error) {
        readError(show, error);
    }
}

// 由各頁訊息區接手首次載入提示。
document.querySelector("[data-initial-loading]")?.remove();

// ───────────────────────── 依頁面啟動 ─────────────────────────

const detail = document.querySelector(".product-detail");
const grid = document.querySelector(".shop-products .product-grid");
const cartList = document.querySelector(".cart-list");
const checkoutForm = document.querySelector("form.checkout-layout");
const success = document.querySelector(".order-success");

if (detail) initDetail(detail);
else if (grid) initCatalog(grid);
else if (cartList) initCart(cartList);
else if (checkoutForm) initCheckout(checkoutForm);
else if (success) initSuccess(success);
