(function () {
    "use strict";

    function parseAmount(value) {
        if (value === null || value === undefined) {
            return 0;
        }

        if (typeof value === "number") {
            return Number.isFinite(value) ? value : 0;
        }

        var cleaned = String(value)
            .replace(/₹/g, "")
            .replace(/\$/g, "")
            .replace(/,/g, "")
            .replace(/\s+/g, "")
            .replace(/[^0-9.\-]/g, "");

        var parsed = parseFloat(cleaned);
        return Number.isFinite(parsed) ? parsed : 0;
    }

    function formatCurrencyINR(amount) {
        var numericAmount = parseAmount(amount);
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        }).format(numericAmount);
    }

    function replaceDollarValuesInText(text) {
        return text.replace(/\$\s*[0-9][0-9,\s]*(?:\.[0-9]+)?/g, function (match) {
            return formatCurrencyINR(match);
        });
    }

    function formatPageCurrencies(root) {
        var context = root || document.body;
        if (!context) {
            return;
        }

        var walker = document.createTreeWalker(context, NodeFilter.SHOW_TEXT, null);
        var textNodes = [];

        while (walker.nextNode()) {
            var node = walker.currentNode;
            var parentTag = node.parentElement ? node.parentElement.tagName : "";
            if (!parentTag || parentTag === "SCRIPT" || parentTag === "STYLE" || parentTag === "NOSCRIPT") {
                continue;
            }
            if (node.nodeValue && node.nodeValue.indexOf("$") !== -1) {
                textNodes.push(node);
            }
        }

        textNodes.forEach(function (node) {
            node.nodeValue = replaceDollarValuesInText(node.nodeValue);
        });
    }

    window.formatCurrencyINR = formatCurrencyINR;
    window.formatPageCurrenciesToINR = formatPageCurrencies;

    document.addEventListener("DOMContentLoaded", function () {
        formatPageCurrencies(document.body);
    });
})();
