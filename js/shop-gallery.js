// 取得商品主照片容器
const mainPhoto = document.querySelector(".product-main-photo");

// 取得商品主照片
const mainImage = document.querySelector("#main-product-image");

// 取得所有商品縮圖
const thumbnails = document.querySelectorAll(".product-thumbnail");

// 取得放大視窗
const zoomLens = document.querySelector(".product-zoom-lens");


// =========================
// 縮圖切換功能
// =========================

thumbnails.forEach(thumbnail => {

    thumbnail.setAttribute(
        "aria-pressed",
        thumbnail.classList.contains("active")
    );

    thumbnail.addEventListener("click", () => {

        // 取得被點擊的縮圖
        const thumbnailImage = thumbnail.querySelector("img");

        // 將主照片換成被點擊的照片
        mainImage.src = thumbnailImage.src;
        mainImage.alt = thumbnailImage.alt;

        // 移除所有縮圖的選取狀態
        thumbnails.forEach(item => {

            item.classList.remove("active");
            item.setAttribute("aria-pressed", "false");

        });

        // 加入目前縮圖的選取狀態
        thumbnail.classList.add("active");
        thumbnail.setAttribute("aria-pressed", "true");

        // 切換照片時先隱藏放大視窗
        zoomLens.classList.remove("active");

    });

});

// =========================
// 滑鼠局部放大功能
// =========================

// 設定放大倍率
const zoomLevel = 2.5;


// 滑鼠在主照片上移動時
mainPhoto.addEventListener("pointermove", event => {

    // 觸控裝置不啟用放大功能
    if (event.pointerType === "touch") {
        return;
    }

    // 確認照片已經載入完成
    if (!mainImage.complete || !mainImage.naturalWidth) {
        return;
    }

    // 取得容器的位置與大小
    const rect = mainPhoto.getBoundingClientRect();

    // 計算滑鼠在容器內的位置
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;


    // =========================
    // 計算照片實際顯示尺寸
    // =========================

    const scale = Math.min(
        rect.width / mainImage.naturalWidth,
        rect.height / mainImage.naturalHeight
    );

    const imageWidth = mainImage.naturalWidth * scale;
    const imageHeight = mainImage.naturalHeight * scale;

    // 計算照片周圍的留白
    const offsetX = (rect.width - imageWidth) / 2;
    const offsetY = (rect.height - imageHeight) / 2;

    // 計算滑鼠相對於照片的位置
    const imageX = mouseX - offsetX;
    const imageY = mouseY - offsetY;


    // 滑鼠位於留白區域時，隱藏放大視窗
    if (
        imageX < 0 ||
        imageY < 0 ||
        imageX > imageWidth ||
        imageY > imageHeight
    ) {
        zoomLens.classList.remove("active");
        return;
    }


    // =========================
    // 顯示放大視窗
    // =========================

    zoomLens.classList.add("active");

    // 取得放大視窗尺寸
    const lensWidth = zoomLens.offsetWidth;
    const lensHeight = zoomLens.offsetHeight;

    // 避免放大視窗超出容器
    const lensX = Math.max(
        0,
        Math.min(
            mouseX - lensWidth / 2,
            rect.width - lensWidth
        )
    );

    const lensY = Math.max(
        0,
        Math.min(
            mouseY - lensHeight / 2,
            rect.height - lensHeight
        )
    );

    // 更新放大視窗的位置
    zoomLens.style.left = `${lensX}px`;
    zoomLens.style.top = `${lensY}px`;


    // =========================
    // 設定放大照片
    // =========================

    const zoomWidth = imageWidth * zoomLevel;
    const zoomHeight = imageHeight * zoomLevel;

    zoomLens.style.backgroundImage =
        `url("${mainImage.currentSrc || mainImage.src}")`;

    zoomLens.style.backgroundSize =
        `${zoomWidth}px ${zoomHeight}px`;


    // 計算放大照片的位置
    const innerWidth = zoomLens.clientWidth;
    const innerHeight = zoomLens.clientHeight;

    const backgroundX = Math.min(
        0,
        Math.max(
            innerWidth - zoomWidth,
            innerWidth / 2 - imageX * zoomLevel
        )
    );

    const backgroundY = Math.min(
        0,
        Math.max(
            innerHeight - zoomHeight,
            innerHeight / 2 - imageY * zoomLevel
        )
    );

    // 更新放大照片的位置
    zoomLens.style.backgroundPosition =
        `${backgroundX}px ${backgroundY}px`;

});


// =========================
// 滑鼠離開時隱藏放大視窗
// =========================

mainPhoto.addEventListener("pointerleave", () => {

    zoomLens.classList.remove("active");

});

mainPhoto.addEventListener("pointercancel", () => {

    zoomLens.classList.remove("active");

});