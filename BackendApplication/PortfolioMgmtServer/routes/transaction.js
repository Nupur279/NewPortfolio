const express = require('express');
const router = express.Router();
const connectToDatabase = require('../models/DatabaseConnections');
const {getCurrentStockPrice} = require('../models/StockAPInfo');

router.post('/buy', async function(req, res) {
    const { stock_symbol, qty, cost } = req.body;
   let connection;
    try {
        connection = await connectToDatabase();        
        // Start database transaction
        await connection.beginTransaction();
        // Insert transaction with correct column order and transaction_datetime
        const result = await connection.execute(
            'INSERT INTO transaction (stock_symbol, type, qty, cost, transaction_datetime) VALUES (?, ?, ?, ?, NOW())',
            [stock_symbol, 'BUY', qty, cost]
        );
        // Get the transaction ID correctly - handle different result structures
        console.log('Insert result:', JSON.stringify(result));
        const transactionId=result[0].insertId;  
        // Insert new portfolio entry (each purchase gets its own entry)
        await connection.execute(
            'INSERT INTO portfolio (stock_symbol, purchase_datetime, transaction_id, qty) VALUES (?, NOW(), ?, ?)',
            [stock_symbol, transactionId, qty]
        );
        // Commit the transaction - both queries succeeded
        await connection.commit();
        await connection.end();
        res.status(201).json({ 
            message: 'Stock purchased successfully',
            transactionId: transactionId
        });
    } catch (error) {
        console.error("Error in /BuyStock route:", error);
        
        // Rollback the transaction if any error occurred
        if (connection) {
            try {
                await connection.rollback();
                await connection.end();
            } catch (rollbackError) {
                console.error("Error rolling back transaction:", rollbackError);
            }
        }
        
        res.status(500).json({ error: 'Failed to buy stock' });
    }
});
router.post('/sell', async function(req, res, next) {
    const { stock_symbol, qty, cost } = req.body;
    try {
        const connection = await connectToDatabase();        
        // Check total holdings for the stock
        const holdings = await connection.execute(
            'SELECT SUM(qty) as total_qty FROM portfolio WHERE stock_symbol = ?',
            [stock_symbol]
        );
        const totalHoldings = holdings[0][0]?.total_qty || 0;
        // Check if user has enough stock to sell
        if (totalHoldings < qty) {
            await connection.end();
            return res.status(400).json({ 
                error: 'Insufficient stock holdings',
                message: `You only have ${totalHoldings} shares of ${stock_symbol}, cannot sell ${qty} shares`
            });
        }
        // Insert sell transaction
        const result = await connection.execute(
            'INSERT INTO transaction (stock_symbol, type, qty, cost, transaction_datetime) VALUES (?, ?, ?, ?, NOW())',
            [stock_symbol, 'SELL', qty, cost]
        );
        let remainingToSell = qty;
        // Get portfolio entries ordered by purchase date (FIFO)
        const portfolioEntries = await connection.execute(
            'SELECT stock_symbol, purchase_datetime, qty FROM portfolio WHERE stock_symbol = ? AND qty > 0 ORDER BY purchase_datetime ASC',
            [stock_symbol]
        );
        for (const entry of portfolioEntries[0]) {
            if (remainingToSell <= 0) break;
            const entryQty = entry.qty;
            const qtyToReduce = Math.min(remainingToSell, entryQty);
            const newQty = entryQty - qtyToReduce;
            if (newQty === 0) {
                // Remove entry if quantity becomes 0
                await connection.execute(
                    'DELETE FROM portfolio WHERE stock_symbol = ? AND purchase_datetime = ?',
                    [entry.stock_symbol, entry.purchase_datetime]
                );
            } else {
                // Update entry with reduced quantity
                await connection.execute(
                    'UPDATE portfolio SET qty = ? WHERE stock_symbol = ? AND purchase_datetime = ?',
                    [newQty, entry.stock_symbol, entry.purchase_datetime]
                );
            }            
            remainingToSell -= qtyToReduce;
        }        
        await connection.end();
        res.status(200).json({ 
            message: 'Stock sold successfully',
            sold_qty: qty,
            remaining_holdings: totalHoldings - qty
        });        
    } catch (error) {
        console.error("Error in /SellStock route:", error);
        res.status(500).json({ error: 'Failed to sell stock' });
    }
});
router.get('/details', async function(req, res, ) {
  try {
    const connection = await connectToDatabase();
    const [rows] = await connection.execute(`
        SELECT 
            t.stock_symbol,
            s.company_name,
            s.sector,
            t.type,
            t.qty,
            t.cost,
            t.transaction_datetime
        FROM 
            transaction t
        INNER JOIN 
            stock s ON t.stock_symbol = s.stock_symbol
        ORDER BY 
    t.transaction_datetime DESC
    `);
    await connection.end();
    res.status(200).json(rows);
  } catch (error) {
    console.error("Error fetching transactions:", error);
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});
router.get('/liveprice/:stockIdentifier', async function(req, res) {
    const stockIdentifier = req.params.stockIdentifier;
    try {
        const connection = await connectToDatabase();
        
        // Check if stock exists by partial match in either stock_symbol OR company_name
        const stockResult = await connection.execute(
            'SELECT stock_symbol, company_name, sector FROM stock WHERE stock_symbol LIKE ? OR company_name LIKE ?',
            [`%${stockIdentifier}%`, `%${stockIdentifier}%`]
        );
        
        await connection.end();
        
        // If no stocks found
        if (stockResult[0].length === 0) {
            return res.status(404).json({ 
                error: 'Stock not found in database',
                message: `No stocks matching "${stockIdentifier}" found in our portfolio system`
            });
        }
        
        // If multiple matches found, return all options
        if (stockResult[0].length > 1) {
            return res.status(200).json({
                message: 'Multiple stocks found',
                searchTerm: stockIdentifier,
                matches: stockResult[0].map(stock => ({
                    stockSymbol: stock.stock_symbol,
                    companyName: stock.company_name,
                    sector: stock.sector
                })),
                suggestion: 'Please be more specific or use exact stock symbol'
            });
        }
        
        // Single match found, get its details
        const stockInfo = stockResult[0][0];
        console.log("Stock info found:", stockInfo);
        // Use the actual stock_symbol for price fetching
        const price = await getCurrentStockPrice(stockInfo.stock_symbol);
        
        if (price) {
            res.status(200).json({ 
                stockSymbol: stockInfo.stock_symbol,
                companyName: stockInfo.company_name,
                sector: stockInfo.sector,
                price: price,
                searchTerm: stockIdentifier,
                matchType: 'partial'
            });
        } else {
            res.status(404).json({ 
                error: 'Current price unavailable',
                stockSymbol: stockInfo.stock_symbol,
                companyName: stockInfo.company_name,
                sector: stockInfo.sector,
                message: 'Stock exists in database but current price could not be fetched'
            });
        }
        
    } catch (error) {
        console.error("Error fetching current stock price: error in liveprice route", error);
        res.status(500).json({ error: 'Failed to fetch current stock price' });
    }
});


// Export the router
module.exports = router;