// Runs AFTER gallery.user.js. Starts gallery mode, applies mobile CSS, adds app hooks.
(function () {
    if (window.__rgStarted) return;
    window.__rgStarted = true;
    const cfg = window.__RG_CFG || {};

    const css = document.createElement('style');
    css.textContent = `
        #gallery-launcher, #btn-toggle-gallery, #btn-all, #btn-images, #btn-videos, #btn-options { display: none !important; }
        #gallery-container { padding: 10px !important; }
        /* Only Sort is left in the top bar (media filter lives in app Settings) */
        #gallery-controls { position: static !important; transform: none !important; display: flex !important;
            justify-content: space-between !important; align-items: center !important; margin: 0 0 8px 0 !important; padding: 0 !important;
            background: transparent !important; box-shadow: none !important; }
        .gallery-select-wrap { padding: 0 10px !important; font-size: 13px !important; }
        .gallery-select-wrap select { min-height: 34px !important; font-size: 13px !important; }
        #gallery-controls button { padding: 8px 10px !important; font-size: 13px !important; }
        #gallery-grid { margin-top: 0 !important; }
        #gallery-options-panel { margin: 0 auto 10px !important; }
        #fullscreen-close { top: 12px !important; right: 12px !important;
            font-size: 28px !important; padding: 6px 14px !important; }
        /* Fullscreen layout, top to bottom: subreddit + X, title (max 3 lines), media with its own
           controls, then a clear strip for the app's orange button. Nothing overlaps the media. */
        #fullscreen-title { opacity: 0.9 !important; pointer-events: auto !important;
            top: 64px !important; bottom: auto !important; left: 12px !important; right: 12px !important;
            transform: none !important; max-width: none !important; text-align: left !important;
            font-size: 14px !important; line-height: 1.35 !important; padding: 8px 12px !important;
            display: -webkit-box !important; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden !important; }
        #gallery-container { padding-bottom: 96px !important; }
        #fullscreen-content { position: fixed !important; top: 140px !important; bottom: 96px !important;
            left: 0 !important; right: 0 !important; width: 100vw !important; max-width: 100vw !important;
            height: auto !important; max-height: none !important; }
        #rg-feed-name { color: #FF5700; font: 700 20px/1.2 sans-serif; padding: 0 4px;
            overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 1; }
        #rg-fs-sub { display: none; position: fixed; top: 18px; left: 12px; z-index: 2147483648;
            max-width: calc(100vw - 110px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
            background: rgba(0,0,0,0.65); color: #FF5700; font: 700 16px/1.2 sans-serif;
            padding: 8px 12px; border-radius: 6px; text-decoration: none; }
        /* Fullscreen: don't blur/paint the (ever-growing) grid behind the viewer; keep its scroll position */
        body.gallery-fullscreen-open #gallery-container { filter: none !important; opacity: 1 !important;
            visibility: hidden !important; }
        #rg-status { display: none; position: fixed; top: 152px; left: 50%; transform: translateX(-50%);
            z-index: 2147483648; background: rgba(0,0,0,0.75); color: #E8E8E8; font: 600 14px/1 sans-serif;
            padding: 9px 14px 9px 34px; border-radius: 999px; white-space: nowrap; pointer-events: none; }
        #rg-status::before { content: ''; position: absolute; left: 12px; top: 50%; width: 12px; height: 12px;
            margin-top: -8px; border: 2px solid #FF5700; border-right-color: transparent; border-radius: 50%;
            animation: rg-spin 0.8s linear infinite; }
        @keyframes rg-spin { to { transform: rotate(360deg); } }
        #rg-resumed { display: flex; align-items: center; justify-content: space-between; gap: 10px;
            margin: 0 0 10px 0; padding: 8px 12px; border-radius: 8px; background: #272729;
            color: #D7DADC; font: 14px/1.3 sans-serif; }
        #rg-resumed button { background: #FF5700; color: #fff; border: none; border-radius: 6px;
            padding: 8px 12px; font: 600 13px sans-serif; }
        #rg-fs-comments { position: fixed; left: 12px; bottom: 28px; z-index: 2147483648;
            background: #272729; color: #E8E8E8; font: 600 15px/1 sans-serif; text-decoration: none;
            padding: 14px 18px; border-radius: 999px; }
        /* Swipe layer over embedded players; bottom strip left open for their controls */
        #fullscreen-content .rg-swipe { position: absolute; left: 0; right: 0; top: 0; bottom: 22%;
            z-index: 5; background: transparent; }
        /* Always fill the viewer: small images/videos scale up, large ones scale down */
        #fullscreen-content img, #fullscreen-content video {
            width: 100% !important; height: 100% !important;
            max-width: 100% !important; max-height: 100% !important; object-fit: contain !important; }
    `;
    document.head.appendChild(css);

    // Feed name, top-left of the bar (Sort stays on the right)
    const controls = document.getElementById('gallery-controls');
    if (controls) {
        const seg = location.pathname.split('/').filter(Boolean);
        let name = 'frontpage';
        if (seg[0] === 'r' && seg[1]) name = seg[1].toLowerCase() === 'all' || seg[1].toLowerCase() === 'popular' ? seg[1] : 'r/' + seg[1];
        else if (seg[0] === 'all' || seg[0] === 'popular') name = seg[0];
        else if ((seg[0] === 'user' || seg[0] === 'u' || seg[0] === 'me') && seg.indexOf('m') > 0) name = 'm/' + seg[seg.indexOf('m') + 1];
        else if ((seg[0] === 'user' || seg[0] === 'u') && seg[1]) name = 'u/' + seg[1];
        const label = document.createElement('div');
        label.id = 'rg-feed-name';
        label.textContent = name;
        controls.insertBefore(label, controls.firstChild);
    }

    // Performance: grid videos only load/play when the script focuses them (play() still works),
    // never in the background. Grid images load lazily.
    const gridEl = document.getElementById('gallery-grid');
    if (gridEl) {
        const tame = el => {
            el.querySelectorAll('video').forEach(v => {
                v.removeAttribute('autoplay');
                v.autoplay = false;
                v.preload = 'none';
                if (document.body.classList.contains('gallery-fullscreen-open')) v.pause();
            });
            el.querySelectorAll('img').forEach(i => { i.loading = 'lazy'; i.decoding = 'async'; });
        };
        new MutationObserver(muts => {
            for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) tame(n);
        }).observe(gridEl, { childList: true });
        tame(gridEl);
    }

    // Media filter from app Settings (click before the launcher so the first load is already filtered).
    if (cfg.media && cfg.media !== 'all') {
        const b = document.getElementById('btn-' + cfg.media);
        if (b) b.click();
    }

    // Auto-enter gallery mode (the script starts with galleryEnabled = false).
    const launcher = document.getElementById('gallery-launcher');
    if (launcher && !document.body.classList.contains('gallery-mode')) launcher.click();

    // ---- Resume position: remember the post you're on (fullscreen or grid) ----
    function savePosFor(rawTitle) {
        if (!window.__rgSavePos) return;
        const items = document.querySelectorAll('#gallery-grid .gallery-item');
        for (const it of items) {
            const tt = it.querySelector('.gallery-item-title');
            if (tt && tt.textContent === rawTitle) { savePosItem(it); return; }
        }
    }
    function savePosItem(it) {
        const prev = it.previousElementSibling;
        const after = prev && prev.dataset.fullname ? prev.dataset.fullname : (window.__rgBaseCursor || null);
        const sortEl = document.getElementById('gallery-sort');
        window.__rgSavePos(after, sortEl ? sortEl.value : 'hot');
    }
    let posTick = 0;
    window.addEventListener('scroll', () => {
        if (document.body.classList.contains('gallery-fullscreen-open')) return;
        const now = Date.now();
        if (now - posTick < 800) return;
        posTick = now;
        for (const it of document.querySelectorAll('#gallery-grid .gallery-item')) {
            if (it.getBoundingClientRect().bottom > 60) { savePosItem(it); break; }
        }
    }, { passive: true });

    // Banner when the feed was resumed
    (function () {
        let tries = 0;
        const iv = setInterval(() => {
            if (++tries > 60) return clearInterval(iv);
            if (!window.__rgResumed) return;
            clearInterval(iv);
            const grid = document.getElementById('gallery-grid');
            if (!grid || document.getElementById('rg-resumed')) return;
            const bar = document.createElement('div');
            bar.id = 'rg-resumed';
            bar.innerHTML = '<span>Resumed where you left off</span><button type="button">Start over</button>';
            bar.querySelector('button').addEventListener('click', () => {
                if (window.__rgSavePos) window.__rgSavePos(null);
                location.reload();
            });
            grid.parentNode.insertBefore(bar, grid);
        }, 250);
    })();

    // Fullscreen: subreddit label top-left (tap to open that subreddit), post age after the title
    const fsTitle = document.getElementById('fullscreen-title');
    const fsViewer = document.getElementById('fullscreen-viewer');
    if (fsTitle && fsViewer) {
        const subLabel = document.createElement('a');
        subLabel.id = 'rg-fs-sub';
        fsViewer.appendChild(subLabel);
        // Comments button, bottom-left (opens the Reddit app via the /comments/ link handler)
        const cBtn = document.createElement('a');
        cBtn.id = 'rg-fs-comments';
        cBtn.textContent = '💬 Comments';
        fsViewer.appendChild(cBtn);
        new MutationObserver(() => {
            const t = fsTitle.textContent;
            const sub = (window.__rgSub || {})[t];
            if (sub) {
                subLabel.textContent = 'r/' + sub;
                subLabel.href = '/r/' + sub;
                subLabel.style.display = 'block';
            } else if (!(window.__rgSub || {})[t.split('  · ')[0]]) {
                subLabel.style.display = 'none';
            }
            if (sub) savePosFor(t);
            if (fsTitle.href && /\/comments\//.test(fsTitle.href)) cBtn.href = fsTitle.href;
            const a = (window.__rgAge || {})[t];
            if (a) fsTitle.textContent = t + '  · ' + a;
        }).observe(fsTitle, { childList: true, characterData: true, subtree: true });
    }

    // When the script falls back to an iframe player, cover it so swipes reach the viewer.
    const fsContent = document.getElementById('fullscreen-content');
    if (fsContent) {
        new MutationObserver(() => {
            if (fsContent.querySelector('iframe') && !fsContent.querySelector('.rg-swipe')) {
                const layer = document.createElement('div');
                layer.className = 'rg-swipe';
                fsContent.appendChild(layer);
            }
        }).observe(fsContent, { childList: true });
    }

    // Comment links use target=_blank, which the app blocks as a popup. Open them in place
    // instead; the app hands any /comments/ URL to the Reddit app.
    document.addEventListener('click', e => {
        const a = e.target.closest && e.target.closest('a[href*="/comments/"]');
        if (!a) return;
        e.preventDefault();
        e.stopPropagation();
        location.href = a.href;
    }, true);

    // Fullscreen loading status: what's loading and how long you've waited
    (function () {
        const v = document.getElementById('fullscreen-viewer');
        const content = document.getElementById('fullscreen-content');
        const loader = document.getElementById('gallery-loader');
        if (!v || !content) return;
        const pill = document.createElement('div');
        pill.id = 'rg-status';
        v.appendChild(pill);
        let lastMedia = null, since = Date.now();
        const atLastPost = () => {
            const items = document.querySelectorAll('#gallery-grid .gallery-item-title');
            const last = items.length && items[items.length - 1].textContent;
            const t = (document.getElementById('fullscreen-title') || {}).textContent || '';
            return !!last && t.split('  · ')[0] === last;
        };
        setInterval(() => {
            if (!v.classList.contains('active')) { pill.style.display = 'none'; lastMedia = null; return; }
            const media = content.querySelector('video, img, iframe');
            if (media !== lastMedia) { lastMedia = media; since = Date.now(); }
            let msg = '';
            if (!media) msg = 'Loading';
            else if (media.tagName === 'IMG') { if (!(media.complete && media.naturalWidth)) msg = 'Loading image'; }
            else if (media.tagName === 'VIDEO') {
                const waitingToStart = media.readyState < 3 && (!media.paused || media.readyState === 0);
                if (waitingToStart && (cfg.autoplay || media.readyState === 0)) {
                    let pct = '';
                    try {
                        if (media.duration > 0 && media.buffered.length)
                            pct = ' ' + Math.min(99, Math.round(media.buffered.end(media.buffered.length - 1) / media.duration * 100)) + '%';
                    } catch (_) { }
                    msg = (media.currentTime > 0 ? 'Buffering' : 'Loading video') + pct;
                }
            }
            if (!msg && loader && loader.style.display === 'block' && /Loading/.test(loader.textContent) && atLastPost())
                msg = 'Loading more posts';
            if (msg) {
                pill.textContent = msg + ' · ' + Math.floor((Date.now() - since) / 1000) + 's';
                pill.style.display = 'block';
            } else {
                pill.style.display = 'none';
            }
        }, 250);
    })();

    const viewer = document.getElementById('fullscreen-viewer');
    const key = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

    // Called by the Android back button. Returns true if it closed the fullscreen viewer.
    window.__rgBack = function () {
        if (viewer && viewer.classList.contains('active')) { key('Escape'); return true; }
        return false;
    };

    if (viewer && cfg.swipe === 'both') {
        let sx = 0, sy = 0;
        viewer.addEventListener('touchstart', e => {
            sx = e.changedTouches[0].screenX; sy = e.changedTouches[0].screenY;
        }, { passive: true });
        viewer.addEventListener('touchend', e => {
            const dx = sx - e.changedTouches[0].screenX;
            const dy = sy - e.changedTouches[0].screenY;
            if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 60) key(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
        }, { passive: true });
    }

    if (viewer && cfg.tapNav) {
        viewer.addEventListener('click', e => {
            if (e.target.closest('a, button, video, iframe')) return;
            const w = window.innerWidth;
            if (e.clientX > w * 0.75) key('ArrowDown');
            else if (e.clientX < w * 0.25) key('ArrowUp');
        });
    }
})();
