# 전세 vs. 월세

A browser calculator for comparing the net monthly costs of two Korean rental arrangements. Enter the 전세 (jeonse) deposit and the annual percentage yield (APY) on your savings. Set the 월세 (wolse) deposit and monthly rent independently using the two sliders, or type the exact amounts from an offer. [Open the calculator](https://jinshil.github.io/jeonse-vs-wolse/)

## How the comparison works

The calculator assumes that you receive both deposits back in full. The Financial system section sets available cash, the annual loan rate, the before-tax savings APY, and both tax rates. Each option borrows any shortfall with an interest-only loan and invests any cash left after the deposit at the savings APY. The 전세 and 월세 panels each show the loan needed, cash left to invest, monthly loan interest, and after-tax savings interest. The example starts with a ₩500,000,000 전세 deposit, a 3.5% APY, ₩300,000,000 in available cash, a 5% annual loan rate, a ₩150,000,000 월세 deposit, and ₩750,000 in monthly rent.

The calculator saves your inputs in your browser. If you saved a shared lease term in an earlier version, both cards start with that value. If you saved a loan amount in an earlier version, the calculator subtracts that amount from your larger deposit to infer your available cash, with a minimum of ₩0.

Press Enter or move focus to save an input edit. Press Escape to restore the value the field had when you focused it.

| Amount | Calculation |
| --- | --- |
| Loan needed | Deposit minus available cash, with a minimum of ₩0 |
| Cash left to invest | Available cash minus deposit, with a minimum of ₩0 |
| Monthly loan interest | Loan needed × annual loan rate ÷ 1,200 |
| Monthly investment interest after tax | Cash left to invest × savings APY ÷ 1,200 × (1 − withholding rate ÷ 100) |
| Estimated monthly rent credit | min(12 × monthly rent, ₩10,000,000) × rent credit rate ÷ 1,200 |
| Monthly brokerage share | One-time brokerage fee ÷ that lease’s term in months |
| Net monthly cost | Monthly rent + monthly loan interest + monthly brokerage share − monthly after-tax investment interest − monthly rent credit |

The interest withholding rate defaults to 15.4% for ordinary bank interest, including 14% national income tax and 1.4% local income tax. [National Tax Service rates](https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7703) · [Local Tax Act, Article 103-13](https://www.law.go.kr/LSW/lsLawLinkInfo.do?chrClsCd=010202&lsJoLnkSeq=1000226093)

The 2026 월세 tax credit defaults to 15% for eligible renters. Qualifying renters with gross pay of up to ₩55 million and comprehensive income of up to ₩45 million can enter 17%. Enter 0% if ineligible. The estimate assumes a full year at the entered rent and enough income tax to claim the credit. It averages the annual credit over 12 months. [National Tax Service eligibility and limits](https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=239025&mi=6596)

In the example, 전세 borrows ₩200,000,000 and pays ₩833,333 per month in interest. Its brokerage fee adds ₩62,500 per month over the default 24-month term, for a net monthly cost of ₩895,833. 월세 earns ₩370,125 per month after tax on the cash left to invest, has an estimated monthly tax credit of ₩112,500, and adds ₩28,125 per month in brokerage. Its net monthly cost is ₩295,500. With the 월세 deposit held fixed, the options have the same monthly cost at ₩1,355,267 in rent. The calculator rounds interest, the estimated credit, and the monthly brokerage shares to whole won before combining them.

The 월세 deposit slider ends at the 전세 deposit and moves in ₩1,000,000 steps, with a shorter final step when needed. The monthly rent slider ends at twice the monthly interest on the 전세 deposit, rounded up to a ₩10,000 increment with a ₩10,000 minimum. When APY is zero or unavailable, the rent slider uses the 3.5% example APY to set its range. You can type an exact amount above either slider’s limit.

The Match costs buttons solve for either deposit or the 월세 rent while holding the other entries fixed. They recalculate the applicable brokerage fee for the new rent or deposit and fill in a whole-won amount when the displayed monthly costs can be made equal. When adjusting a 월세 value, the amount can fall between slider ticks or above the slider limit.

## Residential brokerage fees

Each lease shows the tenant’s one-time brokerage fee before VAT using Korea’s national residential lease caps. For 전세, the transaction amount is the deposit. For 월세, it is the deposit plus 100 times monthly rent. If that sum is below ₩50,000,000, the calculator uses 70 times monthly rent instead. The applicable city or provincial ordinance sets the local ceiling within the national limits. [Article 20 and Appendix 1 schedule](https://www.myhome.go.kr/hws/portal/cont/selectHouseBrokerageFeeView.do)

The default rate follows the transaction bracket. You can enter a negotiated rate and clear it to restore the default. The calculator applies the bracket’s rate ceiling and any fixed fee cap, then rounds down to whole won. At the opening values, both rates default to 0.3%, resulting in a ₩1,500,000 fee for 전세 and ₩675,000 for 월세. Each lease card has an adjustable term, set to 24 months by default.

## Local preview and tests

From the repository root, start a static server and open [the local calculator](http://localhost:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Run the calculation tests with Node.js 24 using `node --test`.

## GitHub Pages

In the repository’s **Settings → Pages**, select **Deploy from a branch**, choose **main** and **/(root)**, and save. Push updates with `git push origin main`. The HTML, CSS, and JavaScript are served directly from the repository root and use relative asset paths. [GitHub Pages publishing settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
