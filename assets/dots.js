// ── Dot-field background for yesd3v.github.io ───────────────────────
// A grid of faint dots whose brightness follows slow drifting waves, so
// soft "contour" bands roll across the page. The centre stays quiet so
// text reads cleanly.
//
// Interactive:
//   • load-in    dots appear in a wave from the centre, with a crest of light
//   • cursor     dots near the cursor swell, brighten and lean away (with a
//                little lag, so fast moves leave a soft wake)
//   • drag       holding the button (or a finger) and moving leaves a
//                glowing trail that fades out
//   • click/tap  a sharp ring of light races outward and pushes the dots
//   • scroll     the terrain flows with the page and the field flares briefly
//   • hover      buttons and links get a halo (also for keyboard focus)
//
// Usage: <canvas class="bg-dots" data-variant="home|page"></canvas>
(function () {
    var canvas = document.querySelector(".bg-dots");
    if (!canvas || !canvas.getContext) return;

    var VARIANTS = {
        home: { gap: 17, base: .035, peak: .42, quiet: .65, speed: 1 },
        page: { gap: 18, base: .03, peak: .3, quiet: .55, speed: .6 }
    };
    var cfg = VARIANTS[canvas.dataset.variant] || VARIANTS.page;

    var HOVER_TARGETS = ".btn, .cta, .cta-ghost, .dock-item, .nav-links a, .back, .wordmark, .script-card, .community-card";
    var POINTER_R = 170, MAX_A = .62, LEVELS = 24;
    var RING_SPEED = 640, RING_LIFE = 1.7, TRAIL_LIFE = 1.1;

    var ctx = canvas.getContext("2d");
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var lowPower = window.matchMedia("(pointer: coarse)").matches || window.innerWidth <= 760;
    var minGap = lowPower ? 1000 / 30 : 0;

    var w = 0, h = 0, dots = [], buckets = [], last = 0, start = 0, looping = false;
    var pointer = { x: -1e4, y: -1e4, tx: -1e4, ty: -1e4, power: 0, target: 0, down: false };
    var hover = { el: null, rect: null, power: 0 };
    var ripples = [], trail = [];
    var scroll = { y: window.scrollY, offset: 0, flare: 0 };

    function rand(x, y) {
        var v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
        return v - Math.floor(v);
    }

    function smooth(a, b, v) {
        var t = Math.max(0, Math.min(1, (v - a) / (b - a)));
        return t * t * (3 - 2 * t);
    }

    // Small overshoot so dots "pop" in on load
    function backOut(t) {
        var x = t - 1;
        return 1 + x * x * (2.2 * x + 1.2);
    }

    function layout() {
        var ratio = Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2);
        w = window.innerWidth;
        h = window.innerHeight;
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
        canvas.style.width = w + "px";
        canvas.style.height = h + "px";
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

        var gap = w <= 560 ? cfg.gap - 2 : cfg.gap;
        var cols = Math.ceil(w / gap), rows = Math.ceil(h / gap);
        var cx = w / 2, cy = h * .42, diag = Math.sqrt(cx * cx + cy * cy) || 1;
        dots = [];
        for (var r = 0; r <= rows; r++) {
            for (var c = 0; c <= cols; c++) {
                var x = c * gap + (rand(c, r) - .5) * 2;
                var y = r * gap + (rand(r + 17, c + 5) - .5) * 2;
                var dx = (x - cx) / (w * .5), dy = (y - cy) / (h * .55);
                var edge = smooth(.15, .85, Math.sqrt(dx * dx + dy * dy));
                dots.push({
                    x: x, y: y,
                    u: x / Math.max(w, h), v: y / Math.max(w, h),
                    mask: (1 - cfg.quiet) + edge * cfg.quiet,
                    seed: rand(c + 3, r + 11) * 6.283,
                    reveal: Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) / diag
                });
            }
        }
        wake();
    }

    function field(u, v, t) {
        // Three slow waves layered like elevation, then folded into bands.
        var e = Math.sin(u * 7.0 + t * .23) + Math.sin(v * 8.5 - t * .19 + u * 3.0) +
                Math.sin((u + v) * 5.0 + t * .13);
        var band = Math.abs(Math.sin(e * 1.35));
        return Math.pow(band, 4);
    }

    function distToRect(x, y, r) {
        var dx = Math.max(r.left - x, 0, x - r.right);
        var dy = Math.max(r.top - y, 0, y - r.bottom);
        return Math.sqrt(dx * dx + dy * dy);
    }

    function frame(now) {
        if (!start) start = now;
        if (minGap && last && now - last < minGap - 1) { requestAnimationFrame(frame); return; }
        var dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60;
        var spent = performance.now();
        last = now;

        var t = reduced ? 0 : (now / 1000) * cfg.speed;
        var age = (now - start) / 1000;
        var nowS = now / 1000;
        function ease(rate) { return reduced ? 1 : 1 - Math.pow(1 - rate, dt * 60); }

        pointer.x += (pointer.tx - pointer.x) * ease(.09);
        pointer.y += (pointer.ty - pointer.y) * ease(.09);
        pointer.power += (pointer.target - pointer.power) * ease(.06);
        hover.power += ((hover.el ? 1 : 0) - hover.power) * ease(.1);
        if (hover.el) hover.rect = hover.el.getBoundingClientRect();
        else if (hover.power < .01) hover.rect = null;
        scroll.flare *= Math.pow(.04, dt);

        for (var q = ripples.length - 1; q >= 0; q--) if (nowS - ripples[q].t0 > RING_LIFE) ripples.splice(q, 1);
        for (var z = trail.length - 1; z >= 0; z--) if (nowS - trail[z].t0 > TRAIL_LIFE) trail.splice(z, 1);

        // The terrain is sampled in page space, so it flows as you scroll.
        var sv = scroll.offset / Math.max(w, h);

        for (var b = 0; b < LEVELS; b++) buckets[b] = [];
        for (var i = 0; i < dots.length; i++) {
            var d = dots[i];
            var intro = reduced ? 1 : smooth(0, .35, age * 1.1 - d.reveal * .75);
            if (intro <= 0) continue;

            var x = d.x, y = d.y, glow = 0;
            if (!reduced) {
                x += Math.sin(t * 1.4 + d.seed) * .8;
                y += Math.cos(t * 1.1 + d.seed) * .8;
            }

            var a = cfg.base + (cfg.peak - cfg.base) * field(d.u, d.v + sv, t);
            a += Math.sin(t * .8 + d.seed) * .006;
            a *= d.mask;

            // Scroll flare: the whole field brightens a touch while scrolling
            if (scroll.flare > .01) glow += scroll.flare * .35 * (.4 + .6 * d.mask);

            // Cursor: swell, brighten and lean away
            if (pointer.power > .01) {
                var px = d.x - pointer.x, py = d.y - pointer.y;
                var pd = Math.sqrt(px * px + py * py);
                if (pd < POINTER_R) {
                    var f = (1 - pd / POINTER_R);
                    f = f * f * pointer.power * (pointer.down ? 1.5 : 1);
                    glow += f;
                    var push = f * 9 / (pd || 1);
                    x += px * push; y += py * push;
                }
            }

            // Drag trail: glowing points left behind while the button is held
            for (var m = 0; m < trail.length; m++) {
                var tp = trail[m];
                var tx = d.x - tp.x, ty = d.y - tp.y;
                var td = tx * tx + ty * ty;
                if (td < 4900) {
                    var life = 1 - (nowS - tp.t0) / TRAIL_LIFE;
                    var tf = (1 - Math.sqrt(td) / 70) * life * life;
                    glow += tf * 1.3;
                    var tpush = tf * 4 / (Math.sqrt(td) || 1);
                    x += tx * tpush; y += ty * tpush;
                }
            }

            // Click/tap ring: a soft-edged band racing outward
            for (var p = 0; p < ripples.length; p++) {
                var rp = ripples[p], rage = nowS - rp.t0;
                var rx = d.x - rp.x, ry = d.y - rp.y;
                var rd = Math.sqrt(rx * rx + ry * ry);
                var k = (rd - rage * RING_SPEED) / 36;
                if (k > -3 && k < 3) {
                    var fall = 1 - rage / RING_LIFE;
                    var band = Math.exp(-k * k) * fall * fall;
                    glow += band;
                    var rpush = band * 8 / (rd || 1);
                    x += rx * rpush; y += ry * rpush;
                }
            }

            // Hover / keyboard focus halo
            if (hover.rect && hover.power > .01) {
                var hd = distToRect(d.x, d.y, hover.rect);
                if (hd < 110) glow += (1 - hd / 110) * (1 - hd / 110) * hover.power * 1.2;
            }

            // A crest of light rides the load-in wave
            if (intro < 1) glow += Math.sin(intro * Math.PI) * .5 * d.mask;

            a = Math.min(MAX_A, (a + glow * .3) * intro);
            if (a < .012) continue;
            var rad = (.75 + a * 1.2 + glow * .6) * (.4 + backOut(intro) * .6);
            var lvl = Math.min(LEVELS - 1, Math.floor(a / MAX_A * LEVELS));
            buckets[lvl].push(x, y, rad);
        }

        ctx.clearRect(0, 0, w, h);
        for (var l = 0; l < LEVELS; l++) {
            var list = buckets[l];
            if (!list.length) continue;
            ctx.fillStyle = "rgba(228,228,228," + ((l + .5) / LEVELS * MAX_A).toFixed(3) + ")";
            ctx.beginPath();
            for (var n = 0; n < list.length; n += 3) {
                ctx.moveTo(list[n] + list[n + 2], list[n + 1]);
                ctx.arc(list[n], list[n + 1], list[n + 2], 0, 6.2832);
            }
            ctx.fill();
        }

        // Drop to 30fps on slow machines
        if (!minGap && performance.now() - spent > 12) minGap = 1000 / 30;

        // Keep animating while visible; with reduced motion, only until the
        // cursor glow and hover halo have settled.
        var busy = Math.abs(pointer.target - pointer.power) > .01 ||
                   Math.abs((hover.el ? 1 : 0) - hover.power) > .01;
        looping = !document.hidden && (!reduced || busy);
        if (looping) requestAnimationFrame(frame);
    }

    function wake() {
        if (looping) return;
        looping = true;
        last = 0;
        requestAnimationFrame(frame);
    }

    // ── Input ────────────────────────────────────────────────────────

    var resizeTimer;
    window.addEventListener("resize", function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(layout, 120);
    }, { passive: true });

    window.addEventListener("scroll", function () {
        var y = window.scrollY, delta = y - scroll.y;
        scroll.y = y;
        if (reduced) return;
        scroll.offset += delta * .35;
        scroll.flare = Math.min(1, scroll.flare + Math.abs(delta) / 600);
        wake();
    }, { passive: true });

    window.addEventListener("pointermove", function (e) {
        pointer.tx = e.clientX;
        pointer.ty = e.clientY;
        if (pointer.target === 0 || pointer.x < -1e3) { pointer.x = e.clientX; pointer.y = e.clientY; }
        // Touch only lights the field while the finger is down
        pointer.target = e.pointerType === "mouse" || pointer.down ? 1 : 0;
        if (pointer.down && !reduced) {
            var lastPt = trail[trail.length - 1];
            if (!lastPt || Math.abs(lastPt.x - e.clientX) + Math.abs(lastPt.y - e.clientY) > 14) {
                trail.push({ x: e.clientX, y: e.clientY, t0: performance.now() / 1000 });
                if (trail.length > 60) trail.shift();
            }
        }
        wake();
    }, { passive: true });

    window.addEventListener("pointerdown", function (e) {
        pointer.down = true;
        pointer.tx = pointer.x = e.clientX;
        pointer.ty = pointer.y = e.clientY;
        pointer.target = 1;
        if (!reduced) {
            ripples.push({ x: e.clientX, y: e.clientY, t0: performance.now() / 1000 });
            if (ripples.length > 5) ripples.shift();
        }
        wake();
    }, { passive: true });

    function release(e) {
        pointer.down = false;
        // Touch has no hover: let the glow fade once the finger lifts
        if (!e || e.pointerType !== "mouse") { pointer.target = 0; hover.el = null; }
        wake();
    }
    window.addEventListener("pointerup", release, { passive: true });
    window.addEventListener("pointercancel", release, { passive: true });
    window.addEventListener("blur", function () { pointer.down = false; pointer.target = 0; wake(); });
    document.addEventListener("mouseout", function (e) {
        if (!e.relatedTarget) { pointer.target = 0; wake(); }
    });

    document.addEventListener("pointerover", function (e) {
        if (e.pointerType && e.pointerType !== "mouse") return;
        var el = e.target.closest && e.target.closest(HOVER_TARGETS);
        if (el === hover.el) return;
        hover.el = el || null;
        wake();
    }, { passive: true });

    // Keyboard users get the same halo around the focused control
    document.addEventListener("focusin", function (e) {
        var el = e.target.closest && e.target.closest(HOVER_TARGETS);
        var keyboard = true;
        try { keyboard = e.target.matches(":focus-visible"); } catch (err) { /* older browsers */ }
        if (el && keyboard) { hover.el = el; wake(); }
    });
    document.addEventListener("focusout", function (e) {
        var next = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(HOVER_TARGETS);
        if (!next && hover.el && hover.el.contains(e.target)) { hover.el = null; wake(); }
    });

    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) wake();
    });

    layout();
})();
