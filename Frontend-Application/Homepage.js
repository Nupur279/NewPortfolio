async function loadRecentTransactions() {
    try {
        const response = await fetch('http://localhost:3000/transaction/details'); 
        const transactions = await response.json();

        const tableBody = document.getElementById('recent-transactions-body');
        tableBody.innerHTML = ''; // Clear existing rows

        transactions.slice(0, 3).forEach(tx => {
            const row = `
                <tr>
                    <td>${new Date(tx.transaction_datetime).toLocaleString()}</td>
                    <td>${tx.stock_symbol}</td>
                    <td>${tx.qty}</td>
                    <td>${tx.cost}</td>
                </tr>
            `;
            tableBody.innerHTML += row;
        });
    } catch (err) {
        console.error("Failed to load transactions", err);
    }
}



// Call function after page loads
window.addEventListener('DOMContentLoaded', loadRecentTransactions);
