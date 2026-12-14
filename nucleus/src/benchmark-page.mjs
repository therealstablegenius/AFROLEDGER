// /benchmark: how AfroLedger's $14 trillion reparative benchmark is calculated. Static, no scripts.
export const benchmarkHtml = () => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>How the $14 trillion benchmark is calculated | AfroLedger</title>
<meta name="description" content="AfroLedger's $14 trillion benchmark is based on the economic damages of American chattel slavery and its generational consequences, not on an arbitrary cryptocurrency price.">
<style>
:root{color-scheme:dark;--bg:#0f1c17;--panel:#17271f;--panel2:#1d3128;--gold:#e7c878;--gold2:#f3dc9f;--muted:#b9cbc0;--line:#33483d;--white:#f7f4e9;--warn:#3a2a10}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--white);font:17px/1.6 system-ui,-apple-system,Segoe UI,sans-serif}
a{color:var(--gold2)}a:focus-visible{outline:3px solid var(--gold2);outline-offset:2px}
header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px clamp(16px,5vw,64px);border-bottom:1px solid var(--line);flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:12px;font-weight:800;letter-spacing:2px;color:var(--white);text-decoration:none}.brand small{display:block;color:var(--muted);font-size:10px;letter-spacing:3px}
.mark{display:grid;place-items:center;width:42px;height:42px;border:1px solid var(--gold);border-radius:50%;color:var(--gold);font-size:22px}
main{max-width:820px;margin:auto;padding:24px clamp(16px,4vw,40px) 40px}
.eyebrow{font-size:11px;font-weight:800;color:var(--gold);letter-spacing:1.6px;text-transform:uppercase}
h1{font-size:clamp(32px,5.5vw,52px);line-height:1.08;letter-spacing:-1px;margin:12px 0}
h2{font-size:23px;margin:34px 0 10px;color:var(--gold2)}p,li{color:var(--muted)}strong,b{color:var(--white)}
.lead{font-size:19px;color:var(--white)}
.note{background:var(--warn);border:1px solid #6b5426;color:var(--gold2);border-radius:12px;padding:12px 16px;font-size:15px}
table{width:100%;border-collapse:collapse;margin:12px 0;font-size:16px;background:var(--panel);border:1px solid var(--line);border-radius:12px;overflow:hidden}
td,th{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line)}th{color:var(--gold);font-size:12px;letter-spacing:1px;text-transform:uppercase}td:last-child{color:var(--white);font-weight:650}
.formula{font:700 clamp(22px,4vw,30px)/1.2 ui-monospace,Menlo,monospace;color:var(--gold);background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px;text-align:center;margin:14px 0}
ul{padding-left:20px}li{margin:6px 0}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px;margin:14px 0}
footer{color:var(--muted);font-size:13px;padding:24px 0;border-top:1px solid var(--line);margin-top:36px}
</style></head><body>
<header><a class="brand" href="/"><div class="mark" aria-hidden="true">&#9675;</div><div>THE NUCLEUS<small>AFROLEDGER MARKETPLACE</small></div></a><a href="/">Back to the marketplace</a></header>
<main>
<p class="eyebrow">AfroLedger economics</p>
<h1>How AfroLedger's $14 trillion benchmark is calculated</h1>
<p class="lead">AfroLedger's $14 trillion benchmark is based on the economic damages of American chattel slavery and its generational consequences, not on an arbitrary cryptocurrency price.</p>
<p class="note">This benchmark is an aspirational reparative objective. It is not an independently appraised cryptocurrency valuation, a price, or a guaranteed redeemable asset.</p>

<h2>1. The historical economic calculation</h2>
<p>Economists William Darity Jr. and A. Kirsten Mullen built a reparations framework on the cumulative intergenerational wealth lost by descendants of people enslaved in the United States. Their research estimates that closing the racial wealth gap would take about $14 trillion to $14.3 trillion.</p>
<p>AfroLedger uses that figure, rounded to $14 trillion.</p>
<table><thead><tr><th>Economic factor</th><th>Amount</th></tr></thead><tbody>
<tr><td>Estimated eligible descendants</td><td>about 40 million</td></tr>
<tr><td>Average per-person wealth disparity</td><td>about $350,000</td></tr>
<tr><td>Total economic disparity</td><td>about $14 trillion</td></tr>
</tbody></table>
<p>Darity and Mullen's own count of about 41 million descendants gives their $14.3 trillion figure.</p>
<p>An independent estimate lands in the same place. Economist Thomas Craemer (<em>Social Science Quarterly</em>, 2015) valued the unpaid labor of enslaved people in the United States at $5.9 trillion to $14.2 trillion in 2009 dollars.</p>

<h2>2. The historical justification</h2>
<p>The AfroLedger framework accounts for four categories of economic harm:</p>
<ul>
<li><b>Uncompensated labor (L):</b> generations of forced labor without wages.</li>
<li><b>Lost capital (C):</b> inheritance that could not be passed to descendants, and the generational investment growth that never occurred.</li>
<li><b>Lost economic opportunity (O):</b> discrimination in employment, education and business ownership.</li>
<li><b>Property deprivation (D):</b> land dispossession, redlining and discriminatory lending.</li>
</ul>
<p>The general damages formula is:</p>
<p class="formula">R = L + C + O + D &minus; A</p>
<p>where R is restitution owed and A is restitution already received. Each harm is counted once, to avoid double-counting.</p>
<p>These harms span more than four centuries, from enslaved Africans brought to this land in the 1500s through chattel slavery and the discrimination that followed.</p>

<h2>3. How the benchmark relates to AfroKoin</h2>
<p>AfroKoin has a fixed supply of 100,000 AFK. Each AFK represents an equal share of the reparative benchmark:</p>
<table><thead><tr><th>AFK amount</th><th>Share of the benchmark</th></tr></thead><tbody>
<tr><td>1 AFK</td><td>1 in 100,000</td></tr>
<tr><td>0.1 AFK</td><td>1 in 1 million</td></tr>
<tr><td>0.01 AFK</td><td>1 in 10 million</td></tr>
<tr><td>0.001 AFK</td><td>1 in 100 million</td></tr>
<tr><td>0.0001 AFK</td><td>1 in 1 billion</td></tr>
<tr><td>0.00000001 AFK</td><td>1 in 10 trillion</td></tr>
</tbody></table>
<p>These shares describe AfroKoin's place in the reparative objective. They are not prices, market values or promises of payment.</p>
<div class="card"><p><b>Founding reference.</b> AfroLedger sets a founding reference of $140 million per AFK: the $14 trillion reparations funding target divided by 100,000 planned AFK. At that benchmark, $1.40 corresponds to 0.00000001 AFK before fees. This reference is a planning measure. Live purchases, cash redemption and market prices are separate from the target. Assess progress through enterprise funds actually received, amounts distributed and household outcomes.</p></div>

<h2>4. The AfroLedger economic philosophy</h2>
<p>Rather than assign AfroKoin an arbitrary starting price, AfroLedger anchors it to a benchmark grounded in centuries of economic injustice.</p>
<p>AfroLedger is reparations built through enterprise. It is for descendants of people enslaved in America, it is funded by the community's own economic activity, and it asks nothing of anyone else.</p>
<p>The historical research sets the $14 trillion objective. AfroLedger adopts it as an aspirational benchmark for what the community is working to rebuild.</p>

<h2>Sources</h2>
<ul>
<li>William Darity Jr. and A. Kirsten Mullen, <a href="https://uncpress.org/9781469654973/from-here-to-equality/">From Here to Equality: Reparations for Black Americans in the Twenty-First Century</a> (UNC Press), and their later wealth-gap estimates, including <a href="https://www.irp.wisc.edu/resource/william-darity-jr-and-kirsten-mullen-on-why-its-time-to-pay-reparations-to-black-americans/">their interview with the University of Wisconsin&ndash;Madison Institute for Research on Poverty</a> and <a href="https://doi.org/10.1257/jep.36.2.99">"The Cumulative Costs of Racism and the Bill for Black Reparations," Journal of Economic Perspectives (2022)</a>.</li>
<li>Thomas Craemer, <a href="https://doi.org/10.1111/ssqu.12151">"Estimating Slavery Reparations: Present Value Comparisons of Historical Multigenerational Reparations Policies," Social Science Quarterly 96, no. 2 (2015)</a>.</li>
</ul>
<footer>The Nucleus by AfroLedger. Planning objectives are not current financial results, certified valuations or offers to invest. Framework dated December 14, 2026.</footer>
</main></body></html>`;
