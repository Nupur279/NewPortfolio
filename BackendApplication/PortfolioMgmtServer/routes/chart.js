const express = require('express');
const router = express.Router();
const connectToDatabase = require('../models/DatabaseConnections');
const {getHistoricalStockPrice } = require('../models/StockAPInfo');
const { fetchPortfolioData } = require('./portfolio');
// async function fetchPortfolioData() {
//     const connection = await connectToDatabase();
//     try {
//         const [rows] = await connection.execute(`
//             SELECT 
//                 p.stock_symbol,
//                 s.company_name,
//                 s.sector,
//                 p.purchase_datetime,
//                 p.qty,
//                 t.cost AS purchase_price,
//                 t.type AS transaction_type
//             FROM 
//                 portfolio p
//             JOIN 
//                 transaction t ON p.transaction_id = t.id
//             JOIN 
//                 stock s ON p.stock_symbol = s.stock_symbol
//         `);
//         return rows;
//     } catch (error) {
//         console.error("Error fetching portfolio data:", error);
//         throw error;
//     } finally {
//         await connection.end();
//     }
// }

// Route to get portfolio growth data
router.get('/portfolioChart', async (req, res) => {
    try {
        
        const portfolioData = await fetchPortfolioData();
        
        if (!portfolioData || portfolioData.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No portfolio data found"
            });
        }

        // Get historical data for all stocks
        const stockHistoricalData = {};
        
        // Get earliest purchase date for each stock to optimize data fetching
        const stockPurchaseDates = {};
        portfolioData.forEach(item => {
            const purchaseDate = new Date(item.purchase_datetime).toISOString().split('T')[0];
            if (!stockPurchaseDates[item.stock_symbol] || purchaseDate < stockPurchaseDates[item.stock_symbol]) {
                stockPurchaseDates[item.stock_symbol] = purchaseDate;
            }
        });
        
        // Fetch historical data for each unique stock (includes latest prices)
        const uniqueStocks = [...new Set(portfolioData.map(item => item.stock_symbol))];
        
        const fetchPromises = uniqueStocks.map(async (stockSymbol) => {
            try {
                const firstPurchaseDate = stockPurchaseDates[stockSymbol];
                const historicalData = await getHistoricalStockPrice(stockSymbol, firstPurchaseDate);
                
                // Only store if we got valid data (array format)
                if (historicalData && Array.isArray(historicalData) && historicalData.length > 0) {
                    // Convert array format to object format for easier lookup
                    const dataObject = {};
                    historicalData.forEach(([date, price]) => {
                        if (date && price !== undefined && price !== null) {
                            dataObject[date] = price;
                        }
                    });
                    stockHistoricalData[stockSymbol] = dataObject;
                } else {
                    console.warn(`No historical data available for stock: ${stockSymbol}`);
                }
            } catch (error) {
                console.error(`Error fetching data for ${stockSymbol}:`, error);
            }
        });
        
        await Promise.all(fetchPromises);
        
        // Check if we have any valid historical data
        if (Object.keys(stockHistoricalData).length === 0) {
            return res.status(404).json({
                success: false,
                message: "No historical data available for any stocks in portfolio"
            });
        }
        
        // Get all dates from converted object data and sort them
        const allDates = new Set();
        Object.values(stockHistoricalData).forEach(stockData => {
            // stockData is now an object with date keys after conversion
            if (stockData && typeof stockData === 'object') {
                Object.keys(stockData).forEach(date => allDates.add(date));
            }
        });
        
        const sortedDates = Array.from(allDates).sort();
        
        if (sortedDates.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No valid date data found in historical stock prices"
            });
        }
        
        // Calculate portfolio value for each date
        const portfolioValueOverTime = [];
        
        for (const date of sortedDates) {
            let totalValue = 0;
            
            for (const holding of portfolioData) {
                const { stock_symbol, qty, purchase_datetime } = holding;
                const purchaseDate = new Date(purchase_datetime).toISOString().split('T')[0];
                
                // Only include stocks that were already purchased by this date
                if (date >= purchaseDate) {
                    // Check if we have historical data for this stock
                    if (!stockHistoricalData[stock_symbol]) {
                        console.warn(`No historical data for ${stock_symbol}, skipping`);
                        continue;
                    }
                    
                    // Get price for this stock on this date
                    let stockPrice = stockHistoricalData[stock_symbol][date];
                    
                    // If no price data for this exact date, use the most recent available price
                    if (!stockPrice) {
                        const availableDates = Object.keys(stockHistoricalData[stock_symbol])
                            .filter(d => d <= date)
                            .sort();
                        const mostRecentDate = availableDates[availableDates.length - 1];
                        if (mostRecentDate) {
                            stockPrice = stockHistoricalData[stock_symbol][mostRecentDate];
                        }
                    }
                    
                    if (stockPrice && !isNaN(stockPrice)) {
                        totalValue += qty * stockPrice;
                    }
                }
            }
            
            if (totalValue > 0) {
                portfolioValueOverTime.push([date, totalValue]);
            }
        }
        
        if (portfolioValueOverTime.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Unable to calculate portfolio values - insufficient price data"
            });
        }
        
        // Return success response with chart data
        res.json({
            success: true,
            data: portfolioValueOverTime,
            metadata: {
                totalDataPoints: portfolioValueOverTime.length,
                dateRange: {
                    start: portfolioValueOverTime[0]?.[0],
                    end: portfolioValueOverTime[portfolioValueOverTime.length - 1]?.[0]
                },
                currentValue: portfolioValueOverTime[portfolioValueOverTime.length - 1]?.[1],
                totalStocks: uniqueStocks.length,
                totalTransactions: portfolioData.length,
                stocksWithData: Object.keys(stockHistoricalData).length
            }
        });
        
    } catch (error) {
        console.error("Error generating portfolio growth chart data:", error);
        res.status(500).json({
            success: false,
            error: error.message,
            message: "Failed to generate portfolio growth data"
        });
    }
});
module.exports = router;