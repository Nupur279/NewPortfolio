window.addEventListener("DOMContentLoaded", async () => {
  const portfolioUrl = "http://localhost:3000/details";
  try {
    const res = await fetch(portfolioUrl);
    const data = await res.json();

    let totalValue = 0;
    let totalProfit = 0;
    const investments = new Set();

    data.forEach(entry => {
      if (entry.qty > 0) {
        investments.add(entry.stock_symbol);
        const currVal = entry.qty * entry.current_price;
        const costVal = entry.qty * entry.purchase_price;
        totalValue += currVal;
        totalProfit += (currVal - costVal);
      }
    });

    document.getElementById("portfolio-value").textContent = `₹${totalValue.toFixed(2)}`;
    document.getElementById("profit-loss").textContent = `${totalProfit >= 0 ? "+" : "-"}₹${Math.abs(totalProfit).toFixed(2)}`;
    document.getElementById("investments-count").textContent = investments.size;
    document.getElementById("cash-balance").textContent = "₹2,00,000"; // Placeholder

  } catch (err) {
    console.error("Failed to fetch stats", err);
  }
});
