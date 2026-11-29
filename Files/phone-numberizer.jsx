// Phone Number GREP Normalizer for InDesign
// Multi-format input + selectable output format
// Save as PhoneNormalizer.jsx and run via the Scripts panel

(function () {

    // ── Output formats ────────────────────────────────────────────
    var outputFormats = [
        { label: "(555) 123-4567",  template: "($1) $2-$3" },
        { label: "555-123-4567",    template: "$1-$2-$3"   },
        { label: "555.123.4567",    template: "$1.$2.$3"   },
        { label: "555 123 4567",    template: "$1 $2 $3"   },
        { label: "5551234567",      template: "$1$2$3"     }
    ];

    // ── Input patterns (all normalize to 3 capture groups) ───────
    // Each must capture: ($1=area code, $2=prefix, $3=line)
    var inputPatterns = [
        { label: "(555) 123-4567",    find: "\\((\\d{3})\\) (\\d{3})-(\\d{4})" },
        { label: "(555) 123 4567",    find: "\\((\\d{3})\\) (\\d{3}) (\\d{4})" },
        { label: "555-123-4567",      find: "(\\d{3})-(\\d{3})-(\\d{4})"       },
        { label: "555.123.4567",      find: "(\\d{3})\\.(\\d{3})\\.(\\d{4})"   },
        { label: "555 123 4567",      find: "(\\d{3}) (\\d{3}) (\\d{4})"       },
        { label: "5551234567",        find: "(\\d{3})(\\d{3})(\\d{4})"         },
        { label: "1-555-123-4567",    find: "1-(\\d{3})-(\\d{3})-(\\d{4})"     },
        { label: "+1 (555) 123-4567", find: "\\+1 \\((\\d{3})\\) (\\d{3})-(\\d{4})" }
    ];

    // ── Build dialog ──────────────────────────────────────────────
    var dlg = new Window("dialog", "Phone Number GREP Normalizer");
    dlg.orientation = "column";
    dlg.alignChildren = ["fill", "top"];
    dlg.spacing = 12;
    dlg.margins = 18;

    // -- Scope --
    var scopePanel = dlg.add("panel", undefined, "Run On");
    scopePanel.orientation = "row";
    scopePanel.margins = [12, 16, 12, 12];
    var rbSelection = scopePanel.add("radiobutton", undefined, "Selected Text / Frame");
    var rbDocument  = scopePanel.add("radiobutton", undefined, "Entire Document");
    rbSelection.value = true;

    // -- Output format --
    var outPanel = dlg.add("panel", undefined, "Output Format");
    outPanel.orientation = "column";
    outPanel.alignChildren = ["fill", "top"];
    outPanel.margins = [12, 16, 12, 12];
    outPanel.spacing = 6;

    var outputRadios = [];
    for (var i = 0; i < outputFormats.length; i++) {
        var rb = outPanel.add("radiobutton", undefined, outputFormats[i].label);
        if (i === 0) rb.value = true;
        outputRadios.push(rb);
    }

    // Custom output row
    var customRow = outPanel.add("group");
    customRow.orientation = "row";
    customRow.alignChildren = ["left", "center"];
    var rbCustom     = customRow.add("radiobutton", undefined, "Custom:");
    var customInput  = customRow.add("edittext", undefined, "$1-$2-$3");
    customInput.characters = 16;
    customInput.enabled = false;
    outputRadios.push(rbCustom);

    // Enable/disable custom field based on selection
    for (var i = 0; i < outputRadios.length; i++) {
        (function(index) {
            outputRadios[index].onClick = function () {
                customInput.enabled = (outputRadios[outputRadios.length - 1].value === true);
            };
        })(i);
    }

    // -- Input patterns --
    var inPanel = dlg.add("panel", undefined, "Input Formats to Detect");
    inPanel.orientation = "column";
    inPanel.alignChildren = ["fill", "top"];
    inPanel.margins = [12, 16, 12, 12];
    inPanel.spacing = 5;

    var checkboxes = [];
    for (var i = 0; i < inputPatterns.length; i++) {
        var cb = inPanel.add("checkbox", undefined, inputPatterns[i].label);
        cb.value = true;
        checkboxes.push(cb);
    }

    var selRow = dlg.add("group");
    selRow.orientation = "row";
    selRow.alignment = "right";
    var btnAll  = selRow.add("button", undefined, "Select All");
    var btnNone = selRow.add("button", undefined, "Select None");

    btnAll.onClick  = function () { for (var i = 0; i < checkboxes.length; i++) checkboxes[i].value = true;  };
    btnNone.onClick = function () { for (var i = 0; i < checkboxes.length; i++) checkboxes[i].value = false; };

    // -- OK / Cancel --
    var btnRow = dlg.add("group");
    btnRow.orientation = "row";
    btnRow.alignment = "right";
    btnRow.add("button", undefined, "Cancel", { name: "cancel" });
    var btnOK = btnRow.add("button", undefined, "Run", { name: "ok" });
    btnOK.active = true;

    if (dlg.show() !== 1) return;

    // ── Resolve output template ───────────────────────────────────
    var changeTemplate;
    var isCustom = outputRadios[outputRadios.length - 1].value;

    if (isCustom) {
        changeTemplate = customInput.text;
        if (!changeTemplate || changeTemplate === "") {
            alert("Please enter a custom output format.\nUse $1 = area code, $2 = prefix, $3 = line number.\nExample: ($1) $2-$3");
            return;
        }
    } else {
        for (var i = 0; i < outputFormats.length; i++) {
            if (outputRadios[i].value) {
                changeTemplate = outputFormats[i].template;
                break;
            }
        }
    }

    // ── Collect chosen input patterns ─────────────────────────────
    var chosen = [];
    for (var i = 0; i < checkboxes.length; i++) {
        if (checkboxes[i].value) chosen.push(inputPatterns[i]);
    }

    if (chosen.length === 0) {
        alert("No input formats selected. Nothing to do.");
        return;
    }

    // ── Determine scope ───────────────────────────────────────────
    var useSelection = rbSelection.value;
    var textTarget   = null;

    if (useSelection) {
        var sel = app.selection;
        if (!sel || sel.length === 0) {
            alert("No selection found.\nPlease select a text frame or switch scope to 'Entire Document'.");
            return;
        }
        var target = sel[0];
        if (!target.hasOwnProperty("texts") && !(target instanceof Text)) {
            alert("Selection is not a text object.\nPlease select a text frame or switch to 'Entire Document'.");
            return;
        }
        textTarget = target.texts ? target.texts[0] : target;
    }

    // ── Run each chosen pattern ───────────────────────────────────
    var totalCount = 0;
    var errors     = [];

    for (var p = 0; p < chosen.length; p++) {
        app.findGrepPreferences   = NothingEnum.nothing;
        app.changeGrepPreferences = NothingEnum.nothing;

        app.findGrepPreferences.findWhat   = chosen[p].find;
        app.changeGrepPreferences.changeTo = changeTemplate;

        try {
            var results = useSelection
                ? textTarget.changeGrep()
                : app.activeDocument.changeGrep();
            totalCount += results ? results.length : 0;
        } catch (e) {
            errors.push(chosen[p].label + "\n  → " + e.message);
        }

        app.findGrepPreferences   = NothingEnum.nothing;
        app.changeGrepPreferences = NothingEnum.nothing;
    }

    // ── Report ────────────────────────────────────────────────────
    var msg = "Done!\n\n" + totalCount + " phone number(s) reformatted to:  " + changeTemplate;
    if (errors.length > 0) msg += "\n\nErrors:\n" + errors.join("\n");
    alert(msg);

})();

