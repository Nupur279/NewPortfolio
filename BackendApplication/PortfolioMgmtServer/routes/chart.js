const express = require('express');
const router = express.Router();
const connectToDatabase = require('../models/DatabaseConnections');
const {getHistoricalStockPrice } = require('../models/StockAPInfo');

async function fetchPortfolioData() {
    const connection = await connectToDatabase();
    try {
        const [rows] = await connection.execute(`
            SELECT 
                p.stock_symbol,
                s.company_name,
                s.sector,
                p.purchase_datetime,
                p.qty,
                t.cost AS purchase_price,
                t.type AS transaction_type
            FROM 
                portfolio p
            JOIN 
                transaction t ON p.transaction_id = t.id
            JOIN 
                stock s ON p.stock_symbol = s.stock_symbol
        `);
        return rows;
    } catch (error) {
        console.error("Error fetching portfolio data:", error);
        throw error;
    } finally {
        await connection.end();
    }
}

// Route to get portfolio growth data
router.get('/portfolioChart', async (req, res) => {
    try {
        // Fetch portfolio data from database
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
                const firstPurchaseDate = stockPurchaseDates[stockSymbol];
                const historicalData = await getHistoricalStockPrice(stockSymbol, firstPurchaseDate);
                stockHistoricalData[stockSymbol] = historicalData;
            });
        
        await Promise.all(fetchPromises);
        // Get all dates from historical data and sort them
        const allDates = new Set();
        Object.values(stockHistoricalData).forEach(stockData => {
            Object.keys(stockData).forEach(date => allDates.add(date));
        });
        
        const sortedDates = Array.from(allDates).sort();
        
        // Calculate portfolio value for each date
        const portfolioValueOverTime = [];
        
        for (const date of sortedDates) {
            let totalValue = 0;
            
            for (const holding of portfolioData) {
                const { stock_symbol, qty, purchase_datetime } = holding;
                const purchaseDate = new Date(purchase_datetime).toISOString().split('T')[0];
                
                // Only include stocks that were already purchased by this date
                if (date >= purchaseDate) {
                    // Get price for this stock on this date
                    let stockPrice = stockHistoricalData[stock_symbol][date];
                    
                    // If no price data for this exact date, use the most recent available price
                    if (!stockPrice) {
                        const availableDates = Object.keys(stockHistoricalData[stock_symbol])
                            .filter(d => d <= date)
                            .sort();
                        const mostRecentDate = availableDates[availableDates.length - 1];
                        stockPrice = stockHistoricalData[stock_symbol][mostRecentDate];
                    }
                    
                    if (stockPrice) {
                        totalValue += qty * stockPrice;
                    }
                }
            }
            
            if (totalValue > 0) {
                portfolioValueOverTime.push([date, totalValue]);
            }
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
                totalTransactions: portfolioData.length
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