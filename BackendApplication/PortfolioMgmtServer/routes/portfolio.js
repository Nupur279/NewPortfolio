const express = require('express');
const router = express.Router();
const connectToDatabase = require('../models/DatabaseConnections');
const { getCurrentStockPrice } = require('../models/StockAPInfo');


async function fetchPortfolioData() {
  const connection = await connectToDatabase();
  try {
    const [rows] = await connection.execute(`SELECT 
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
async function getPricesinPortfolio() {
  const connection = await connectToDatabase();
  try {
      const [rows] = await connection.execute('SELECT stock_symbol FROM portfolio');

      try {
        await Promise.all(rows.map(async (row) => {
          try {
            row.price = await getCurrentStockPrice(row.stock_symbol);
          } catch (err) {
            console.error(`Failed to fetch price for ${row.stock_symbol}:`, err.message);
            row.price = null; // fallback or default value
          }
        }));
      return rows; 
      } catch (err) {
        console.error('Unexpected error during Promise.all:', err.message);
      }

  } catch (error) {
    console.error("Error fetching companies in portfolio:", error);
    throw error;
  } finally {
    await connection.end();
  }
  
}



router.get('/details', async function(req, res) {
  try {
      const data = await fetchPortfolioData();
      console.log("Fetched portfolio data: from database");

      const live_prices = await getPricesinPortfolio();
      console.log("Fetched live prices for stocks in portfolio:");

      const priceMap = Object.fromEntries(
        live_prices.map(item => [item.stock_symbol, item.price])
      );

      const mergedData = data.map(item => ({
        ...item,
        current_price: priceMap[item.stock_symbol] ?? null // Add current price
      }));

      res.status(200).json(mergedData);
      console.log("Success: Sent data to client");// send the data once
  
  } catch (error) {
    console.error("Error in / route:", error);
    res.status(500).json({ error: 'Failed to fetch portfolio data' });
  }
});

router.get('/InPortfolio/:stockSymbol', async function(req, res) {
    const stockSymbol = req.params.stockSymbol;
    try {
        const connection = await connectToDatabase();
        const [rows] = await connection.execute(
            'SELECT * FROM portfolio WHERE stock_symbol = ?',
            [stockSymbol]
        );
        await connection.end();
        if (rows.length > 0) {
            res.status(200).json({ inPortfolio: true, stockSymbol });
        } else {
            res.status(404).json({ inPortfolio: false, stockSymbol });
        }
    } catch (error) {
        console.error("Error checking stock in portfolio:", error);
        res.status(500).json({ error: 'Failed to check stock in portfolio' });
    }
});


module.exports = {
  router,
  fetchPortfolioData,
};