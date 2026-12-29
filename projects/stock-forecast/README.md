# Stock forecast: how much should the shop order?

Order too little and customers find empty shelves. Order too much and the money sits in a storeroom. This project forecasts four weeks of sales for each toy in a 50-store chain, then turns the forecast into an order.

**[Open the live page and try to beat the model](https://benmusyoki.vercel.app/stock-forecast)**

![The forecast page suggesting an order for one toy, with past sales, the forecast and its likely range](images/forecast.png)

## What I found

Each method was tested on the last 24 weeks, which played no part in choosing it. The error is the units missed as a share of the units sold, over four-week totals.

| Method | Error on the test weeks |
| --- | --- |
| Gradient boosting | 15.7% |
| **Exponential smoothing (chosen)** | **16.0%** |
| Linear regression | 16.0% |
| Random forest | 16.4% |
| Average of the last four weeks | 16.9% |
| Same as last week | 19.5% |

- Smoothing had the lowest error on the earlier weeks, so I chose it before looking at the test. Gradient boosting came out slightly ahead in the test. I kept my choice, because switching after seeing the answers would make the test meaningless.
- The gain over a four-week average is modest. Its orders would have lost $138,683 to empty shelves and leftovers, against $146,446 for reordering whatever sold in the last four weeks. That is 5% less, if each leftover toy loses 25% of its cost.
- The likely range was meant to hold 8 results in 10. It held 85% of 203 forecasts.

## How it works

1. **Follow recent sales.** Each week moves the estimate halfway towards what was just sold.
2. **Learn from past mistakes.** The model replays its earlier forecasts and records how far off each one was.
3. **Weigh the two costs.** A missed sale loses the profit and a leftover loses part of the cost. Toys with a big profit get extra stock, and toys with a thin profit get less.

## Beat the model

On the page you place your own orders for three rounds. Then the real figures from the data are revealed, and whoever lost less money wins.

![A round of Beat the model, showing sold toys, leftovers and missed sales as boxes on a shelf](images/beat-the-model.png)

## Run it yourself

```
pip install -r requirements.txt
python get_data.py
python forecast.py
```

The last step takes about a minute and rewrites `results.json` and `data.js`.

| File | What it does |
| --- | --- |
| `get_data.py` | Downloads the data |
| `forecast.py` | Compares the methods, tests them and works out the orders |
| `results.json` | The test results |
| `data.js` | The figures the web page uses |
| `index.html`, `page.js`, `forecast.css` | The web page |

## Data and limits

The data is the [Mexico Toy Sales](https://mavenanalytics.io/data-playground/mexico-toy-sales) set from Maven Analytics, which lists it as public domain. The chain is fictitious. It holds 829,262 sales from January 2022 to September 2023, with prices, costs and stock.

- It covers only one December, so the model can't learn what Christmas does to sales.
- It records sales, not demand. A toy that was out of stock looks unpopular.
- The 25% leftover loss is my assumption. You can change it on the page.
- Stock is added up across all stores, and the file doesn't say when it was counted.
