# Portfolio dataset and demonstration

The live portfolio uses fictional office-supplies products, partners, and warehouses tagged with `G02V1-`. Published screenshots and a supervised walkthrough are the demonstration channels. Keep both owner and operator credentials private. The existing Manager permissions include own-password changes and audit access.

## Production seed

Run only with the owner's authorization from the Stockify ERP project root. The script uses the existing ignored production environment and CA documented in the deployment guide. It checks the exact Supabase project ref, pooler and certificate, session identity, verified transport and PostgreSQL backend SSL. Its API target is the fixed Vercel production origin. [Deployment guide](DEPLOYMENT.md)

```powershell
npm.cmd run build -w @stockify/api
node scripts/portfolio/seed.mjs --production-stockify-erp-prod
```

The seed holds a session advisory lock so independent runs cannot overlap. A dedicated synthetic operator uses fresh in-memory credentials for each run. The script disables the operator and revokes its sessions when it finishes. The operator identity remains on the business documents for attribution. After a process interruption, run the same command. A new run rotates the operator password and revokes the previous sessions. It finds existing documents by exact tags, verifies creator identity, and confirms or posts only drafts.

All master data and business transactions go through the production Express API. The script verifies balances, posting sequences, movement deltas and references, document states, and exact-decimal finance amounts against its independent model. Finance reconciliation is organization-wide and requires that the purchasing and sales dataset is exclusively synthetic.

## Production evidence

| Evidence | Result on 11 December 2026 |
| --- | --- |
| Master records | 6 categories, 5 units, 24 products, 6 suppliers, 9 customers, 3 warehouses |
| Purchase orders | 3 confirmed, 3 partially received, 3 received, 6 posted receipts |
| Sales orders | 5 confirmed, 5 partially fulfilled, 5 fulfilled, 10 posted issues |
| Inventory | 6 opening-stock documents, 4 transfers, 3 adjustments, 72 balances, 99 movements |
| Dashboard | 6 low-stock products and 10 recent documents |
| Seed rerun | 0 business records created, 0 orders confirmed, 0 documents posted. Balances, movement count and finance totals matched the first run |
| Purchase finance | IDR 5,925,159.00 confirmed, IDR 3,035,949.75 received, IDR 2,889,209.25 outstanding |
| Sales finance | IDR 3,987,285.00 confirmed, IDR 1,877,898.50 issued, IDR 2,109,386.50 outstanding |

The reconciled period is 13 November through 11 December 2026 in Asia/Jakarta. The order-date series uses actual order calendar dates. Fulfillment remains in the posting period in which the API processed it. No business or audit timestamps are altered.

## Authenticated production walkthrough

On 11 December 2026, the owner signed in directly on the live deployment in an isolated Chrome Incognito window. The review exercised navigation and report filters against the existing dataset. The browser handled the credentials and session. The temporary window was closed after verification. [Live deployment](https://stockify-erp-three.vercel.app)

| Check | Observed result |
| --- | --- |
| Desktop and theme | Dashboard rendered at 1440 × 1080 in light and dark mode. Its posting chart displayed the receipt total for 11 December. |
| Product and inventory | The catalog and warehouse stock report displayed synthetic `G02V1-` records. |
| Purchasing and sales | The respective lists displayed 9 synthetic purchase orders and 15 synthetic sales orders. An order detail opened in each module. |
| Financial reporting | The Dashboard and Financial Summary both displayed the accepted receipt, issue, and outstanding totals for 13 November through 11 December 2026. |
| Mobile | At 390 × 844, the navigation drawer opened, navigated to Products, closed after selection, and returned to Dashboard. |

The seven authenticated captures were reviewed before publication. The owner greeting and account control were hidden in the browser for capture. Product, inventory, purchasing, and reporting values come from the live application. [Screenshot gallery](../README.md#screenshots)
