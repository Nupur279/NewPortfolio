document.addEventListener('DOMContentLoaded', async () => {
    try {
        const response = await fetch('http://localhost:3000/stats/portfolioChart');
        const data = await response.json();
        if (!data.success) {
            throw new Error(data.message || "Failed to fetch chart data.");
        }
        
        const dates = data.data.map(item => item[0]);
        const values = data.data.map(item => item[1]);

        const ctx = document.getElementById('portfolioChart').getContext('2d');
        new Chart(ctx, {
            type: 'line',
            data: {
                labels: dates,
                datasets: [{
                    label: 'Portfolio Value Over Time',
                    data: values,
                    borderColor: '#4e73df',
                    backgroundColor: 'rgba(78, 115, 223, 0.05)',
                    fill: true,
                    tension: 0.1,
                }]
            },
            options: {
                scales: {
                    x: {
                        title: { display: true, text: 'Date' }
                    },
                    y: {
                        title: { display: true, text: 'Portfolio Value (₹)' }
                    }
                },
                plugins: {
                    legend: { display: true }
                },
                responsive: true
            }
        });

    } catch (error) {
        console.error("Error loading chart:", error);
    }
});
