# Test scenarios with the sample data
Load it: Products page > "Load sample data" (owner, empty catalogue) or run migration 014 and call load_sample_data. All names, barcodes and mobiles are fictional.

| # | Do this | Expected |
|---|---|---|
| 1 | Open Inventory | Sugar and Tea show Low stock; Milk and Detergent show Out of stock; others In stock |
| 2 | New Bill: type barcode 8901000000011 | Rice row added at ₹60 + 5% GST |
| 3 | Type the same barcode again | Quantity becomes 2 (no second row) |
| 4 | Add Biscuits x10, discount 10% | Line total = 10 x 10 = 100, less 10 = 90, plus 18% GST = 106.20 |
| 5 | Try 8901000000014 (Milk) | Refused: out of stock |
| 6 | Bill Rice x2 + Soap x1, Cash, Paid, customer 9000000011 | Total = 126 + 41.30 = 167.30 -> rounds to ₹167; stock Rice 118, Soap 63; customer history shows 1 bill |
| 7 | Reduce Tea by 1 (Damaged) | Tea 8, stays Low stock; movement history shows the reason |
| 8 | Customer page: search "rice", type quantity 3 in the box, press the plus | Cart shows Rice x3; typing a new quantity in the cart updates the total |
| 9 | Customer page: search "milk" | Shows Not available (no quantity shown) |
| 10 | Send a cash order | Owner's Orders page shows the full bill: items, prices, GST, totals |
| 11 | Customer offers ₹150 on a ₹167 cart; owner counters ₹160; customer accepts | Invoice shows a discount so the total is ₹160 |
| 12 | Suppliers > Rules and report > Load demo week | 2 paid, 1 duplicate blocked, 1 wrong amount flagged, 1 changed bank held, 1 stopped by weekly budget |
