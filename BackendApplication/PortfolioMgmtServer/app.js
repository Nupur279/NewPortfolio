const express = require('express');
const path = require('path');
require('dotenv').config();
const logger = require('morgan');


const {router:portfolioRouter} = require('./routes/portfolio');
const transactionRouter = require('./routes/transaction');
const chartRouter = require('./routes/chart');

const cors = require('cors');


const app = express();
const port = 3000
app.use(logger('dev'));
app.use(express.json());
app.use(cors());
app.use(express.urlencoded({ extended: false }));

app.use(express.static(path.join(__dirname, 'public')));

app.use('/', portfolioRouter);
app.use('/transaction', transactionRouter);
app.use('/stats', chartRouter);

module.exports = app
app.listen(port,console.log(`Server Running at http://localhost:${port}`))
