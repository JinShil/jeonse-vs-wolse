# 전세 vs. 월세

A browser calculator for comparing the net monthly costs of two Korean rental arrangements. Enter the 전세 (jeonse) deposit and the annual percentage yield (APY) on your savings. Set the 월세 (wolse) deposit and monthly rent independently using the two sliders, or type the exact amounts from an offer. [Open the calculator](https://jinshil.github.io/jeonse-vs-wolse/)

## How the comparison works

The calculator assumes that you receive both deposits back in full. The Financial system section sets the available cash, annual loan rate, and savings APY for both options. Each option borrows any shortfall with an interest-only loan and invests any cash left after the deposit at the savings APY. The 전세 and 월세 panels each show the loan needed, cash left to invest, and monthly interest paid and earned. The example starts with a ₩500,000,000 전세 deposit, a 3.5% APY, ₩300,000,000 in available cash, a 5% annual loan rate, a ₩150,000,000 월세 deposit, and ₩750,000 in monthly rent.

The calculator saves your inputs in your browser. If you saved a loan amount in an earlier version, the calculator subtracts that amount from your larger deposit to infer your available cash, with a minimum of ₩0.

For amount and rate fields, press Enter or move focus to save an edit. Press Escape to restore the value the field had when you focused it.

| Amount | Calculation using annual rates as percentages |
| --- | --- |
| Loan needed | Deposit minus available cash, with a minimum of ₩0 |
| Cash left to invest | Available cash minus deposit, with a minimum of ₩0 |
| Monthly loan interest | Loan needed × annual loan rate ÷ 1,200 |
| Monthly investment interest | Cash left to invest × savings APY ÷ 1,200 |
| Net monthly cost | Monthly rent + monthly loan interest − monthly investment interest |

In the example, 전세 borrows ₩200,000,000 and pays ₩833,333 per month in interest. 월세 invests the remaining ₩150,000,000 and earns ₩437,500 per month, bringing its net monthly cost to ₩312,500. Keeping the 월세 deposit fixed and raising monthly rent to ₩1,270,833 brings the two options to break-even. Below that rent, 월세 is cheaper. The calculator rounds interest to whole won before subtracting earnings from costs.

The 월세 deposit slider ends at the 전세 deposit and moves in ₩1,000,000 steps, with a shorter final step when needed. The monthly rent slider ends at twice the monthly interest on the 전세 deposit, rounded up to a ₩10,000 increment with a ₩10,000 minimum. When APY is zero or unavailable, the rent slider uses the 3.5% example APY to set its range. You can type an exact amount above either slider’s limit.

The Break even buttons solve for the 월세 deposit or monthly rent while holding the other value fixed. They fill in an exact whole-won amount when the displayed monthly costs can be made equal. The amount can fall between slider ticks.

## Residential brokerage fees

Each lease shows the tenant’s one-time brokerage fee before VAT using Korea’s national residential lease caps. For 전세, the transaction amount is the deposit. For 월세, it is the deposit plus 100 times monthly rent. If that sum is below ₩50,000,000, the calculator uses 70 times monthly rent instead. The applicable city or provincial ordinance sets the local ceiling within the national limits. [Article 20 and Appendix 1 schedule](https://www.myhome.go.kr/hws/portal/cont/selectHouseBrokerageFeeView.do)

The default rate follows the transaction bracket. You can enter a negotiated rate and clear it to restore the default. The calculator applies the bracket’s rate ceiling and any fixed fee cap, then rounds down to whole won. At the opening values, both rates default to 0.3%, resulting in a ₩1,500,000 fee for 전세 and ₩675,000 for 월세.

## Local preview and tests

From the repository root, start a static server and open [the local calculator](http://localhost:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Run the calculation tests with Node.js 24 using `node --test`.

## GitHub Pages

In the repository’s **Settings → Pages**, select **Deploy from a branch**, choose **main** and **/(root)**, and save. Push updates with `git push origin main`. The HTML, CSS, and JavaScript are served directly from the repository root and use relative asset paths. [GitHub Pages publishing settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
