// src/lib/razorpay.js
export async function openRazorpayCheckout({ amountInRupees, name, email, contact, notes }) {
  // 1) Create the order on your server (WHY: prevent client amount tampering + get order_id)
const order = await fetch("https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/createRazorpayOrder", {    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ amountInRupees, notes }),
  }).then(r => r.json());

  if (!order?.orderId) throw new Error(order?.error || "Order creation failed");

  // 2) Load Razorpay SDK only when needed (WHY: faster initial page load; avoids bundling)
  if (!window.Razorpay) {
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = resolve;
      s.onerror = () => reject(new Error("Failed to load Razorpay SDK"));
      document.body.appendChild(s);
    });
  }

  // 3) Open Checkout (WHY: card/UPI data stays with Razorpay → PCI safe)
  const rzp = new window.Razorpay({
    key: order.keyId,              // public key only (safe in browser)
    amount: order.amount,          // in paise
    currency: order.currency,      // "INR"
    name: "DentCRM",
    description: "Payment",
    order_id: order.orderId,
    prefill: { name, email, contact },
    notes,
    handler: async (resp) => {
      // 4) Server verification (WHY: client can be tampered with; only server HMAC is trustworthy)
const verify = await fetch("https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/verifyRazorpayPayment", {        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(resp),
      }).then(r => r.json());
      if (!verify.ok) return alert("Verification failed");
      alert("Payment successful");
    },
    modal: { ondismiss: () => console.log("Checkout closed") },
  });

  rzp.open();
}
