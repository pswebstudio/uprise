# UPRISE investment data setup

## CSV holdings import

Users can import a broker-exported CSV or use `public/templates/uprise-holdings-template.csv`.

Required columns:
- `symbol`: NSE/BSE ticker or broker symbol.
- `quantity`: positive quantity currently held.
- `averageBuyPrice`: positive average purchase price.

Optional columns:
- `companyName`: display name. Defaults to the symbol.
- `tradeDate`: purchase date in `YYYY-MM-DD` format. Defaults to the user's current date.

The importer creates one opening buy transaction per new symbol. It skips symbols already present in that user's portfolio rather than overwriting transactions or creating duplicate positions. Import is limited to 500 rows and 1 MB per file. Users should export holdings from their broker and verify the file before importing.

## Automatic Indian stock prices (optional)

UPRISE uses the IndianAPI Indian Stock Market API from the server only.

1. Create an account at https://indianapi.in/indian-stock-market.
2. Obtain an API key from the provider dashboard.
3. Add `INDIANAPI_API_KEY=your_key` to the server environment. Locally use `.env.local`; on Netlify add it under Site configuration > Environment variables.
4. Run the database migration from the repository root with `npx drizzle-kit migrate` (ensure `DIRECT_URL` is configured for the target database).\n5. Redeploy the application.
6. Open Investments and choose **Refresh prices**.

Never add this key to client-side code or commit it to Git.

The provider advertises a limited free starter credit allowance. UPRISE caches each symbol quote for five minutes to reduce usage. Free usage is not unlimited; quotas, response formats and pricing can change. The quote refresh is user-triggered, not a background live feed.

Review the provider's current terms and data-source terms before launching this feature publicly. General API permission does not automatically grant exchange market-data redistribution rights. NSE's market-data policy may require a separate agreement for redistribution. Do not treat this integration as a substitute for obtaining any exchange/vendor permission that applies to your use case.

References:
- https://indianapi.in/legal/terms
- https://indianapi.in/documentation/indian-stock-market
- https://indianapi.in/blog/get-your-api-key-and-make-your-first-call
- https://www.nseindia.in/static/market-data/nse-data-policy

Prices are informational and may be delayed or stale, especially outside market hours. UPRISE records when it fetched the provider response; this is not a guarantee of the exchange's last-trade timestamp. Manual price entry remains available when a quote is unavailable.
