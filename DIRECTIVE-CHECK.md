# Check against the directive and the warehouse manual

Checked: Chereta 2.0 as received, and version 3.0 after the changes.

Sources
- Draft Customs Goods Disposal Directive No. ---/2019 E.C., issued under Customs Proclamation 859/2006 Art. 180(2). **It has no number, date or signature.** It would replace Directive 167/2012 when signed and posted (Art. 16-18).
- Government Customs Warehouse Manual, letter 4/1530/14 of Ginbot 5, 2014 E.C. (36 pages, scanned; read with Amharic text recognition and checked against the page images of the forms).

This is a technical check, not legal advice.

## Auction rules

| Article | Rule | Before | Now |
|---|---|---|---|
| 4(3), 11(4)(6)(9) | Auction without a starting price | Not possible | Added, no bid security, live only |
| 4(5)-(8) | Currency, gold, heritage items are transferred, not auctioned | Could be auctioned | Blocked; gold only with the National Bank's refusal letter |
| 5(3), 12(5) | Importer clears the goods before they leave: sale cancelled, money returned | Missing after the closing | "Release to importer" |
| 6(1) | Notice content: model, quantity, weight, year, origin, serial no., condition, opening, viewing, right to cancel | Mostly free text | Separate fields, full notice on every lot and in print |
| 6(3) | 7 working days' notice, 5 for a second sale | Weekends skipped, holidays not, UTC time | Holidays (Proclamation 1334/2024), Addis Ababa time, full days before the opening day |
| 6(5)1(a) | TIN and a **renewed** licence | Number only | Valid-until date checked |
| 6(5)1(b) | Vehicles: any Ethiopian over 18 | TIN was demanded | Declaration of age and citizenship only |
| 6(5)2-3 | Bid security 30% | **5%** | 30%, fixed when the notice is published |
| 6(6)1-3 | Staff, owner, conflict of interest excluded | Only staff accounts | Owner blocked by TIN or name; bidder declares the rest |
| 6(6)9 | Two forfeits **at one branch** in a budget year: one-year ban everywhere | Counted across all branches | Counted per branch |
| 7(4) | All offers announced at the opening | Only the winning price | Shown to everyone who took part |
| 7(6) | Equal offers: re-bid **not less than** the first | Had to be higher | Equal amount accepted |
| 7(7) | Branch **manager** approves | Any branch login | Manager duty only |
| 7(8), form 04 | Winner notice | Winner not named | Public after approval, printable |
| 7(12) | Complaint within 3 working days **of the winner notice** | From the closing | From the notice |
| 8 | Sealed box | Administrators could see offers early | Hidden from every screen until the opening |
| 9(1), 10(2) | Two bidders in auctions and special sales | Applied to sealed tenders, **not** to special sales | As written |
| 10 | Special sale up to 300,000, no licence up to 100,000, paid at once | Limits only; full notice forced; no reason asked | Legal reason and manager needed, no minimum notice, one working day to pay |
| 11(2)-(9) | Starting price from CIF, duty and tax, FOB; three rounds; CIF less 30%; market price | Typed by hand | Calculated on the server |
| 12(1) | 3 working days; 7 more **by the manager for a reason** | **The buyer could extend alone** | Buyer asks, manager decides, once |
| 12(2) | Unpaid: security forfeited, goods **go back on sale** | Passed to the next bidder | Back to stock, "Sell again" |
| 12(3) | Without a starting price: second highest bidder | Same as all others | Only in this case |
| 12(4) | Storage rent after the deadline; all money lost after 15 working days | Rent began after 15 days; forfeit possible any day | Rent from the collection day; forfeit only after 15 working days |
| 12(8)-(9) | Abandoned goods: the rest belongs to the owner for 6 months | Missing | Calculated and tracked |
| 17 | Old cases follow the old directive | - | Announced sales keep their old bid security. Other rules apply to all sales: finish running sales before upgrading, or ask Legal |

Already correct: document fee 400 ETB, no late offers, no changes after the opening, security counted toward the price, refunds to losers, audit log.

## Warehouse (manual, and Art. 4, 12(6)-(7), 14-15)

Version 2.0 had no warehouse. Added: receiving with the fields of form 09 and the codes of form 08, bin card, shelf, counts with differences, legal hold (Art. 14(8)), transfer to state enterprises (10 working days, then cancelled), government offices, charities, National Bank, heritage authority, destruction with a witness, return to the owner, form 01, 03, 04, 05 print-outs, and a list for Excel with the vehicle columns of form 07. Not built: form 06 (humanitarian transfers, monthly) and splitting one item into several sales.

## Questions for the Legal Department

1. **Which text is in force?** Until the draft is signed, Directive 167/2012 applies. If its figures differ, enter them in Settings; the Directive check page will then show them as different.
2. **Online offers.** Art. 7-8 describe a stamped paper document and a physical box. Is an online offer equal to a sealed envelope?
3. **15 working days (12(4)).** Counted here from the end of the collection period, which is better for the buyer. The text could also mean from the payment.
4. **"Immediately" (10(3)).** Set to one working day.
5. **VAT.** The starting price excludes VAT (Art. 2(9)). The draft does not say who adds it to the winning price; the system shows this but does not calculate it.
6. **Paid but not collected.** Counted as a forfeit for the one-year ban.
7. **Partner organizations.** Art. 3 covers goods of the Commission only. Sales by other bodies need their own legal basis.
8. **Storage rent.** The tariff is not in the draft; it is 0 until it is entered.
9. **Buyer fee.** The draft has none. Keep it at 0.
