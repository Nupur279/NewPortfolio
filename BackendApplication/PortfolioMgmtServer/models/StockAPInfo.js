const axios = require('axios');


async function getCurrentStockPrice(stockSymbol) {
    const options = {
  method: 'GET',
  url: 'https://stock.indianapi.in/stock',
  params: {name: stockSymbol},
  headers: {'X-Api-Key': process.env.API_KEY}
};
    try {
        const response = await axios.request(options);
        data = response.data.currentPrice.NSE
        return data;
    } catch (error) {
        console.error("Error fetching stock price: ", error);
    }
}
async function getHistoricalStockPrice(stockSymbol,date_of_purchase) {
    const options = { 
    method: 'GET',
    url: 'https://stock.indianapi.in/historical_data',
    params: {stock_name: stockSymbol, period:"5yr",filter:"price"}, 
    headers: {'X-Api-Key': process.env.API_KEY}
    };
    try {
        const response = await axios.request(options);
        const raw_result=response.data.datasets[0].values;
        const response_with_correctRange = raw_result.filter(([date, price]) => {
                return date >= date_of_purchase;
                });
        const response_Object = response_with_correctRange.reduce((acc,[date,price])=>{
            acc[date] = price;
            return acc;
        },{});
        console.log(response_Object);
    } catch (error) {
        console.error("Error fetching historical stock price:", error);
    }      
}
module.exports = {
    getCurrentStockPrice,
    getHistoricalStockPrice
};