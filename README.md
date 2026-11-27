# 전세 vs. 월세

A browser calculator for comparing the effective monthly costs of two Korean rental arrangements. Enter the 전세 (jeonse) deposit and the annual return you could earn on your savings. Set the 월세 (wolse) deposit and monthly rent independently using the two sliders, or type the exact amounts from an offer. [Open the calculator](https://jinshil.github.io/jeonse-vs-wolse/)

## How the comparison works

The calculator assumes that you fund both deposits from savings and receive them back in full. The example starts with a ₩300,000,000 전세 deposit, a 4% annual savings return, a ₩150,000,000 월세 deposit, and ₩750,000 in monthly rent.

| Monthly amount | Calculation using annual percentages |
| --- | --- |
| 전세 cost | 전세 deposit × savings return ÷ 1,200 |
| 월세 cost | 월세 deposit × savings return ÷ 1,200 + selected monthly rent |

In the example, 전세 costs ₩1,000,000 per month and 월세 costs ₩1,250,000. Keeping the 월세 deposit fixed and lowering monthly rent to ₩500,000 brings the two options to break-even. Below that rent, 월세 is cheaper. The verdict compares totals rounded to whole won.

The deposit slider starts with ₩1,000,000 steps and the monthly rent slider with ₩10,000 steps. Entering a larger amount expands that slider’s range. Typed amounts are compared to the exact won.

## Local preview and tests

From the repository root, start a static server and open [the local calculator](http://localhost:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Run the calculation tests with Node.js 24 using `node --test`.

## GitHub Pages

In the repository’s **Settings → Pages**, select **Deploy from a branch**, choose **main** and **/(root)**, and save. Push updates with `git push origin main`. The HTML, CSS, and JavaScript are served directly from the repository root and use relative asset paths. [GitHub Pages publishing settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
