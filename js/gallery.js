export function setupGallery(modal) {

    // =========================
    // 取得封面輪播元素
    // =========================

    const cover = modal.querySelector(".detail-cover");
    const track = modal.querySelector(".carousel-track");

    // 尚未套用新版相簿的桌遊先跳過
    if (!cover || !track) return;

    const photos = track.querySelectorAll("img");

    const coverPhoto = modal.querySelector(".cover-photo");
    const prevBtn = modal.querySelector(".carousel-prev");
    const nextBtn = modal.querySelector(".carousel-next");
    const dotsContainer = modal.querySelector(".carousel-dots");
    const pauseBtn = modal.querySelector(".carousel-pause");


    // =========================
    // 取得全螢幕相簿元素
    // =========================

    const lightbox = modal.querySelector(".gallery-lightbox");

    if (!lightbox || photos.length === 0) return;
    if (photos.length === 1) {
        modal.querySelectorAll(".carousel-arrow, .carousel-dots, .carousel-pause, .lightbox-arrow")
            .forEach(control => control.style.display = "none");
    }

    const lightboxImage =
        lightbox.querySelector(".lightbox-image");

    const lightboxViewer =
        lightbox.querySelector(".lightbox-viewer");

    const lightboxCounter =
        lightbox.querySelector(".lightbox-counter");

    const lightboxCaption =
        lightbox.querySelector(".lightbox-caption");

    const thumbnailContainer =
        lightbox.querySelector(".lightbox-thumbnails");

    const closeBtn =
        lightbox.querySelector(".gallery-close");

    const lightboxPrev =
        lightbox.querySelector(".lightbox-prev");

    const lightboxNext =
        lightbox.querySelector(".lightbox-next");


    // =========================
    // 基本變數
    // =========================

    let currentIndex = 0;

    let autoplay = null;

    // 自動輪播間隔：4000 毫秒
    const interval = 4000;

    // 尊重使用者減少動態效果的設定
    let isPaused = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    // 儲存圓點與縮圖
    const dots = [];
    const thumbnails = [];


    // =========================
    // 自動建立圓點與縮圖
    // =========================

    photos.forEach((photo, index) => {

        // 建立圓點
        const dot = document.createElement("button");

        dot.type = "button";
        dot.className = "carousel-dot";

        dot.setAttribute(
            "aria-label",
            `切換至第 ${index + 1} 張照片`
        );

        dot.addEventListener("click", () => {

            showPhoto(index);
            startAutoplay();

        });

        dotsContainer.appendChild(dot);
        dots.push(dot);


        // 建立縮圖按鈕
        const thumbnail =
            document.createElement("button");

        thumbnail.type = "button";
        thumbnail.className = "lightbox-thumbnail";

        thumbnail.setAttribute(
            "aria-label",
            `查看第 ${index + 1} 張照片`
        );

        // 建立縮圖圖片
        const image = document.createElement("img");

        image.src = photo.src;
        image.alt = photo.alt;

        thumbnail.appendChild(image);

        thumbnail.addEventListener("click", () => {
            showPhoto(index);
        });

        thumbnailContainer.appendChild(thumbnail);
        thumbnails.push(thumbnail);

    });


    // =========================
    // 顯示指定照片
    // =========================

    function showPhoto(index) {

        // 超過最後一張時回到第一張
        // 小於第一張時回到最後一張
        currentIndex =
            (index + photos.length) % photos.length;


        // 移動封面照片軌道
        track.style.transform =
            `translateX(-${currentIndex * 100}%)`;


        // 更新輪播圓點
        dots.forEach((dot, i) => {

            dot.classList.toggle(
                "active",
                i === currentIndex
            );

            dot.setAttribute(
                "aria-current",
                i === currentIndex ? "true" : "false"
            );

        });


        // 更新全螢幕照片
        lightboxImage.src = photos[currentIndex].src;

        lightboxImage.alt = photos[currentIndex].alt;


        // 更新照片編號
        lightboxCounter.textContent =
            `${currentIndex + 1} / ${photos.length}`;


        // 更新照片說明
        lightboxCaption.textContent =
            photos[currentIndex].alt;


        // 更新縮圖選取狀態
        thumbnails.forEach((thumbnail, i) => {

            thumbnail.classList.toggle(
                "active",
                i === currentIndex
            );

            thumbnail.setAttribute(
                "aria-current",
                i === currentIndex ? "true" : "false"
            );

        });

    }


    // =========================
    // 自動輪播
    // =========================

    function startAutoplay() {

        // 避免重複建立計時器
        stopAutoplay();

        // 暫停時不播放
        if (isPaused) return;

        // 詳情視窗關閉時不播放
        if (!modal.matches(":popover-open")) return;

        // 放大照片時不播放
        if (lightbox.matches(":popover-open")) return;

        // 只有一張照片時不播放
        if (photos.length <= 1) return;

        // 每隔 4 秒切換下一張
        autoplay = setInterval(() => {

            showPhoto(currentIndex + 1);

        }, interval);

    }


    // 停止輪播
    function stopAutoplay() {

        clearInterval(autoplay);
        autoplay = null;

    }


    // 更新暫停按鈕
    function updatePauseButton() {

        pauseBtn.textContent =
            isPaused ? "▶" : "❚❚";

        pauseBtn.setAttribute(
            "aria-label",
            isPaused ? "播放輪播" : "暫停輪播"
        );

    }


    // =========================
    // 封面左右切換
    // =========================

    prevBtn.addEventListener("click", () => {

        showPhoto(currentIndex - 1);
        startAutoplay();

    });

    nextBtn.addEventListener("click", () => {

        showPhoto(currentIndex + 1);
        startAutoplay();

    });


    // =========================
    // 暫停與播放
    // =========================

    pauseBtn.addEventListener("click", () => {

        isPaused = !isPaused;

        updatePauseButton();

        if (isPaused) {

            stopAutoplay();

        } else {

            startAutoplay();

        }

    });


    // =========================
    // 開啟全螢幕相簿
    // =========================

    coverPhoto.addEventListener("click", () => {

        stopAutoplay();

        showPhoto(currentIndex);

        lightbox.showPopover();
        closeBtn.focus();

    });


    // =========================
    // 關閉全螢幕相簿
    // =========================

    closeBtn.addEventListener("click", () => {

        lightbox.hidePopover();

    });


    // =========================
    // 全螢幕相簿左右切換
    // =========================

    lightboxPrev.addEventListener("click", () => {

        showPhoto(currentIndex - 1);

    });

    lightboxNext.addEventListener("click", () => {

        showPhoto(currentIndex + 1);

    });


    // =========================
    // 手機左右滑動
    // =========================

    let touchStartX = 0;
    let touchStartY = 0;
    let validSwipe = false;

    // 手指開始接觸畫面
    lightboxViewer.addEventListener("touchstart", event => {

        validSwipe = event.touches.length === 1;

        if (!validSwipe) return;

        touchStartX = event.touches[0].clientX;
        touchStartY = event.touches[0].clientY;

    }, { passive: true });


    // 多指操作不視為切換照片
    lightboxViewer.addEventListener("touchmove", event => {

        if (event.touches.length !== 1) {
            validSwipe = false;
        }

    }, { passive: true });


    // 手指離開畫面
    lightboxViewer.addEventListener("touchend", event => {

        if (!validSwipe) return;

        validSwipe = false;

        const touchEndX =
            event.changedTouches[0].clientX;

        const touchEndY =
            event.changedTouches[0].clientY;


        // 計算滑動距離
        const distanceX = touchEndX - touchStartX;
        const distanceY = touchEndY - touchStartY;


        // 水平滑動距離必須大於 50px
        // 且水平距離必須大於垂直距離
        if (
            Math.abs(distanceX) > 50 &&
            Math.abs(distanceX) > Math.abs(distanceY)
        ) {

            if (distanceX < 0) {

                // 向左滑：下一張
                showPhoto(currentIndex + 1);

            } else {

                // 向右滑：上一張
                showPhoto(currentIndex - 1);

            }

        }

    }, { passive: true });

    lightboxViewer.addEventListener("touchcancel", () => {
        validSwipe = false;
    });


    // =========================
    // 電腦鍵盤操作
    // =========================

    lightbox.addEventListener("keydown", event => {

        // 只有相簿開啟時才執行
        if (!lightbox.matches(":popover-open")) return;

        if (event.key === "ArrowLeft") {

            event.preventDefault();
            showPhoto(currentIndex - 1);

        }

        if (event.key === "ArrowRight") {

            event.preventDefault();
            showPhoto(currentIndex + 1);

        }

    });


    // =========================
    // 詳情視窗開啟與關閉
    // =========================

    modal.addEventListener("toggle", event => {

        if (event.target !== modal) return;

        if (event.newState === "open") {

            startAutoplay();

        } else {

            stopAutoplay();

        }

    });


    // =========================
    // 全螢幕相簿開啟與關閉
    // =========================

    lightbox.addEventListener("toggle", event => {

        if (event.newState === "open") {

            stopAutoplay();

        } else {

            // 關閉相簿後恢復輪播
            if (modal.matches(":popover-open")) coverPhoto.focus();
            startAutoplay();

        }

    });


    // =========================
    // 初始化
    // =========================

    updatePauseButton();
    showPhoto(0);
    startAutoplay();

}
