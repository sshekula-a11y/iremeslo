const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 600 }, deviceScaleFactor: 1 });
 for (const n of [1,2,3,4,5]) { await p.goto('file://' + process.argv[2] + `/b${n}.html`, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready);
   await p.screenshot({ path: process.argv[2] + `/banner-${n}.png`, clip: { x: 0, y: 0, width: 1200, height: 600 } }); }
 await b.close(); })();
