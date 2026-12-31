# Browser smoke test of the built page: python3 tools/e2e.py [path-to-index.html]
import asyncio, json, random, sys
from playwright.async_api import async_playwright
PAGE = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else __import__('os').path.abspath('dist/index.html'))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1360, 'height': 950})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(PAGE); await pg.wait_for_timeout(400)
        # 1. builder: make a character, export it, take it into battle
        await pg.click('#newPc'); await pg.fill('#bName', 'Wren of the Reeds'); await pg.press('#bName', 'Tab')
        for k, n in [('a:agility', 2), ('s:dodge', 1), ('s:h1', 1)]:
            for _ in range(n): await pg.click(f'[data-st="{k}"][data-d="1"]')
        await pg.select_option('#bWeap', 'shortsword'); await pg.click('#bAddW')
        strip = await pg.locator('.xpstrip').inner_text(); assert '40' in strip, strip
        await pg.click('#bExport'); data = json.loads(await pg.locator('#mTxt').input_value()); assert data['characters'][0]['name'] == 'Wren of the Reeds'
        await pg.click('#mClose'); await pg.click('#bFight'); await pg.wait_for_timeout(200)
        # 2. a human-controlled battle played by a clicking bot, with a fixed seed
        await pg.click('[data-sc="i-goblins"]'); await pg.click('summary:has-text("Replay a battle")'); await pg.fill('#seed', '424242'); await pg.press('#seed', 'Tab')
        await pg.click('#begin'); await pg.select_option('#speed', '0')
        prefs = ['Accept', 'Go berserk', 'Spend 2 stamina', 'Attack', 'Off-hand', 'Charge', 'Move', 'Parry', 'Shield', 'Dodge', 'Defend', 'Take it', 'Press', 'Strike with all your might', 'Succeed', 'End turn']
        for _ in range(4000):
            await pg.wait_for_timeout(30)
            if await pg.locator('.banner').count(): break
            if await pg.locator('#cancelT').count():
                t = pg.locator('.tok.tgt')
                if await t.count():
                    bb = await t.first.bounding_box(); await pg.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); continue
                c = pg.locator('.cell.reach'); n = await c.count()
                if n:
                    # move towards the nearest foe, like a sensible player
                    k = await pg.evaluate('''() => { const cells=[...document.querySelectorAll('.cell.reach')]; const foes=[...document.querySelectorAll('.tok .ring')].filter(r=>r.getAttribute('fill').includes('foe')).map(r=>[+r.getAttribute('cx'),+r.getAttribute('cy')]);
                      let best=0,bd=1e9; cells.forEach((el,i)=>{const x=+el.getAttribute('x')+20,y=+el.getAttribute('y')+20; for(const [fx,fy] of foes){const d=Math.max(Math.abs(fx-x),Math.abs(fy-y)); if(d<bd){bd=d;best=i;}}}); return best; }''')
                    await c.nth(k).click(force=True); continue
                await pg.click('#cancelT'); continue
            if await pg.locator('#castGo').count(): await pg.click('#castGo'); continue
            btns = pg.locator('#promptBox button:not([disabled])'); n = await btns.count()
            if not n: continue
            texts = [await btns.nth(k).inner_text() for k in range(n)]
            pick = next((k for key in prefs for k, t in enumerate(texts) if t.startswith(key)), 0)
            await btns.nth(pick).click()
        banner = await pg.locator('.banner').inner_text() if await pg.locator('.banner').count() else 'NO RESULT: ' + (await pg.locator('#log').inner_text())[-400:] + ' || PROMPT: ' + (await pg.locator('#promptBox').inner_text())[:300]
        seed = await pg.locator('#seedTag').inner_text()
        print('battle:', banner.split('\n')[0], '|', seed)
        # 3. batch simulation
        await pg.click('#back'); await pg.click('#sim100'); await pg.wait_for_selector('text=100 battles in', timeout=120000)
        print('batch:', (await pg.locator('.res').inner_text()).replace('\n', ' ')[:120])
        print('errors:', errs or 'none'); await b.close()
        sys.exit(1 if errs else 0)
asyncio.run(main())
