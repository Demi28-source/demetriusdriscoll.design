/**********************************************************************
 * CALENDAR WIZARD  (Adobe InDesign ExtendScript / .jsx)
 * -------------------------------------------------------------------
 * Builds the calendar sheets of a comb-bound calendar.
 *   - LANDSCAPE 11 x 8.5 page by default (editable in the dialog)
 *   - One CALENDAR page per month, optional paired full-bleed IMAGE page
 *   - Major US holidays auto-placed, centered at the BOTTOM of each cell
 *   - Independent colors for holidays, Sundays, Saturdays, week numbers,
 *     adjacent-month days, and grid lines -- all CMYK
 *   - Rotated week-of-year numbers on the left edge
 *   - Prev/next month mini-calendars in the header corners
 *   - Default typeface: Minion Pro (graceful fallback if missing)
 *
 * HOLIDAY SOURCE: holidays are COMPUTED from rules (fixed dates,
 * nth-weekday rules, and the Computus algorithm for Easter). They are
 * valid for ANY Gregorian year and require no internet connection --
 * nothing is hardcoded per-year or fetched online. Observed-weekday
 * shifting for weekend federal holidays (e.g. Jul 4 on a Sat ->
 * observed Fri) is OPTIONAL -- see "Weekend federal holidays" on the
 * Holidays tab.
 *
 * MEASUREMENTS: the script does its geometry in points internally but
 * does NOT change your document's ruler units -- it saves and restores
 * app.scriptPreferences.measurementUnit, leaving InDesign's defaults.
 *
 * HOW TO RUN
 *   Window > Utilities > Scripts panel > User folder, drop this file
 *   in, double-click it. No document needs to be open. Re-run anytime.
 **********************************************************************/

#target "indesign"

(function () {

    // =================================================================
    // 1. DEFAULT SETTINGS  (dialog overrides these each run)
    //    All color values are CMYK: [C, M, Y, K], each 0-100.
    // =================================================================
    var DEFAULTS = {
        // --- Date range (single calendar year) ---
        year:            (new Date()).getFullYear(),
        startMonth:      1,     // 1-12
        endMonth:        12,    // 1-12

        // --- Page & bleed (LANDSCAPE), inches ---
        pageWidth:       11,
        pageHeight:      8.5,
        bleed:           0.125,
        margin:          0.5,   // border on all four sides

        // --- Layout ---
        weekStartsOn:    0,     // 0 = Sunday, 1 = Monday
        showWeekNumbers: true,
        rotateWeekNumbers: true,
        weekNumberMode:  "us",  // "us" (Jan 1 = week 1) or "iso"
        showMiniCalendars: true,
        showAdjacentDays:  true,
        forceSixRows:      false,
        generateImagePages: true,
        generateCover:      true,   // extra image page at the very start
        showBorder:         true,   // outer rule at the margin
        borderWeight:       1,      // pt
        borderInset:        0.1,    // in : gap between border line and content
        observedMode:      "marker",  // "none" | "marker" | "shift" (weekend federal holidays)
        dateAlign:         "right",   // "left" | "center" | "right" (date number position)

        // --- Advanced sizing (inches / points) ---
        headerHeight:        1.0,   // in
        weekdayHeaderHeight: 0.28,  // in
        weekNumberColWidth:  0.24,  // in
        miniWidth:           1.20,  // in
        gridStroke:          0.5,   // pt

        // --- Typography ---
        fontFamily:      "Minion Pro",
        titleSize:       26, weekdaySize: 10, dateSize: 11,
        holidaySize:     7,  miniSize: 5.5, weekNumSize: 9,
        // "auto" guesses serif/sans/mono from fontFamily's name (see previewFamilyFor);
        // set to "serif"/"sans"/"mono" to force the preview's stand-in typeface instead.
        // Preview only -- the built document always uses the real fontFamily above.
        previewFontStyle: "auto",

        // --- Colors (CMYK) & weekend toggles ---
        colorSundays:    true,
        colorSaturdays:  false,
        holidayCMYK:  [10, 100, 90, 0],   // red
        sundayCMYK:   [10, 100, 90, 0],   // red
        saturdayCMYK: [0, 0, 0, 100],     // black
        weekNumCMYK:  [10, 100, 90, 0],   // red
        adjacentCMYK: [0, 0, 0, 45],      // gray (other-month days)
        gridCMYK:     [0, 0, 0, 40],      // gray (grid lines)
        holidayShadeCMYK: [0, 0, 0, 15],  // cell shade on a weekend holiday's real date
        borderCMYK:       [0, 0, 0, 100]  // outer border line
    };

    // Holiday catalog. "def" = checked by default in the dialog.
    var HOLIDAY_DEFS = [
        { key: "newYear",      label: "New Year's Day",         def: true,  fed: true },
        { key: "mlk",          label: "M.L. King Jr. Day",      def: true  },
        { key: "valentines",   label: "Valentine's Day",        def: true  },
        { key: "presidents",   label: "Presidents' Day",        def: true  },
        { key: "stpatrick",    label: "St. Patrick's Day",      def: true  },
        { key: "aprilFools",   label: "April Fool's Day",       def: true  },
        { key: "goodFriday",   label: "Good Friday",            def: false },
        { key: "easter",       label: "Easter",                 def: true  },
        { key: "earthDay",     label: "Earth Day",              def: false },
        { key: "cincoDeMayo",  label: "Cinco de Mayo",          def: false },
        { key: "mothers",      label: "Mother's Day",           def: true  },
        { key: "memorial",     label: "Memorial Day",           def: true  },
        { key: "flagDay",      label: "Flag Day",               def: false },
        { key: "juneteenth",   label: "Juneteenth",             def: true,  fed: true },
        { key: "fathers",      label: "Father's Day",           def: true  },
        { key: "independence", label: "Independence Day",       def: true,  fed: true },
        { key: "labor",        label: "Labor Day",              def: true  },
        { key: "indigenous",   label: "Indigenous Peoples' Day", def: false },
        { key: "halloween",    label: "Halloween",              def: true  },
        { key: "election",     label: "Election Day",           def: false },
        { key: "veterans",     label: "Veterans Day",           def: true,  fed: true },
        { key: "thanksgiving", label: "Thanksgiving",           def: true  },
        { key: "christmasEve", label: "Christmas Eve",          def: false },
        { key: "christmas",    label: "Christmas",              def: true,  fed: true },
        { key: "newYearsEve",  label: "New Year's Eve",         def: false }
    ];

    var MONTHS = ["January","February","March","April","May","June",
                  "July","August","September","October","November","December"];
    var WEEKDAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
    var WEEKDAY_LETTERS = ["S","M","T","W","T","F","S"];

    // =================================================================
    // 2. DATE / HOLIDAY MATH  (rule-based, any Gregorian year)
    // =================================================================
    function nthWeekday(y, m0, weekday, n) {
        var first = new Date(y, m0, 1);
        var offset = (weekday - first.getDay() + 7) % 7;
        return new Date(y, m0, 1 + offset + (n - 1) * 7);
    }
    function lastWeekday(y, m0, weekday) {
        var last = new Date(y, m0 + 1, 0);
        var offset = (last.getDay() - weekday + 7) % 7;
        return new Date(y, m0, last.getDate() - offset);
    }
    function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
    function easter(y) {                                // Anonymous Gregorian (Computus)
        var a = y % 19, b = Math.floor(y / 100), c = y % 100;
        var d = Math.floor(b / 4), e = b % 4;
        var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
        var h = (19 * a + b - d - g + 15) % 30;
        var i = Math.floor(c / 4), k = c % 4;
        var l = (32 + 2 * e + 2 * i - h - k) % 7;
        var m = Math.floor((a + 11 * h + 22 * l) / 451);
        var month = Math.floor((h + l - 7 * m + 114) / 31);
        var day = ((h + l - 7 * m + 114) % 31) + 1;
        return new Date(y, month - 1, day);
    }
    function computeHolidayDate(key, y) {
        switch (key) {
            case "newYear":      return new Date(y, 0, 1);
            case "mlk":          return nthWeekday(y, 0, 1, 3);
            case "valentines":   return new Date(y, 1, 14);
            case "presidents":   return nthWeekday(y, 1, 1, 3);
            case "stpatrick":    return new Date(y, 2, 17);
            case "aprilFools":   return new Date(y, 3, 1);
            case "goodFriday":   return addDays(easter(y), -2);
            case "easter":       return easter(y);
            case "earthDay":     return new Date(y, 3, 22);
            case "cincoDeMayo":  return new Date(y, 4, 5);
            case "mothers":      return nthWeekday(y, 4, 0, 2);
            case "memorial":     return lastWeekday(y, 4, 1);
            case "flagDay":      return new Date(y, 5, 14);
            case "juneteenth":   return new Date(y, 5, 19);
            case "fathers":      return nthWeekday(y, 5, 0, 3);
            case "independence": return new Date(y, 6, 4);
            case "labor":        return nthWeekday(y, 8, 1, 1);
            case "indigenous":   return nthWeekday(y, 9, 1, 2);   // 2nd Monday of October
            case "halloween":    return new Date(y, 9, 31);
            case "election":     return addDays(nthWeekday(y, 10, 1, 1), 1);
            case "veterans":     return new Date(y, 10, 11);
            case "thanksgiving": return nthWeekday(y, 10, 4, 4);
            case "christmasEve": return new Date(y, 11, 24);
            case "christmas":    return new Date(y, 11, 25);
            case "newYearsEve":  return new Date(y, 11, 31);
        }
        return null;
    }
    function dateKey(d) { return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate(); }
    function observedDate(d) {
        var dow = d.getDay();
        if (dow === 6) return addDays(d, -1);   // Saturday -> observed Friday
        if (dow === 0) return addDays(d, 1);    // Sunday   -> observed Monday
        return null;                            // weekday, no shift needed
    }

    function buildHolidayMap(s) {
        var labels = {}, shade = {};
        function put(d, label) {
            var k = dateKey(d);
            labels[k] = labels[k] ? (labels[k] + "\r" + label) : label;
        }
        for (var y = s.year - 1; y <= s.year + 1; y++) {
            for (var i = 0; i < HOLIDAY_DEFS.length; i++) {
                var def = HOLIDAY_DEFS[i];
                if (!s.holidays[def.key]) continue;
                var d = computeHolidayDate(def.key, y);
                if (!d) continue;
                // Only federal fixed-date holidays are eligible for observance shifting.
                var obs = (def.fed && s.observedMode !== "none") ? observedDate(d) : null;
                if (obs && s.observedMode === "shift") {
                    put(obs, def.label);                              // label lands only on the weekday
                } else {
                    put(d, def.label);                               // label on the actual date
                    if (obs && s.observedMode === "marker") {
                        shade[dateKey(d)] = true;                     // shade the true (weekend) date
                        put(obs, def.label + " (observed)");         // red marker on the day off
                    }
                }
            }
        }
        return { labels: labels, shade: shade };
    }

    function weeksInMonth(y, m0, weekStartsOn, forceSix) {
        if (forceSix) return 6;
        var first = new Date(y, m0, 1);
        var startOffset = (first.getDay() - weekStartsOn + 7) % 7;
        var days = new Date(y, m0 + 1, 0).getDate();
        return Math.ceil((startOffset + days) / 7);
    }
    function usWeekNumber(rowStart, weekStartsOn) {
        var y = rowStart.getFullYear();
        var jan1 = new Date(y, 0, 1);
        var week1Start = new Date(y, 0, 1 - ((jan1.getDay() - weekStartsOn + 7) % 7));
        return Math.floor(Math.round((rowStart - week1Start) / 86400000) / 7) + 1;
    }
    function isoWeekNumber(anyDayInWeek) {
        var d = new Date(anyDayInWeek.getFullYear(), anyDayInWeek.getMonth(), anyDayInWeek.getDate());
        var dayNr = (d.getDay() + 6) % 7;
        d.setDate(d.getDate() - dayNr + 3);
        var firstThu = new Date(d.getFullYear(), 0, 4);
        var fNr = (firstThu.getDay() + 6) % 7;
        firstThu.setDate(firstThu.getDate() - fNr + 3);
        return 1 + Math.round((d - firstThu) / (7 * 86400000));
    }
    function weekNumberFor(rowStart, s) {
        return s.weekNumberMode === "iso" ? isoWeekNumber(rowStart) : usWeekNumber(rowStart, s.weekStartsOn);
    }

    // =================================================================
    // 3. SETTINGS DIALOG (ScriptUI)
    // =================================================================
    function clamp(v, lo, hi) { v = Math.round(v); return v < lo ? lo : (v > hi ? hi : v); }

    function listFontFamilies() {
        var fams = [];
        try {
            var arr = app.fonts.everyItem().fontFamily;   // bulk getter, one entry per style
            var seen = {};
            for (var i = 0; i < arr.length; i++) {
                var f = arr[i];
                if (f && !seen[f]) { seen[f] = true; fams.push(f); }
            }
            fams.sort();
        } catch (e) {}
        if (fams.length === 0) fams = ["Minion Pro"];
        return fams;
    }

    function cmykToRgb(a) {
        var C = a[0] / 100, M = a[1] / 100, Y = a[2] / 100, K = a[3] / 100;
        return [(1 - C) * (1 - K), (1 - M) * (1 - K), (1 - Y) * (1 - K)];
    }

    // Scaled-down redraw of one calendar page inside the dialog (ScriptUI graphics).
    function drawPreview(g, W, H, s) {
        var bg = g.newBrush(g.BrushType.SOLID_COLOR, [0.82, 0.82, 0.82]);
        g.newPath(); g.rectPath(0, 0, W, H); g.fillPath(bg);

        var PW = s.pageWidth * 72, PH = s.pageHeight * 72;
        var padPx = 12;
        var scale = Math.min((W - 2 * padPx) / PW, (H - 2 * padPx) / PH);
        if (!(scale > 0)) return;
        var ox = (W - PW * scale) / 2, oy = (H - PH * scale) / 2;
        function X(p) { return ox + p * scale; }
        function Y(p) { return oy + p * scale; }
        function L(v) { return v * scale; }
        // ScriptUI's font engine only reliably renders a handful of OS-level system
        // fonts. It never errors on an unrecognized family (including most real
        // typefaces and anything Adobe-activated like Minion Pro) -- it just silently
        // substitutes a default, so requesting the exact family by name never visibly
        // changes anything. Bucketing by style at least makes different font CHOICES
        // look different in the preview. The built document still uses the real font.
        function previewFamilyFor(name) {
            // Manual override takes priority over the name-sniffing guess below.
            if (s.previewFontStyle === "serif") return "Times New Roman";
            if (s.previewFontStyle === "sans")  return "Arial";
            if (s.previewFontStyle === "mono")  return "Courier New";
            var n = (name || "").toLowerCase();
            var serifWords = ["minion","times","garamond","caslon","georgia","palatino","baskerville",
                "serif","cambria","constantia","electra","goudy","janson","sabon","bookman","century","jenson","adobe"];
            var monoWords  = ["courier","mono","consolas","code","typewriter","menlo"];
            var i;
            for (i = 0; i < monoWords.length; i++)  if (n.indexOf(monoWords[i]) !== -1)  return "Courier New";
            for (i = 0; i < serifWords.length; i++) if (n.indexOf(serifWords[i]) !== -1) return "Times New Roman";
            return "Arial";
        }
        function mkFont(px, bold) {
            var st = bold ? ScriptUI.FontStyle.BOLD : ScriptUI.FontStyle.REGULAR;
            var fam = previewFamilyFor(s.fontFamily);
            try { return ScriptUI.newFont(fam, st, px); } catch (e) {}
            try { return ScriptUI.newFont("Arial", st, px); } catch (e2) {}
            return ScriptUI.newFont("dialog", st, px);
        }
        // Starting size (in ScriptUI px) for fitFont, before shrink-to-fit runs.
        // The small "pad" nudges short/small text up a touch so it doesn't look
        // needlessly tiny after rounding -- but it must be scaled along with
        // everything else, or small text gets a proportionally huge boost
        // compared to large text (e.g. a 7pt holiday label at pad=2 gets ~79%
        // bigger while a 26pt title at pad=6 only gets ~54% bigger), which
        // throws off the whole type hierarchy in the preview.
        function startPx(size, pad) { return Math.max(4, Math.round((size + (pad || 0)) * scale)); }
        function measure(str, fnt) {
            try { var m = g.measureString(str, fnt, 20000); if (m && m.length >= 2 && m[0] > 0) return m; } catch (e) {}
            var szGuess = (fnt && fnt.size) ? fnt.size : 10;
            return [str.length * szGuess * 0.58, szGuess * 1.25];   // heuristic fallback
        }
        // Finds the largest font size that actually fits str inside maxW x maxH,
        // by measuring the real rendered metrics rather than assuming a fixed
        // points-to-pixels ratio (which does not hold reliably across platforms).
        function fitFont(str, maxW, maxH, bold, startPx) {
            var px = Math.max(4, Math.round(startPx));
            var f = mkFont(px, bold), m = measure(str, f);
            var guard = 0;
            while ((m[0] > maxW || m[1] > maxH) && px > 4 && guard < 14) {
                var shrink = Math.min(maxW / Math.max(m[0], 1), maxH / Math.max(m[1], 1), 0.88);
                var next = Math.max(4, Math.floor(px * shrink));
                if (next >= px) next = px - 1;
                px = next;
                f = mkFont(px, bold); m = measure(str, f); guard++;
            }
            var out = str;
            while (m[0] > maxW && out.length > 1) {                 // still too wide at floor -> truncate
                out = out.substr(0, out.length - 2) + "\u2026";
                m = measure(out, f);
            }
            return { font: f, px: px, w: m[0], h: m[1], text: out };
        }
        function drawFit(str, xLeft, xRight, yTop, yBottom, rgb, align, bold, startPx) {
            var maxW = Math.max(2, xRight - xLeft), maxH = Math.max(2, yBottom - yTop);
            var fit = fitFont(String(str), maxW, maxH, bold, startPx);
            var pen = g.newPen(g.PenType.SOLID_COLOR, rgb, 1);
            var x = xLeft;
            if (align === 1) x = xLeft + (maxW - fit.w) / 2; else if (align === 2) x = xRight - fit.w;
            var y = yTop + Math.max(0, (maxH - fit.h) / 2);
            try { g.drawString(fit.text, pen, x, y, fit.font); } catch (e) {}
            return fit;
        }
        function rect(xp, yp, wp, hp, pen, brush) {
            if (brush) { g.newPath(); g.rectPath(xp, yp, wp, hp); g.fillPath(brush); }
            if (pen) { g.newPath(); g.rectPath(xp, yp, wp, hp); g.strokePath(pen); }
        }

        rect(X(0), Y(0), L(PW), L(PH), g.newPen(g.PenType.SOLID_COLOR, [0.55, 0.55, 0.55], 1),
                                       g.newBrush(g.BrushType.SOLID_COLOR, [1, 1, 1]));

        var m = s.margin * 72;
        var cL = m, cT = m, cR = PW - m, cB = PH - m;
        if (s.showBorder) rect(X(cL), Y(cT), L(cR - cL), L(cB - cT),
            g.newPen(g.PenType.SOLID_COLOR, cmykToRgb(s.borderCMYK), Math.max(1, s.borderWeight * scale)), null);

        var pad = s.showBorder ? s.borderInset * 72 : 0;
        var conL = cL + pad, conT = cT + pad, conR = cR - pad, conB = cB - pad;
        var weekdayH = s.weekdayHeaderHeight * 72;
        var wkW = s.showWeekNumbers ? s.weekNumberColWidth * 72 : 0;
        var gridL = conL + wkW, colW = (conR - gridL) / 7;
        var headerH = s.headerHeight * 72;
        if (s.showMiniCalendars) {
            var miniColW = (s.miniWidth * 72) / 7;
            var need = (s.miniSize + 6) + 7 * miniColW + 6;
            if (need > headerH) headerH = need;
        }
        var m0 = s.startMonth - 1, year = s.year;
        var gpen = g.newPen(g.PenType.SOLID_COLOR, cmykToRgb(s.gridCMYK), Math.max(0.5, s.gridStroke * scale));
        var lpen = g.newPen(g.PenType.SOLID_COLOR, [0.7, 0.7, 0.7], 1);

        var titleLeft = conL, titleRight = conR;
        function miniPreview(left, right, mm0) {
            var yy = year, mm = mm0; if (mm < 0) { mm = 11; yy = year - 1; } if (mm > 11) { mm = 0; yy = year + 1; }
            var titleH = s.miniSize + 6;
            drawFit(MONTHS[mm], X(left), X(right), Y(conT), Y(conT + titleH), [0, 0, 0], 1, true, startPx(s.miniSize + 1, 4));
            var cw = (right - left) / 7, rh = cw, rows = weeksInMonth(yy, mm, s.weekStartsOn, false);
            var top = conT + titleH;
            var c, rr;
            for (c = 0; c <= 7; c++) { g.newPath(); g.moveTo(X(left + c * cw), Y(top)); g.lineTo(X(left + c * cw), Y(top + (rows + 1) * rh)); g.strokePath(lpen); }
            for (rr = 0; rr <= rows + 1; rr++) { g.newPath(); g.moveTo(X(left), Y(top + rr * rh)); g.lineTo(X(right), Y(top + rr * rh)); g.strokePath(lpen); }
        }
        if (s.showMiniCalendars) {
            var miniW = s.miniWidth * 72;
            var firstCtr = gridL + colW / 2, lastCtr = conR - colW / 2;
            var pL = firstCtr - miniW / 2, pR = firstCtr + miniW / 2;
            var nL = lastCtr - miniW / 2, nR = lastCtr + miniW / 2;
            if (pL < conL) { pL = conL; pR = conL + miniW; }
            if (nR > conR) { nR = conR; nL = conR - miniW; }
            miniPreview(pL, pR, m0 - 1); miniPreview(nL, nR, m0 + 1);
            titleLeft = pR + 8; titleRight = nL - 8;
        }
        drawFit(MONTHS[m0] + " " + year, X(titleLeft), X(titleRight), Y(conT), Y(conT + headerH), [0, 0, 0], 1, true, startPx(s.titleSize, 6));

        var tableTop = conT + headerH;
        var calRows = weeksInMonth(year, m0, s.weekStartsOn, s.forceSixRows);
        var calRowH = (conB - tableTop - weekdayH - 5) / calRows;
        var c2;
        for (c2 = 0; c2 < 7; c2++) {
            var dow = (s.weekStartsOn + c2) % 7;
            drawFit(WEEKDAYS[dow].substr(0, 3), X(gridL + c2 * colW), X(gridL + (c2 + 1) * colW),
                    Y(tableTop), Y(tableTop + weekdayH), [0, 0, 0], 1, true, startPx(s.weekdaySize, 2));
        }
        var hol = buildHolidayMap(s);
        var shadeBrush = g.newBrush(g.BrushType.SOLID_COLOR, cmykToRgb(s.holidayShadeCMYK));
        var adjRgb = cmykToRgb(s.adjacentCMYK), holRgb = cmykToRgb(s.holidayCMYK);
        var first = new Date(year, m0, 1);
        var startOffset = (first.getDay() - s.weekStartsOn + 7) % 7;
        var gridStart = new Date(year, m0, 1 - startOffset);
        var dateStartPx = startPx(s.dateSize, 2), holStartPx = startPx(s.holidaySize, 2);
        var r, d;
        for (r = 0; r < calRows; r++) {
            for (d = 0; d < 7; d++) {
                var cd = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + r * 7 + d);
                var cx = gridL + d * colW, cy = tableTop + weekdayH + r * calRowH;
                var inMonth = (cd.getMonth() === m0 && cd.getFullYear() === year);
                if (inMonth && hol.shade[dateKey(cd)]) rect(X(cx), Y(cy), L(colW), L(calRowH), null, shadeBrush);
                rect(X(cx), Y(cy), L(colW), L(calRowH), gpen, null);
                var alignN = s.dateAlign === "left" ? 0 : (s.dateAlign === "center" ? 1 : 2);
                var numBoxBottom = cy + calRowH * 0.55;
                if (inMonth) {
                    var col = [0, 0, 0];
                    if (s.colorSundays && cd.getDay() === 0) col = cmykToRgb(s.sundayCMYK);
                    else if (s.colorSaturdays && cd.getDay() === 6) col = cmykToRgb(s.saturdayCMYK);
                    drawFit(cd.getDate(), X(cx + 2), X(cx + colW - 2), Y(cy + 1), Y(numBoxBottom), col, alignN, false, dateStartPx);
                    var hn = hol.labels[dateKey(cd)];
                    if (hn) drawFit(hn.split("\r")[0], X(cx + 2), X(cx + colW - 2), Y(numBoxBottom), Y(cy + calRowH - 1), holRgb, 1, false, holStartPx);
                } else if (s.showAdjacentDays) {
                    drawFit(cd.getDate(), X(cx + 2), X(cx + colW - 2), Y(cy + 1), Y(numBoxBottom), adjRgb, alignN, false, dateStartPx);
                }
            }
            if (s.showWeekNumbers) {
                var rowStart = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + r * 7);
                var wY = tableTop + weekdayH + r * calRowH;
                drawFit(weekNumberFor(rowStart, s), X(conL), X(conL + wkW), Y(wY), Y(wY + calRowH),
                        cmykToRgb(s.weekNumCMYK), 1, false, startPx(s.weekNumSize, 2));
            }
        }
    }

    // =================================================================
    // 3a. SETTINGS PERSISTENCE (remembers the last-used values)
    // =================================================================
    function settingsFile() {
        try {
            var dir = new Folder(Folder.userData.fsName + "/CalendarWizard");
            if (!dir.exists) dir.create();
            return new File(dir.fsName + "/last_settings.json");
        } catch (e) { return null; }
    }
    function toJSONish(v) {
        if (v === null || v === undefined) return "null";
        var t = typeof v;
        if (t === "number") return isFinite(v) ? String(v) : "0";
        if (t === "boolean") return v ? "true" : "false";
        if (t === "string") return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
        if (v instanceof Array) {
            var parts = []; for (var i = 0; i < v.length; i++) parts.push(toJSONish(v[i]));
            return "[" + parts.join(",") + "]";
        }
        if (t === "object") {
            var ps = []; for (var k in v) if (v.hasOwnProperty(k)) ps.push('"' + k + '":' + toJSONish(v[k]));
            return "{" + ps.join(",") + "}";
        }
        return "null";
    }
    function fromJSONish(txt) {
        try { if (typeof JSON !== "undefined" && JSON.parse) return JSON.parse(txt); } catch (e) {}
        try { return eval("(" + txt + ")"); } catch (e2) { return null; }   // local file we wrote ourselves
    }
    function loadSavedSettings() {
        try {
            var f = settingsFile();
            if (!f || !f.exists) return null;
            f.encoding = "UTF-8";
            if (!f.open("r")) return null;
            var txt = f.read(); f.close();
            if (!txt) return null;
            return fromJSONish(txt);
        } catch (e) { return null; }
    }
    function saveSettings(s) {
        try {
            var f = settingsFile();
            if (!f) return;
            f.encoding = "UTF-8";
            if (!f.open("w")) return;
            f.write(toJSONish(s));
            f.close();
        } catch (e) {}
    }

    function showDialog() {
        var saved = loadSavedSettings();
        var EFF = {};
        for (var dk in DEFAULTS) if (DEFAULTS.hasOwnProperty(dk)) EFF[dk] = DEFAULTS[dk];
        if (saved) { for (var sk in saved) if (saved.hasOwnProperty(sk) && sk !== "holidays") EFF[sk] = saved[sk]; }
        var savedHolidays = (saved && saved.holidays) ? saved.holidays : null;

        var w = new Window("dialog", "Calendar Wizard", undefined, { resizeable: true });
        w.orientation = "column"; w.alignChildren = "fill";
        w.minimumSize = [680, 520];
        var tp = w.add("tabbedpanel"); tp.preferredSize = [680, 520]; tp.alignment = ["fill", "fill"]; tp.alignChildren = "fill";

        function row(parent, labelTxt) {
            var g = parent.add("group"); g.orientation = "row"; g.alignChildren = "center";
            if (labelTxt !== undefined) { var st = g.add("statictext", undefined, labelTxt); st.preferredSize.width = 170; }
            return g;
        }
        function edit(g, val, wdt) { var e = g.add("edittext", undefined, String(val)); e.preferredSize.width = wdt || 70; return e; }
        function cmykRow(parent, labelTxt, vals) {
            var g = parent.add("group"); g.orientation = "row";
            var st = g.add("statictext", undefined, labelTxt); st.preferredSize.width = 150;
            var eC = edit(g, vals[0], 36), eM = edit(g, vals[1], 36), eY = edit(g, vals[2], 36), eK = edit(g, vals[3], 36);
            g.add("statictext", undefined, "C  M  Y  K");
            return [eC, eM, eY, eK];
        }

        // ---- Dates ----
        var tDate = tp.add("tab", undefined, "Dates"); tDate.orientation = "column"; tDate.alignChildren = "left"; tDate.margins = 16;
        var eYear = edit(row(tDate, "Calendar year:"), EFF.year);
        var dSM = row(tDate, "Start month:").add("dropdownlist", undefined, MONTHS); dSM.selection = EFF.startMonth - 1;
        var dEM = row(tDate, "End month:").add("dropdownlist", undefined, MONTHS);   dEM.selection = EFF.endMonth - 1;
        tDate.add("statictext", undefined, "One calendar page per month in the range.");

        // ---- Page & Bleed ----
        var tPage = tp.add("tab", undefined, "Page & Bleed"); tPage.orientation = "column"; tPage.alignChildren = "left"; tPage.margins = 16;
        var ePW = edit(row(tPage, "Page width (in):"), EFF.pageWidth);
        var ePH = edit(row(tPage, "Page height (in):"), EFF.pageHeight);
        var eBL = edit(row(tPage, "Bleed (in):"), EFF.bleed);
        var eMG = edit(row(tPage, "Border / margin (in):"), EFF.margin);
        var cImg = tPage.add("checkbox", undefined, "Also create full-bleed image pages (top sheets)"); cImg.value = EFF.generateImagePages;
        var cCov = tPage.add("checkbox", undefined, "Add a cover page at the very start"); cCov.value = EFF.generateCover;
        tPage.add("statictext", undefined, "Default is landscape 11 x 8.5. Ruler units are left at your InDesign default.");

        // ---- Layout ----
        var tLay = tp.add("tab", undefined, "Layout"); tLay.orientation = "column"; tLay.alignChildren = "left"; tLay.margins = 16;
        var dWS = row(tLay, "Week starts on:").add("dropdownlist", undefined, ["Sunday", "Monday"]); dWS.selection = EFF.weekStartsOn === 1 ? 1 : 0;
        var cWk  = tLay.add("checkbox", undefined, "Show week-of-year numbers on left edge"); cWk.value = EFF.showWeekNumbers;
        var cRot = tLay.add("checkbox", undefined, "Rotate week numbers 90\u00B0 (vertical)"); cRot.value = EFF.rotateWeekNumbers;
        var dWM = row(tLay, "Week number style:").add("dropdownlist", undefined, ["US (Jan 1 = week 1)", "ISO 8601"]); dWM.selection = EFF.weekNumberMode === "iso" ? 1 : 0;
        var cMini = tLay.add("checkbox", undefined, "Show prev/next month mini-calendars"); cMini.value = EFF.showMiniCalendars;
        var cAdj  = tLay.add("checkbox", undefined, "Show adjacent-month days (grayed)");   cAdj.value = EFF.showAdjacentDays;
        var cSix  = tLay.add("checkbox", undefined, "Force uniform 6-row grid every month"); cSix.value = EFF.forceSixRows;
        var dDA = row(tLay, "Date number position:").add("dropdownlist", undefined, ["Left", "Center", "Right"]);
        dDA.selection = EFF.dateAlign === "left" ? 0 : (EFF.dateAlign === "center" ? 1 : 2);
        tLay.add("statictext", undefined, "\u2014 Advanced sizes \u2014");
        var cBrd = tLay.add("checkbox", undefined, "Draw outer border at the margin"); cBrd.value = EFF.showBorder;
        var eBW  = edit(row(tLay, "Border weight (pt):"), EFF.borderWeight);
        var ePad = edit(row(tLay, "Inner padding (in):"), EFF.borderInset);
        var eHH = edit(row(tLay, "Header zone height (in):"), EFF.headerHeight);
        var eWH = edit(row(tLay, "Weekday row height (in):"), EFF.weekdayHeaderHeight);
        var eWC = edit(row(tLay, "Week# column width (in):"), EFF.weekNumberColWidth);
        var eMW = edit(row(tLay, "Mini-cal width (in):"), EFF.miniWidth);
        var eGS = edit(row(tLay, "Grid line weight (pt):"), EFF.gridStroke);

        // ---- Type ----
        var tType = tp.add("tab", undefined, "Type"); tType.orientation = "column"; tType.alignChildren = "left"; tType.margins = 16;
        var famList = listFontFamilies();
        var dFF = row(tType, "Font family:").add("dropdownlist", undefined, famList); dFF.preferredSize.width = 200;
        (function () { var fi = 0; for (var i2 = 0; i2 < famList.length; i2++) { if (famList[i2] === EFF.fontFamily) { fi = i2; break; } } dFF.selection = fi; })();
        var pfsItems = ["Auto-detect from name", "Serif", "Sans-serif", "Monospace"];
        var pfsCodes = ["auto", "serif", "sans", "mono"];
        var dPFS = row(tType, "Preview appearance:").add("dropdownlist", undefined, pfsItems); dPFS.preferredSize.width = 200;
        (function () { var pi = 0; for (var i3 = 0; i3 < pfsCodes.length; i3++) { if (pfsCodes[i3] === EFF.previewFontStyle) { pi = i3; break; } } dPFS.selection = pi; })();
        tType.add("statictext", undefined, "ScriptUI can't render your real font in the dialog preview -- this only picks its stand-in.");
        var eTS  = edit(row(tType, "Month title size (pt):"), EFF.titleSize);
        var eWDS = edit(row(tType, "Weekday size (pt):"), EFF.weekdaySize);
        var eDS  = edit(row(tType, "Date number size (pt):"), EFF.dateSize);
        var eHS  = edit(row(tType, "Holiday label size (pt):"), EFF.holidaySize);
        var eMS  = edit(row(tType, "Mini-cal size (pt):"), EFF.miniSize);
        var eWNS = edit(row(tType, "Week number size (pt):"), EFF.weekNumSize);

        // ---- Colors (CMYK) ----
        var tCol = tp.add("tab", undefined, "Colors"); tCol.orientation = "column"; tCol.alignChildren = "left"; tCol.margins = 16;
        tCol.add("statictext", undefined, "All values are CMYK percentages (0-100).");
        var fHol = cmykRow(tCol, "Holiday labels:", EFF.holidayCMYK);
        var gSun = tCol.add("group"); gSun.orientation = "row";
        var cSun = gSun.add("checkbox", undefined, ""); cSun.value = EFF.colorSundays;
        var fSun = (function () {
            var st = gSun.add("statictext", undefined, "Sunday numbers:"); st.preferredSize.width = 132;
            var a = edit(gSun, EFF.sundayCMYK[0], 36), b = edit(gSun, EFF.sundayCMYK[1], 36),
                c = edit(gSun, EFF.sundayCMYK[2], 36), d = edit(gSun, EFF.sundayCMYK[3], 36);
            gSun.add("statictext", undefined, "C  M  Y  K"); return [a, b, c, d];
        })();
        var gSat = tCol.add("group"); gSat.orientation = "row";
        var cSat = gSat.add("checkbox", undefined, ""); cSat.value = EFF.colorSaturdays;
        var fSat = (function () {
            var st = gSat.add("statictext", undefined, "Saturday numbers:"); st.preferredSize.width = 132;
            var a = edit(gSat, EFF.saturdayCMYK[0], 36), b = edit(gSat, EFF.saturdayCMYK[1], 36),
                c = edit(gSat, EFF.saturdayCMYK[2], 36), d = edit(gSat, EFF.saturdayCMYK[3], 36);
            gSat.add("statictext", undefined, "C  M  Y  K"); return [a, b, c, d];
        })();
        tCol.add("statictext", undefined, "(uncheck a box to leave that day's numbers black)");
        var fWkn = cmykRow(tCol, "Week numbers:", EFF.weekNumCMYK);
        var fAdj = cmykRow(tCol, "Adjacent-month days:", EFF.adjacentCMYK);
        var fGrd = cmykRow(tCol, "Grid lines:", EFF.gridCMYK);
        var fShd = cmykRow(tCol, "Weekend holiday shade:", EFF.holidayShadeCMYK);
        var fBrd = cmykRow(tCol, "Outer border:", EFF.borderCMYK);

        // ---- Holidays ----
        var tHol = tp.add("tab", undefined, "Holidays"); tHol.orientation = "column"; tHol.alignChildren = "left"; tHol.margins = 12;
        tHol.add("statictext", undefined, "Include these holidays (printed in the holiday color):");
        var cols = tHol.add("group"); cols.orientation = "row"; cols.alignChildren = "top";
        var colA = cols.add("group"); colA.orientation = "column"; colA.alignChildren = "left";
        var colB = cols.add("group"); colB.orientation = "column"; colB.alignChildren = "left";
        var holBoxes = {};
        for (var i = 0; i < HOLIDAY_DEFS.length; i++) {
            var hd = HOLIDAY_DEFS[i];
            var parent = (i < Math.ceil(HOLIDAY_DEFS.length / 2)) ? colA : colB;
            var cb = parent.add("checkbox", undefined, hd.label);
            cb.value = (savedHolidays && savedHolidays.hasOwnProperty(hd.key)) ? savedHolidays[hd.key] : hd.def;
            holBoxes[hd.key] = cb;
        }
        var gObs = tHol.add("group"); gObs.orientation = "row";
        var stObs = gObs.add("statictext", undefined, "Weekend federal holidays:"); stObs.preferredSize.width = 160;
        var dObs = gObs.add("dropdownlist", undefined, ["Actual date only", "Add \u201C(observed)\u201D marker", "Shift to observed day"]);
        dObs.selection = EFF.observedMode === "none" ? 0 : (EFF.observedMode === "shift" ? 2 : 1);
        tHol.add("statictext", undefined, "Applies only to New Year's, Juneteenth, July 4, Veterans Day, and Christmas.");

        function num(f, d) { var v = parseFloat(f.text); return isNaN(v) ? d : v; }
        function cmyk(arr, def) {
            return [clamp(num(arr[0], def[0]), 0, 100), clamp(num(arr[1], def[1]), 0, 100),
                    clamp(num(arr[2], def[2]), 0, 100), clamp(num(arr[3], def[3]), 0, 100)];
        }
        function collect() {
            var s = {
                year: Math.round(num(eYear, EFF.year)),
                startMonth: dSM.selection.index + 1, endMonth: dEM.selection.index + 1,
                pageWidth: num(ePW, EFF.pageWidth), pageHeight: num(ePH, EFF.pageHeight),
                bleed: num(eBL, EFF.bleed), margin: num(eMG, EFF.margin),
                generateImagePages: cImg.value, generateCover: cCov.value,
                showBorder: cBrd.value, borderWeight: num(eBW, EFF.borderWeight), borderInset: num(ePad, EFF.borderInset),
                weekStartsOn: dWS.selection.index === 1 ? 1 : 0,
                showWeekNumbers: cWk.value, rotateWeekNumbers: cRot.value,
                weekNumberMode: dWM.selection.index === 1 ? "iso" : "us",
                showMiniCalendars: cMini.value, showAdjacentDays: cAdj.value, forceSixRows: cSix.value,
                dateAlign: dDA.selection.index === 0 ? "left" : (dDA.selection.index === 1 ? "center" : "right"),
                observedMode: dObs.selection.index === 0 ? "none" : (dObs.selection.index === 2 ? "shift" : "marker"),
                headerHeight: num(eHH, EFF.headerHeight), weekdayHeaderHeight: num(eWH, EFF.weekdayHeaderHeight),
                weekNumberColWidth: num(eWC, EFF.weekNumberColWidth), miniWidth: num(eMW, EFF.miniWidth),
                gridStroke: num(eGS, EFF.gridStroke),
                fontFamily: (dFF.selection ? dFF.selection.text : EFF.fontFamily),
                previewFontStyle: (dPFS.selection ? pfsCodes[dPFS.selection.index] : EFF.previewFontStyle),
                titleSize: num(eTS, EFF.titleSize), weekdaySize: num(eWDS, EFF.weekdaySize),
                dateSize: num(eDS, EFF.dateSize), holidaySize: num(eHS, EFF.holidaySize),
                miniSize: num(eMS, EFF.miniSize), weekNumSize: num(eWNS, EFF.weekNumSize),
                colorSundays: cSun.value, colorSaturdays: cSat.value,
                holidayCMYK: cmyk(fHol, EFF.holidayCMYK), sundayCMYK: cmyk(fSun, EFF.sundayCMYK),
                saturdayCMYK: cmyk(fSat, EFF.saturdayCMYK), weekNumCMYK: cmyk(fWkn, EFF.weekNumCMYK),
                adjacentCMYK: cmyk(fAdj, EFF.adjacentCMYK), gridCMYK: cmyk(fGrd, EFF.gridCMYK),
                holidayShadeCMYK: cmyk(fShd, EFF.holidayShadeCMYK), borderCMYK: cmyk(fBrd, EFF.borderCMYK),
                holidays: {}
            };
            for (var kk in holBoxes) if (holBoxes.hasOwnProperty(kk)) s.holidays[kk] = holBoxes[kk].value;
            return s;
        }

        // ---- Preview (own tab, full size) ----
        var tPrev = tp.add("tab", undefined, "Preview");
        tPrev.orientation = "column"; tPrev.alignChildren = "fill"; tPrev.margins = 12;
        var previewBar = tPrev.add("group"); previewBar.orientation = "row";
        var upd = previewBar.add("button", undefined, "Update preview");
        previewBar.add("statictext", undefined, "Shows the first month. Layout/colors are exact; type is an approximate serif/sans/mono stand-in (ScriptUI can't render your real font -- the built document will).");
        var preview = tPrev.add("panel"); preview.alignment = ["fill", "fill"];
        preview.onDraw = function () { try { drawPreview(this.graphics, this.size[0], this.size[1], collect()); } catch (e) {} };
        function refresh() {
            // notify() alone does not force a repaint in some InDesign builds; hide/show does.
            try { preview.notify("onDraw"); } catch (e) {}
            try { preview.hide(); preview.show(); } catch (e) {}
        }
        upd.onClick = refresh;
        tp.onChange = refresh;   // catch switching into the Preview tab too

        // Wire every field on every tab to the preview automatically -- walking the
        // tree means nothing can be "forgotten" the way the old hand-picked list was.
        function wireLive(container) {
            if (!container || !container.children) return;
            for (var i = 0; i < container.children.length; i++) {
                var c = container.children[i];
                try {
                    if (c.type === "edittext") { c.onChange = refresh; c.onChanging = refresh; }
                    else if (c.type === "dropdownlist") { c.onChange = refresh; }
                    else if (c.type === "checkbox" || c.type === "radiobutton") { c.onClick = refresh; }
                } catch (e) {}
                if (c.children && c.children.length) wireLive(c);
            }
        }
        wireLive(tp);
        // ScriptUI's "fill" alignment doesn't reliably propagate through a
        // tabbedpanel, so explicitly resize the panel chain by hand.
        function doResize() {
            try {
                var sz = w.size;
                tp.size = [sz[0] - 20, sz[1] - 60];
                var barH = (previewBar.size && previewBar.size[1]) ? previewBar.size[1] : 30;
                preview.size = [tp.size[0] - 30, tp.size[1] - barH - 40];
            } catch (e) {}
            try { w.layout.resize(); } catch (e) {}
            refresh();
        }
        w.onResizing = w.onResize = doResize;

        var btns = w.add("group"); btns.alignment = "right";
        btns.add("button", undefined, "Cancel", { name: "cancel" });
        btns.add("button", undefined, "Build Calendar", { name: "ok" });
        if (w.show() !== 1) return null;

        var s = collect();
        if (s.endMonth < s.startMonth) { alert("End month must be on/after start month."); return null; }
        saveSettings(s);   // remember these values for next time
        return s;
    }

    // =================================================================
    // 4. DOCUMENT / COLOR / STYLE SETUP
    // =================================================================
    function pt(inches) { return inches * 72; }

    function ensureColor(doc, name, cmyk) {
        var c = doc.colors.itemByName(name);
        if (c.isValid) return c;
        return doc.colors.add({ name: name, model: ColorModel.PROCESS, space: ColorSpace.CMYK, colorValue: cmyk });
    }
    function ensureParaStyle(doc, name) {
        var ps = doc.paragraphStyles.itemByName(name);
        if (!ps.isValid) ps = doc.paragraphStyles.add({ name: name });
        return ps;
    }

    function buildStyles(doc, s) {
        var fontOk = app.fonts.itemByName(s.fontFamily).isValid;
        var family = fontOk ? s.fontFamily : (app.fonts.itemByName("Minion Pro").isValid ? "Minion Pro" : app.textDefaults.appliedFont.fontFamily);

        var colHoliday  = ensureColor(doc, "Calendar Holiday",  s.holidayCMYK);
        var colSunday   = ensureColor(doc, "Calendar Sunday",   s.sundayCMYK);
        var colSaturday = ensureColor(doc, "Calendar Saturday", s.saturdayCMYK);
        var colWeekNum  = ensureColor(doc, "Calendar Week No",  s.weekNumCMYK);
        var colAdjacent = ensureColor(doc, "Calendar Adjacent", s.adjacentCMYK);
        var colGrid     = ensureColor(doc, "Calendar Grid",     s.gridCMYK);
        var colShade    = ensureColor(doc, "Calendar Holiday Shade", s.holidayShadeCMYK);
        var colBorder   = ensureColor(doc, "Calendar Border", s.borderCMYK);

        function makePS(name, size, just, colorObj, style) {
            var ps = ensureParaStyle(doc, name);
            ps.appliedFont = family; ps.fontStyle = style || "Regular";
            ps.pointSize = size; ps.justification = just;
            ps.fillColor = colorObj ? colorObj : doc.colors.itemByName("Black");
            ps.leading = size * 1.05;
            return ps;
        }
        var black = doc.colors.itemByName("Black");
        var dateJust = s.dateAlign === "left" ? Justification.LEFT_ALIGN
                     : (s.dateAlign === "center" ? Justification.CENTER_ALIGN : Justification.RIGHT_ALIGN);
        return {
            fontOk: fontOk, family: family,
            title:     makePS("Cal Month Title",   s.titleSize,    Justification.CENTER_ALIGN, black, "Bold"),
            weekday:   makePS("Cal Weekday Header", s.weekdaySize,  Justification.CENTER_ALIGN, black, "Bold"),
            dateNum:   makePS("Cal Date Number",    s.dateSize,     dateJust,  black, "Regular"),
            adjacent:  makePS("Cal Adjacent Day",   s.dateSize,     dateJust,  colAdjacent, "Regular"),
            holiday:   makePS("Cal Holiday",        s.holidaySize,  Justification.CENTER_ALIGN, colHoliday, "Regular"),
            weekNum:   makePS("Cal Week Number",    s.weekNumSize,  Justification.CENTER_ALIGN, colWeekNum, "Regular"),
            miniTitle: makePS("Cal Mini Title",     s.miniSize + 1, Justification.CENTER_ALIGN, black, "Bold"),
            miniHead:  makePS("Cal Mini Header",    s.miniSize,     Justification.CENTER_ALIGN, colAdjacent, "Bold"),
            miniDay:   makePS("Cal Mini Day",       s.miniSize,     Justification.CENTER_ALIGN, black, "Regular"),
            colHoliday: colHoliday, colSunday: colSunday, colSaturday: colSaturday, colGrid: colGrid, colShade: colShade, colBorder: colBorder
        };
    }

    function setupDoc(s) {
        var doc = app.documents.add();
        doc.documentPreferences.facingPages = false;
        doc.documentPreferences.pageWidth  = pt(s.pageWidth);
        doc.documentPreferences.pageHeight = pt(s.pageHeight);
        doc.documentPreferences.documentBleedUniformSize = true;
        doc.documentPreferences.documentBleedTopOffset   = pt(s.bleed);
        return doc;
    }
    function ensurePage(doc, index) { while (doc.pages.length <= index) doc.pages.add(); return doc.pages[index]; }

    function rotateItem(item, degreesCCW) {
        var m = app.transformationMatrices.add({ counterclockwiseRotationAngle: degreesCCW });
        item.transform(CoordinateSpaces.PASTEBOARD_COORDINATES, AnchorPoint.CENTER_ANCHOR, m);
    }
    function makeText(page, bounds, contents, paraStyle, vJust) {
        var tf = page.textFrames.add();
        tf.geometricBounds = bounds;
        tf.textFramePreferences.insetSpacing = [0, 0, 0, 0];
        if (vJust) tf.textFramePreferences.verticalJustification = vJust;
        tf.contents = contents;
        if (paraStyle) for (var p = 0; p < tf.parentStory.paragraphs.length; p++) tf.parentStory.paragraphs[p].appliedParagraphStyle = paraStyle;
        return tf;
    }

    // =================================================================
    // 5. MINI CALENDAR
    // =================================================================
    function drawMiniCalendar(page, bounds, year, m0raw, s, styles) {
        var y = year, mm = m0raw;
        if (mm < 0)  { mm = 11; y = year - 1; }
        if (mm > 11) { mm = 0;  y = year + 1; }
        var top = bounds[0], left = bounds[1], right = bounds[3];
        var titleH = s.miniSize + 6;
        makeText(page, [top, left, top + titleH, right], MONTHS[mm], styles.miniTitle, VerticalJustification.CENTER_ALIGN);

        var rows = weeksInMonth(y, mm, s.weekStartsOn, false);
        var colW = (right - left) / 7;
        var rowH = colW;                              // square cells (matches the original)
        var tableH = (rows + 1) * rowH;

        var tf = page.textFrames.add();
        tf.geometricBounds = [top + titleH, left, top + titleH + tableH + rowH, right]; // slack row for trailing paragraph
        tf.textFramePreferences.insetSpacing = [0, 0, 0, 0];
        var tbl = tf.insertionPoints[0].tables.add({ columnCount: 7, bodyRowCount: rows + 1 });
        for (var c = 0; c < 7; c++) tbl.columns[c].width = colW;
        for (var rh = 0; rh < rows + 1; rh++) tbl.rows[rh].height = rowH;

        var cc = tbl.cells.everyItem();
        cc.leftInset = 0; cc.rightInset = 0; cc.topInset = 0; cc.bottomInset = 0;
        cc.topEdgeStrokeWeight = 0; cc.bottomEdgeStrokeWeight = 0; cc.leftEdgeStrokeWeight = 0; cc.rightEdgeStrokeWeight = 0;
        try { cc.verticalJustification = VerticalJustification.CENTER_ALIGN; } catch (e) {}

        for (var h = 0; h < 7; h++) {
            var dow = (s.weekStartsOn + h) % 7;
            var hc = tbl.rows[0].cells[h];
            hc.contents = WEEKDAY_LETTERS[dow];
            hc.texts[0].paragraphs[0].appliedParagraphStyle = styles.miniHead;
        }
        var first = new Date(y, mm, 1);
        var startOffset = (first.getDay() - s.weekStartsOn + 7) % 7;
        var gridStart = new Date(y, mm, 1 - startOffset);
        for (var r = 0; r < rows; r++) {
            for (var d = 0; d < 7; d++) {
                var colDow = (s.weekStartsOn + d) % 7;
                var cd = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + r * 7 + d);
                var cell = tbl.rows[r + 1].cells[d];
                if (cd.getMonth() === mm && cd.getFullYear() === y) {
                    cell.contents = String(cd.getDate());
                    var mp = cell.texts[0].paragraphs[0];
                    mp.appliedParagraphStyle = styles.miniDay;
                    if (s.colorSundays && colDow === 0)        { try { mp.fillColor = styles.colSunday; }   catch (e) {} }
                    else if (s.colorSaturdays && colDow === 6) { try { mp.fillColor = styles.colSaturday; } catch (e) {} }
                } else cell.contents = "";
            }
        }
        try { tf.parentStory.paragraphs.lastItem().pointSize = 1; } catch (e) {}
    }

    // =================================================================
    // 6. ONE MONTH CALENDAR PAGE
    // =================================================================
    function drawCalendarPage(page, year, m0, s, styles, hol) {
        var m = pt(s.margin);
        var pageW = pt(s.pageWidth), pageH = pt(s.pageHeight);
        var cL = m, cT = m, cR = pageW - m, cB = pageH - m;
        try {
            page.marginPreferences.top = m; page.marginPreferences.left = m;
            page.marginPreferences.bottom = m; page.marginPreferences.right = m;
            page.marginPreferences.columnCount = 1;
        } catch (e) {}

        // outer border rule sitting on the margin, stroke aligned inward
        if (s.showBorder) {
            var bd = page.rectangles.add();
            bd.geometricBounds = [cT, cL, cB, cR];
            try { bd.fillColor = page.parent.swatches.itemByName("None"); } catch (e) {}
            bd.strokeColor = styles.colBorder;
            bd.strokeWeight = s.borderWeight;
            try { bd.strokeAlignment = StrokeAlignment.INSIDE_ALIGNMENT; } catch (e) {}
        }
        // pull all content inside the border line
        var pad = s.showBorder ? pt(s.borderInset) : 0;
        var conL = cL + pad, conT = cT + pad, conR = cR - pad, conB = cB - pad;

        var weekdayH = pt(s.weekdayHeaderHeight);
        var wkW = s.showWeekNumbers ? pt(s.weekNumberColWidth) : 0;
        var gridL = conL + wkW, colW = (conR - gridL) / 7;

        // grow the header zone if needed so square mini-calendars fit
        var headerH = pt(s.headerHeight);
        if (s.showMiniCalendars) {
            var miniColW = pt(s.miniWidth) / 7;
            var neededH = (s.miniSize + 6) + 7 * miniColW + 6;   // title + up to 7 rows + pad
            if (neededH > headerH) headerH = neededH;
        }

        var titleLeft = conL, titleRight = conR;
        if (s.showMiniCalendars) {
            var miniW = pt(s.miniWidth);
            var firstCtr = gridL + colW / 2;                 // center of the Sunday column
            var lastCtr  = conR - colW / 2;                  // center of the Saturday column
            var pL = firstCtr - miniW / 2, pR = firstCtr + miniW / 2;
            var nL = lastCtr - miniW / 2,  nR = lastCtr + miniW / 2;
            if (pL < conL) { pL = conL; pR = conL + miniW; } // keep inside the content area
            if (nR > conR) { nR = conR; nL = conR - miniW; }
            drawMiniCalendar(page, [conT, pL, conT + headerH, pR], year, m0 - 1, s, styles);
            drawMiniCalendar(page, [conT, nL, conT + headerH, nR], year, m0 + 1, s, styles);
            titleLeft = pR + 8; titleRight = nL - 8;
        }
        makeText(page, [conT, titleLeft, conT + headerH, titleRight], MONTHS[m0] + " " + year, styles.title, VerticalJustification.CENTER_ALIGN);

        var tableTop = conT + headerH;
        var calRows = weeksInMonth(year, m0, s.weekStartsOn, s.forceSixRows);
        var tf = page.textFrames.add();
        tf.geometricBounds = [tableTop, gridL, conB, conR];
        tf.textFramePreferences.insetSpacing = [0, 0, 0, 0];
        var tbl = tf.insertionPoints[0].tables.add({ columnCount: 7, bodyRowCount: calRows + 1 });

        for (var c = 0; c < 7; c++) tbl.columns[c].width = colW;
        var availH = conB - tableTop, slack = 5;
        var calRowH = (availH - weekdayH - slack) / calRows;
        tbl.rows[0].height = weekdayH;
        for (var r0 = 1; r0 <= calRows; r0++) tbl.rows[r0].height = calRowH;

        var cc = tbl.cells.everyItem();
        cc.leftInset = 3; cc.rightInset = 3; cc.topInset = 2; cc.bottomInset = 2;
        cc.topEdgeStrokeWeight = s.gridStroke;    cc.topEdgeStrokeColor = styles.colGrid;
        cc.bottomEdgeStrokeWeight = s.gridStroke; cc.bottomEdgeStrokeColor = styles.colGrid;
        cc.leftEdgeStrokeWeight = s.gridStroke;   cc.leftEdgeStrokeColor = styles.colGrid;
        cc.rightEdgeStrokeWeight = s.gridStroke;  cc.rightEdgeStrokeColor = styles.colGrid;

        for (var h = 0; h < 7; h++) {
            var dow = (s.weekStartsOn + h) % 7;
            var hc = tbl.rows[0].cells[h];
            hc.contents = WEEKDAYS[dow];
            hc.texts[0].paragraphs[0].appliedParagraphStyle = styles.weekday;
            try { hc.verticalJustification = VerticalJustification.CENTER_ALIGN; } catch (e) {}
        }

        var first = new Date(year, m0, 1);
        var startOffset = (first.getDay() - s.weekStartsOn + 7) % 7;
        var gridStart = new Date(year, m0, 1 - startOffset);

        for (var r = 0; r < calRows; r++) {
            for (var d = 0; d < 7; d++) {
                var cd = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + r * 7 + d);
                var cell = tbl.rows[r + 1].cells[d];
                var inMonth = (cd.getMonth() === m0 && cd.getFullYear() === year);
                try { cell.verticalJustification = VerticalJustification.TOP_ALIGN; } catch (e) {}

                if (inMonth) {
                    if (hol.shade[dateKey(cd)]) { try { cell.fillColor = styles.colShade; } catch (e) {} }
                    cell.contents = String(cd.getDate());
                    var p0 = cell.texts[0].paragraphs[0];
                    p0.appliedParagraphStyle = styles.dateNum;
                    if (s.colorSundays && cd.getDay() === 0)       { try { p0.fillColor = styles.colSunday; }   catch (e) {} }
                    else if (s.colorSaturdays && cd.getDay() === 6) { try { p0.fillColor = styles.colSaturday; } catch (e) {} }

                    var holName = hol.labels[dateKey(cd)];
                    if (holName) {
                        // separate frame, centered along the BOTTOM of this cell
                        var cellLeft = gridL + d * colW, cellRight = cellLeft + colW;
                        var cellBottom = tableTop + weekdayH + (r + 1) * calRowH;
                        var band = Math.min(calRowH * 0.55, s.holidaySize * 3);
                        var hf = page.textFrames.add();
                        hf.geometricBounds = [cellBottom - band, cellLeft + 2, cellBottom - 1.5, cellRight - 2];
                        hf.textFramePreferences.insetSpacing = [0, 0, 0, 0];
                        hf.textFramePreferences.verticalJustification = VerticalJustification.BOTTOM_ALIGN;
                        hf.contents = holName;
                        for (var pi = 0; pi < hf.parentStory.paragraphs.length; pi++)
                            hf.parentStory.paragraphs[pi].appliedParagraphStyle = styles.holiday;
                    }
                } else if (s.showAdjacentDays) {
                    cell.contents = String(cd.getDate());
                    cell.texts[0].paragraphs[0].appliedParagraphStyle = styles.adjacent;
                } else cell.contents = "";
            }

            if (s.showWeekNumbers) {
                var rowStart = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + r * 7);
                var wn = weekNumberFor(rowStart, s);
                var centerX = conL + wkW / 2, centerY = tableTop + weekdayH + r * calRowH + calRowH / 2;
                var fw = calRowH, fh = wkW;
                var wf = page.textFrames.add();
                wf.geometricBounds = [centerY - fh / 2, centerX - fw / 2, centerY + fh / 2, centerX + fw / 2];
                wf.textFramePreferences.insetSpacing = [0, 0, 0, 0];
                wf.textFramePreferences.verticalJustification = VerticalJustification.CENTER_ALIGN;
                wf.contents = String(wn);
                wf.parentStory.paragraphs[0].appliedParagraphStyle = styles.weekNum;
                if (s.rotateWeekNumbers) rotateItem(wf, 90);
            }
        }
        try { tf.parentStory.paragraphs.lastItem().pointSize = 2; } catch (e) {}
    }

    // =================================================================
    // 7. IMAGE PAGE (optional)
    // =================================================================
    function drawImagePage(page, year, m0, s, styles) {
        var pageW = pt(s.pageWidth), pageH = pt(s.pageHeight), bl = pt(s.bleed);
        var rect = page.rectangles.add();
        rect.geometricBounds = [-bl, -bl, pageH + bl, pageW + bl];
        try { rect.fillColor = ensureColor(page.parent, "Cal Image Placeholder", [0, 0, 0, 10]); rect.strokeWeight = 0; } catch (e) {}
        rect.contentType = ContentType.GRAPHIC_TYPE;
        makeText(page, [pageH / 2 - 24, pt(1), pageH / 2 + 24, pageW - pt(1)],
                 "PLACE " + MONTHS[m0] + " PHOTO HERE\r(image bleeds " + s.bleed + " in)",
                 styles.miniTitle, VerticalJustification.CENTER_ALIGN);
    }

    function drawCoverPage(page, year, s, styles) {
        var pageW = pt(s.pageWidth), pageH = pt(s.pageHeight), bl = pt(s.bleed);
        var rect = page.rectangles.add();
        rect.geometricBounds = [-bl, -bl, pageH + bl, pageW + bl];
        try { rect.fillColor = ensureColor(page.parent, "Cal Image Placeholder", [0, 0, 0, 10]); rect.strokeWeight = 0; } catch (e) {}
        rect.contentType = ContentType.GRAPHIC_TYPE;
        makeText(page, [pageH / 2 - 30, pt(1), pageH / 2 + 30, pageW - pt(1)],
                 "COVER \u2014 place cover art here\r" + year + " Calendar\r(image bleeds " + s.bleed + " in)",
                 styles.title, VerticalJustification.CENTER_ALIGN);
    }

    // =================================================================
    // 8. MAIN
    // =================================================================
    var s = showDialog();
    if (!s) return;

    var savedUnit = app.scriptPreferences.measurementUnit;   // leave InDesign's ruler units alone
    var savedRedraw = app.scriptPreferences.enableRedraw;
    try {
        app.scriptPreferences.measurementUnit = MeasurementUnits.POINTS;
        app.scriptPreferences.enableRedraw = false;

        var doc = setupDoc(s);
        var styles = buildStyles(doc, s);
        var hol = buildHolidayMap(s);

        var pageIndex = 0;
        if (s.generateCover) { drawCoverPage(ensurePage(doc, pageIndex), s.year, s, styles); pageIndex++; }
        for (var mo = s.startMonth - 1; mo <= s.endMonth - 1; mo++) {
            if (s.generateImagePages) { drawImagePage(ensurePage(doc, pageIndex), s.year, mo, s, styles); pageIndex++; }
            drawCalendarPage(ensurePage(doc, pageIndex), s.year, mo, s, styles, hol); pageIndex++;
        }

        var msg = "Calendar built: " + MONTHS[s.startMonth - 1] + "\u2013" + MONTHS[s.endMonth - 1] + " " + s.year + ".";
        if (!styles.fontOk) msg += "\n\nNote: \"" + s.fontFamily + "\" was not found, so a substitute is in use. " +
            "Install the font and InDesign will apply it automatically.";
        alert(msg);
    } finally {
        app.scriptPreferences.measurementUnit = savedUnit;   // restore
        app.scriptPreferences.enableRedraw = savedRedraw;
    }

})();
