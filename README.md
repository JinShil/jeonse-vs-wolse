# 전세 vs. 월세

A browser calculator for comparing the effective monthly costs of two Korean rental arrangements. Enter the 전세 (jeonse) deposit, the annual return you could earn on that money, and the annual rate used to convert deposit into rent. Move the slider to see the 월세 (wolse) deposit, monthly payment, and savings. [Open the calculator](https://jinshil.github.io/jeonse-vs-wolse/)

## How the comparison works

The calculator assumes that you fund both deposits from savings and receive them back in full. The example starts with a ₩300,000,000 전세 deposit, a 4% annual savings return, and a 6% annual conversion rate.

| Monthly amount | Calculation using annual percentages |
| --- | --- |
| 전세 cost | 전세 deposit × savings return ÷ 1,200 |
| 월세 rent | (전세 deposit − 월세 deposit) × conversion rate ÷ 1,200 |
| 월세 cost | 월세 deposit × savings return ÷ 1,200 + monthly rent |

At a 50% deposit share, the example produces ₩750,000 in rent. The monthly totals are ₩1,000,000 for 전세 and ₩1,250,000 for 월세, so 전세 saves ₩250,000 per month. The verdict compares totals rounded to whole won.

The slider treats the full 전세 deposit as the zero-rent endpoint. Below that deposit, a higher savings return favors 월세 and a higher conversion rate favors 전세. Equal rates give a tie throughout.

## Local preview and tests

From the repository root, start a static server and open [the local calculator](http://localhost:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Run the calculation tests with Node.js 24 using `node --test`.

## GitHub Pages

In the repository’s **Settings → Pages**, select **Deploy from a branch**, choose **main** and **/(root)**, and save. Push updates with `git push origin main`. The HTML, CSS, and JavaScript are served directly from the repository root and use relative asset paths. [GitHub Pages publishing settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
