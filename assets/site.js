// ── Shared scripts for yesd3v.github.io ─────────────────────────────

// Custom scrollbar (native one is hidden in site.css)
(function () {
    var bar   = document.getElementById("custom-scrollbar");
    var thumb = document.getElementById("custom-scrollbar-thumb");
    if (!bar || !thumb) return;

    var scrollingTimer = null;

    function updateThumb() {
        var scrollTop    = window.scrollY || document.documentElement.scrollTop;
        var scrollHeight = document.documentElement.scrollHeight;
        var clientHeight = document.documentElement.clientHeight;
        var trackHeight  = bar.offsetHeight;

        if (scrollHeight <= clientHeight) {
            bar.style.display = "none";
            return;
        }

        bar.style.display = "";

        var thumbHeight = Math.max(28, (clientHeight / scrollHeight) * trackHeight);
        var maxTop      = trackHeight - thumbHeight;
        var thumbTop    = (scrollTop / (scrollHeight - clientHeight)) * maxTop;

        thumb.style.height = thumbHeight + "px";
        thumb.style.top    = thumbTop + "px";
    }

    window.addEventListener("scroll", function () {
        updateThumb();
        bar.classList.add("scrolling");
        clearTimeout(scrollingTimer);
        scrollingTimer = setTimeout(function () {
            bar.classList.remove("scrolling");
        }, 600);
    }, { passive: true });

    window.addEventListener("resize", updateThumb, { passive: true });
    window.addEventListener("load", updateThumb);
    updateThumb();
})();

// Button spotlight: a soft light follows the cursor inside .btn elements
(function () {
    if (!window.matchMedia("(hover: hover)").matches) return;
    document.addEventListener("pointermove", function (e) {
        var btn = e.target.closest && e.target.closest(".btn, .cta, .cta-ghost");
        if (!btn) return;
        var r = btn.getBoundingClientRect();
        btn.style.setProperty("--spot-x", (e.clientX - r.left) + "px");
        btn.style.setProperty("--spot-y", (e.clientY - r.top) + "px");
    }, { passive: true });
})();

// Footer year
(function () {
    var el = document.getElementById("year");
    if (el) el.textContent = new Date().getFullYear();
})();

// Scroll reveal, on every page: blocks rise in as they come into view. Anything already on screen when the page
// opens plays right away. Uses `translate` through the Web Animations API, so hover effects keep working, and
// clears itself afterwards. Skipped when the visitor asked for less motion.
(function () {
    if (!("IntersectionObserver" in window) || !Element.prototype.animate ||
        matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // The Yesify Desktop page has its own .reveal (an `in` class): leave its blocks alone and only add to them.
    var own = !document.querySelector('link[href="/assets/site.css"]');
    var WHAT = (own ? "" : ".reveal, ") + ".section-head, .community-card, .script-card:not(.skeleton), .scripts-status, " +
        ".section-title, .feature, .steps > li, .help, .footer .wrap, footer > .wrap, [data-scroll-reveal]";
    var seen = new WeakSet();

    var io = new IntersectionObserver(function (entries) {
        var n = 0;
        entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            io.unobserve(en.target);
            show(en.target, n++);
        });
    }, { threshold: .08 });

    function show(el, n) {
        el.style.opacity = "";
        var a = el.animate([{ opacity: 0, translate: "0 26px" }, { opacity: 1, translate: "0 0" }],
            { duration: 750, delay: Math.min(n, 6) * 75, easing: "cubic-bezier(.16, 1, .3, 1)", fill: "backwards" });
        if (el.classList.contains("reveal")) { el.style.opacity = "1"; el.style.translate = "none"; }
        a.onfinish = function () { a.cancel(); };
    }

    function watch(root) {
        root.querySelectorAll(WHAT).forEach(function (el) {
            if (seen.has(el)) return;
            // A block inside one that's already revealing moves with it.
            if (!el.classList.contains("reveal") && el.parentElement && el.parentElement.closest(".reveal.panel")) return;
            seen.add(el);
            el.style.animation = "none";
            el.style.opacity = "0";
            io.observe(el);
        });
    }
    watch(document);

    // Scripts load later, from ScriptBlox.
    var grid = document.getElementById("scriptsGrid");
    if (grid) new MutationObserver(function () { watch(grid); }).observe(grid, { childList: true });
})();

// Download counter: sums GitHub release asset downloads matching `match` (from one releases API URL,
// or several) and reveals the #dlChip element once the number is known.
async function loadDownloadCount(apiUrl, match) {
    var chip  = document.getElementById("dlChip");
    var count = document.getElementById("dlCount");
    if (!chip || !count) return;

    try {
        const urls = Array.isArray(apiUrl) ? apiUrl : [apiUrl];
        const pages = await Promise.all(urls.map(async function (url) {
            const res = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
            if (!res.ok) throw new Error();
            return res.json();
        }));
        const releases = pages.flatMap(function (data) { return Array.isArray(data) ? data : [data]; });

        let total = 0;
        for (const rel of releases) {
            for (const asset of (rel.assets || [])) {
                if (match(asset.name)) total += asset.download_count;
            }
        }

        count.textContent = new Intl.NumberFormat("en").format(total);
        chip.hidden = total === 0;
    } catch {
        chip.hidden = true;
    }
}
