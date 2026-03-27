(function () {
    "use strict";

    var STORAGE_KEY = "ecommerceReceiptData";
    var LAST_ORDER_ID_KEY = "ecommerceLastOrderId";
    var API_BASE_KEY = "ecommerceApiBaseUrl";
    var AUTH_STORAGE_KEY = "ecommerceAuth";

    function getApiBaseUrl() {
        return localStorage.getItem(API_BASE_KEY) || "http://localhost:8080";
    }

    function getAuth() {
        try {
            return JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || "null");
        } catch (error) {
            return null;
        }
    }

    function getQueryParam(name) {
        var params = new URLSearchParams(window.location.search);
        return params.get(name);
    }

    function toNumber(text) {
        if (!text) {
            return 0;
        }
        var cleaned = String(text).replace(/[^0-9.]/g, "");
        var value = parseFloat(cleaned);
        return Number.isFinite(value) ? value : 0;
    }

    function formatInr(amount) {
        if (typeof window.formatCurrencyINR === "function") {
            return window.formatCurrencyINR(amount);
        }

        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        }).format(amount);
    }

    function buildOrderId() {
        var now = Date.now();
        var randomPart = Math.floor(Math.random() * 9000) + 1000;
        return "ORD" + now + randomPart;
    }

    async function apiFetch(path, options) {
        var response = await fetch(getApiBaseUrl() + path, options || {});
        var payload = await response.json().catch(function () {
            return {};
        });

        if (!response.ok) {
            throw new Error(payload.message || "Request failed");
        }

        return payload;
    }

    function getShippingAddress() {
        var addressInput = document.querySelector(".input-box-form input[placeholder='Address Line 1']");
        return addressInput && addressInput.value ? addressInput.value.trim() : "Not Provided";
    }

    function getCustomerName() {
        var firstName = document.getElementById("billing-first-name");
        var lastName = document.getElementById("billing-last-name");
        var name = ((firstName ? firstName.value : "") + " " + (lastName ? lastName.value : "")).trim();
        return name || "Guest Customer";
    }

    function getCustomerEmail() {
        var emailInput = document.getElementById("checkout-email");
        var auth = getAuth();
        var email = emailInput && emailInput.value ? emailInput.value.trim() : "";
        return email || (auth && auth.email ? auth.email : "guest@example.com");
    }

    async function fetchCurrentCart(userId) {
        var cart = await apiFetch("/api/cart/" + userId);
        var items = Array.isArray(cart.items) ? cart.items : [];
        return items;
    }

    function mapCartItemsToOrderItems(items) {
        return items.map(function (item) {
            return {
                productId: item.productId,
                quantity: item.quantity
            };
        });
    }

    function buildReceiptDataFromOrder(order) {
        var items = Array.isArray(order.items) ? order.items : [];
        var firstItem = items[0] || {};
        var quantity = items.reduce(function (sum, item) {
            return sum + (Number(item.quantity) || 0);
        }, 0);
        var subtotal = items.reduce(function (sum, item) {
            return sum + (Number(item.lineTotal) || 0);
        }, 0);
        var total = Number(order.totalAmount);
        if (!Number.isFinite(total) || total <= 0) {
            total = subtotal;
        }
        var gst = 0;

        var country = "-";
        if (order.shippingAddress) {
            var parts = String(order.shippingAddress).split(",");
            country = parts[parts.length - 1].trim() || order.shippingAddress;
        }

        return {
            orderId: order.receiptNumber || order.orderId || buildOrderId(),
            customerName: order.customerName || "-",
            customerEmail: order.customerEmail || "-",
            country: country,
            productName: firstItem.productName || "-",
            quantity: quantity,
            price: Number(firstItem.unitPrice) || 0,
            subtotal: subtotal,
            gst: gst,
            total: total,
            createdAt: order.createdAt || new Date().toLocaleString("en-IN")
        };
    }

    function getCheckoutProductData() {
        var firstProduct = document.querySelector(".bb-checkout-pro .pro-items");
        if (!firstProduct) {
            return {
                productName: "Product",
                quantity: 1,
                price: 0
            };
        }

        var productNameElement = firstProduct.querySelector("h4 a");
        var priceElement = firstProduct.querySelector(".new-price");

        return {
            productName: productNameElement ? productNameElement.textContent.trim() : "Product",
            quantity: 1,
            price: toNumber(priceElement ? priceElement.textContent : "0")
        };
    }

    function setupCheckoutPage() {
        var placeOrderBtn = document.getElementById("place-order-btn");
        if (!placeOrderBtn) {
            return;
        }

        placeOrderBtn.addEventListener("click", async function () {
            var auth = getAuth();
            if (!auth || !auth.userId) {
                alert("Please login before placing an order.");
                window.location.href = "login.html";
                return;
            }

            placeOrderBtn.disabled = true;

            try {
                var cartItems = await fetchCurrentCart(auth.userId);
                if (!cartItems.length) {
                    throw new Error("Your cart is empty. Add products before checkout.");
                }

                var orderPayload = {
                    userId: auth.userId,
                    customerName: getCustomerName(),
                    customerEmail: getCustomerEmail(),
                    shippingAddress: getShippingAddress(),
                    items: mapCartItemsToOrderItems(cartItems)
                };

                var order = await apiFetch("/api/order", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(orderPayload)
                });

                localStorage.setItem(LAST_ORDER_ID_KEY, String(order.orderId));
                window.location.href = "receipt.html?orderId=" + encodeURIComponent(String(order.orderId));
            } catch (error) {
                alert(error.message || "Unable to place your order.");
            } finally {
                placeOrderBtn.disabled = false;
            }
        });
    }

    function fillText(id, value) {
        var el = document.getElementById(id);
        if (el) {
            el.textContent = value;
        }
    }

    async function setupReceiptPage() {
        var receiptContainer = document.getElementById("receipt-wrapper");
        if (!receiptContainer) {
            return;
        }

        var orderId = getQueryParam("orderId") || localStorage.getItem(LAST_ORDER_ID_KEY);
        if (!orderId) {
            fillText("receipt-error", "No order selected. Please place an order from checkout.");
            return;
        }

        try {
            var order = await apiFetch("/api/order/" + encodeURIComponent(orderId));
            var data = buildReceiptDataFromOrder(order);

            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
            fillText("receipt-error", "");
            fillText("r-order-id", data.orderId || "-");
            fillText("r-customer-name", data.customerName || "-");
            fillText("r-customer-email", data.customerEmail || "-");
            fillText("r-country", data.country || "-");
            fillText("r-product-name", data.productName || "-");
            fillText("r-quantity", String(data.quantity || 0));
            fillText("r-price", formatInr(data.price || 0));
            fillText("r-subtotal", formatInr(data.subtotal || 0));
            fillText("r-gst", formatInr(data.gst || 0));
            fillText("r-total", formatInr(data.total || 0));
            fillText("r-created-at", data.createdAt || "-");

            wireReceiptActions(data);
        } catch (error) {
            var fallbackData = null;
            try {
                fallbackData = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
            } catch (parseError) {
                fallbackData = null;
            }

            if (!fallbackData) {
                fillText("receipt-error", error.message || "Unable to load receipt.");
                return;
            }

            fillText("receipt-error", "Showing last saved receipt data.");
            fillText("r-order-id", fallbackData.orderId || "-");
            fillText("r-customer-name", fallbackData.customerName || "-");
            fillText("r-customer-email", fallbackData.customerEmail || "-");
            fillText("r-country", fallbackData.country || "-");
            fillText("r-product-name", fallbackData.productName || "-");
            fillText("r-quantity", String(fallbackData.quantity || 0));
            fillText("r-price", formatInr(fallbackData.price || 0));
            fillText("r-subtotal", formatInr(fallbackData.subtotal || 0));
            fillText("r-gst", formatInr(fallbackData.gst || 0));
            fillText("r-total", formatInr(fallbackData.total || 0));
            fillText("r-created-at", fallbackData.createdAt || "-");

            wireReceiptActions(fallbackData);
        }
    }

    function wireReceiptActions(data) {
        var printBtn = document.getElementById("print-receipt-btn");
        if (printBtn) {
            printBtn.addEventListener("click", function () {
                window.print();
            });
        }

        var pdfBtn = document.getElementById("download-pdf-btn");
        if (pdfBtn) {
            pdfBtn.addEventListener("click", function () {
                if (!window.jspdf || !window.jspdf.jsPDF) {
                    alert("PDF library could not be loaded. Please try again.");
                    return;
                }

                var jsPDF = window.jspdf.jsPDF;
                var doc = new jsPDF();

                var lines = [
                    "Billing Receipt",
                    "",
                    "Order ID: " + (data.orderId || "-"),
                    "Date: " + (data.createdAt || "-"),
                    "Customer Name: " + (data.customerName || "-"),
                    "Customer Email: " + (data.customerEmail || "-"),
                    "Country: " + (data.country || "-"),
                    "",
                    "Product: " + (data.productName || "-"),
                    "Quantity: " + String(data.quantity || 0),
                    "Price: " + formatInr(data.price || 0),
                    "Subtotal: " + formatInr(data.subtotal || 0),
                    "GST 18%: " + formatInr(data.gst || 0),
                    "Total Amount: " + formatInr(data.total || 0)
                ];

                doc.setFontSize(12);
                doc.text(lines, 14, 20);
                doc.save((data.orderId || "receipt") + ".pdf");
            });
        }

        var homeBtn = document.getElementById("back-home-btn");
        if (homeBtn) {
            homeBtn.addEventListener("click", function () {
                localStorage.removeItem(STORAGE_KEY);
                localStorage.removeItem(LAST_ORDER_ID_KEY);
            });
        }
    }

    document.addEventListener("DOMContentLoaded", function () {
        setupCheckoutPage();
        setupReceiptPage();
    });
})();
