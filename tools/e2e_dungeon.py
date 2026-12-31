# Browser test of a dungeon expedition: python3 tools/e2e_dungeon.py
import asyncio, os, sys
from playwright.async_api import async_playwright
PAGE = 'file://' + os.path.abspath('dist/index.html')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1360, 'height': 1000})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(PAGE); await pg.wait_for_timeout(300)
        await pg.click('#toCampaign'); await pg.fill('#cName', 'Barrow test'); await pg.press('#cName', 'Tab')
        for k in ['r:squire', 'r:reiver', 'r:hearthguard', 'r:stormpriest']: await pg.click(f'[data-pick="{k}"]')
        await pg.click('#cGo'); await pg.select_option('#tCtl', 'ai'); await pg.click('[data-dun="barrow"]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path='/tmp/dun1.png')
        for step in range(40):
            await pg.wait_for_timeout(150)
            if await pg.locator('#toTown').count():
                await pg.click('#toTown'); continue
            if await pg.locator('#speed').count():
                await pg.select_option('#speed', '0'); await pg.wait_for_timeout(300); continue
            if await pg.locator('#tNight').count(): print('back in town'); break
            room = (await pg.locator('.room h2').inner_text()) if await pg.locator('.room h2').count() else '?'
            if await pg.locator('#dFight').count(): print('fight in', room); await pg.click('#dFight'); continue
            if await pg.locator('#dSearch').count(): print('search', room); await pg.click('#dSearch'); continue
            done = 'Conquered' in (await pg.locator('.toolbar').inner_text()) or 'is won' in (await pg.locator('.log').first.inner_text())
            if done and await pg.locator('#dLeave').count(): print('leaving'); await pg.click('#dLeave'); continue
            # head for unexplored rooms first, else back towards the exit
            btns = pg.locator('[data-to]'); n = await btns.count(); texts = [await btns.nth(i).inner_text() for i in range(n)]
            k = next((i for i, t in enumerate(texts) if 'unexplored' in t), None)
            if k is None and done: k = next((i for i, t in enumerate(texts) if 'mouth' in t or 'antechamber' in t), 0)
            if k is None: k = 0
            print('move', room, '->', texts[k]); await btns.nth(k).click()
        await pg.screenshot(path='/tmp/dun2.png')
        print('chronicle:', (await pg.locator('.log').first.inner_text()).replace('\n', ' / ')[:600] if await pg.locator('.log').count() else '')
        print('errors:', errs or 'none'); await b.close(); sys.exit(1 if errs else 0)
asyncio.run(main())
