// Proportional Leading.jsx
// Sets leading to a percentage of each character's own type size.
// Works on: selected text, a cursor in a paragraph, text frames, groups,
// tables / cells, or whole stories. Mixed type sizes are handled run by run.
// Everything the script changes can be undone with a single Undo.

#target indesign

(function () {
    var SCRIPT_NAME = "Proportional Leading";
    var SETTINGS_FILE = File(Folder.userData + "/ProportionalLeading_settings.txt");
    var ROUND_LABELS = ["No rounding", "0.1 pt", "0.25 pt", "0.5 pt", "1 pt"];
    var ROUND_STEPS = [0, 0.1, 0.25, 0.5, 1];
    var PRESETS = [120, 125, 130, 135, 140, 150];

    if (app.documents.length === 0) {
        alert("Open a document and select some text or a text frame first.", SCRIPT_NAME);
        return;
    }
    if (!app.selection || app.selection.length === 0) {
        alert("Select some text, a text frame, or click inside a paragraph first.", SCRIPT_NAME);
        return;
    }

    // On a Mac, closing a script window can hand focus to another app.
    // This pulls InDesign back to the front.
    function bringInDesignForward() {
        try { app.activate(); } catch (e) {}
    }

    // ---------- settings (remember last-used values) ----------
    function loadSettings() {
        var s = { pct: 135, round: 0, whole: false };
        try {
            if (SETTINGS_FILE.exists) {
                SETTINGS_FILE.open("r");
                var parts = SETTINGS_FILE.read().split("|");
                SETTINGS_FILE.close();
                var p = parseFloat(parts[0]);
                var r = parseInt(parts[1], 10);
                if (!isNaN(p) && p > 0) s.pct = p;
                if (!isNaN(r) && r >= 0 && r < ROUND_STEPS.length) s.round = r;
                s.whole = (parts[2] === "1");
            }
        } catch (e) {}
        return s;
    }

    function saveSettings(s) {
        try {
            SETTINGS_FILE.open("w");
            SETTINGS_FILE.write(s.pct + "|" + s.round + "|" + (s.whole ? "1" : "0"));
            SETTINGS_FILE.close();
        } catch (e) {}
    }

    function parsePercent(str) {
        str = String(str).replace(/%/g, "").replace(",", ".").replace(/^\s+|\s+$/g, "");
        var n = parseFloat(str);
        return (isNaN(n) || n <= 0 || n > 1000) ? null : n;
    }

    // ---------- dialog ----------
    var settings = loadSettings();

    var w = new Window("dialog", SCRIPT_NAME);
    w.orientation = "column";
    w.alignChildren = ["fill", "top"];

    var row1 = w.add("group");
    row1.add("statictext", undefined, "Leading:");
    var pctField = row1.add("edittext", undefined, String(settings.pct));
    pctField.characters = 6;
    row1.add("statictext", undefined, "% of type size");

    var presetPanel = w.add("panel", undefined, "Quick picks");
    presetPanel.orientation = "row";
    for (var i = 0; i < PRESETS.length; i++) {
        (function (val) {
            var b = presetPanel.add("button", undefined, val + "%");
            b.preferredSize = [52, 24];
            b.onClick = function () { pctField.text = String(val); pctField.active = true; };
        })(PRESETS[i]);
    }

    var row3 = w.add("group");
    row3.add("statictext", undefined, "Round leading to:");
    var roundList = row3.add("dropdownlist", undefined, ROUND_LABELS);
    roundList.selection = settings.round;

    var wholeBox = w.add("checkbox", undefined, "Apply to the whole story (all linked frames)");
    wholeBox.value = settings.whole;

    var btns = w.add("group");
    btns.alignment = "right";
    btns.add("button", undefined, "Cancel", { name: "cancel" });
    var okBtn = btns.add("button", undefined, "Apply", { name: "ok" });

    okBtn.onClick = function () {
        if (parsePercent(pctField.text) === null) {
            alert("Please enter a number between 1 and 1000 (for example 135).", SCRIPT_NAME);
            pctField.active = true;
            return;
        }
        w.close(1);
    };

    pctField.active = true;
    var result = w.show();
    bringInDesignForward();
    if (result !== 1) return;

    settings.pct = parsePercent(pctField.text);
    settings.round = roundList.selection ? roundList.selection.index : 0;
    settings.whole = wholeBox.value;
    saveSettings(settings);

    var factor = settings.pct / 100;
    var step = ROUND_STEPS[settings.round];

    // ---------- collect what to change ----------
    var targets = [];
    var seenStories = {};

    function addStory(story) {
        var id = story.id;
        if (seenStories[id]) return;
        seenStories[id] = true;
        targets.push(story.texts[0]);
    }

    function addCells(cellsOwner) {
        var cells = cellsOwner.cells.everyItem().getElements();
        for (var c = 0; c < cells.length; c++) targets.push(cells[c].texts[0]);
    }

    function collect(item) {
        var type = item.constructor.name;
        switch (type) {
            case "InsertionPoint":
                if (settings.whole && item.parent.constructor.name === "Story") addStory(item.parentStory);
                else targets.push(item.paragraphs[0]);
                break;
            case "Character": case "Word": case "Line": case "Paragraph":
            case "TextColumn": case "Text": case "TextStyleRange":
                if (settings.whole && item.parent.constructor.name === "Story") addStory(item.parentStory);
                else targets.push(item);
                break;
            case "TextFrame": case "TextPath":
                if (settings.whole) addStory(item.parentStory);
                else targets.push(item.texts[0]);
                break;
            case "Story":
                addStory(item);
                break;
            case "Cell": case "Table":
                addCells(item);
                break;
            default:
                // Groups and other containers: dig out any text frames inside.
                try {
                    var all = item.allPageItems;
                    for (var k = 0; k < all.length; k++) {
                        if (all[k].constructor.name === "TextFrame") collect(all[k]);
                    }
                } catch (e) {}
                try {
                    var paths = item.textPaths;
                    for (var t = 0; t < paths.length; t++) collect(paths[t]);
                } catch (e2) {}
        }
    }

    // ---------- apply ----------
    var changedRuns = 0;

    function leadingFor(size) {
        var v = size * factor;
        if (step > 0) v = Math.round(v / step) * step;
        v = Math.round(v * 1000) / 1000;
        if (v < 0.1) v = 0.1;
        if (v > 5000) v = 5000;
        return v;
    }

    function applyTo(text) {
        if (!text || !text.isValid) return;
        var len = text.characters.length;
        if (len > 0) {
            // Read all type sizes in one go, then set leading on each run of same-size characters.
            var sizes = text.characters.everyItem().pointSize;
            if (!(sizes instanceof Array)) sizes = [sizes];
            var start = 0;
            for (var i = 1; i <= sizes.length; i++) {
                if (i === sizes.length || sizes[i] !== sizes[start]) {
                    var range = (i - 1 === start)
                        ? text.characters.item(start)
                        : text.characters.itemByRange(text.characters.item(start), text.characters.item(i - 1));
                    range.leading = leadingFor(sizes[start]);
                    changedRuns++;
                    start = i;
                }
            }
        }
        // Tables inside the text keep their own text, so handle their cells too.
        try {
            var tables = text.tables.everyItem().getElements();
            for (var t = 0; t < tables.length; t++) {
                var cells = tables[t].cells.everyItem().getElements();
                for (var c = 0; c < cells.length; c++) applyTo(cells[c].texts[0]);
            }
        } catch (e) {}
    }

    function main() {
        var sel = app.selection;
        for (var s = 0; s < sel.length; s++) collect(sel[s]);
        for (var t = 0; t < targets.length; t++) applyTo(targets[t]);
    }

    app.doScript(main, ScriptLanguage.JAVASCRIPT, undefined, UndoModes.ENTIRE_SCRIPT, SCRIPT_NAME + " " + settings.pct + "%");

    bringInDesignForward();

    if (changedRuns === 0) {
        alert("No text was found in the selection.", SCRIPT_NAME);
    }
})();
