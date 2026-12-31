# Browser test of the campaign loop: python3 tools/e2e_campaign.py
import asyncio, os, sys
from playwright.async_api import async_playwright
PAGE = 'file://' + os.path.abspath('dist/index.html')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1360, 'height': 1000})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(PAGE); await pg.wait_for_timeout(300)
        await pg.click('#toCampaign'); await pg.fill('#cName', 'Test company'); await pg.press('#cName', 'Tab')
        for k in ['r:squire', 'r:reiver', 'r:stormpriest']: await pg.click(f'[data-pick="{k}"]')
        await pg.click('#cGo'); await pg.wait_for_timeout(200)
        print('town:', (await pg.locator('.toolbar').inner_text()).replace('\n', ' '))
        await pg.select_option('#tCtl', 'ai')
        for fight in ['i-goblins', 'i-wolves']:
            await pg.click(f'[data-go="{fight}"]'); await pg.select_option('#speed', '0')
            await pg.wait_for_selector('#toTown', timeout=90000); await pg.click('#toTown'); await pg.wait_for_timeout(200)
            print('after', fight, '|', (await pg.locator('.log').first.inner_text()).split('\n')[0][:160])
        party = await pg.locator('.party').inner_text()
        print('party:', ' | '.join(l for l in party.split('\n') if 'HP' in l or 'XP' in l or 'wound' in l.lower())[:400])
        # rest, bandage, train
        await pg.click('#tNight'); await pg.wait_for_timeout(100)
        bt = pg.locator('[data-bandage]:not([disabled])')
        if await bt.count(): await bt.first.click(); await pg.wait_for_timeout(100)
        tr = pg.locator('[data-train]:not([disabled])')
        if await tr.count():
            await tr.first.click(); await pg.wait_for_timeout(200)
            minus_locked = await pg.locator('[data-st="a:might"][data-d="-1"]').is_disabled()
            await pg.click('[data-st="s:athletics"][data-d="1"]')
            print('training: might locked =', minus_locked, '|', (await pg.locator('.xpstrip').inner_text()).replace('\n', ' ')[:80])
            await pg.click('#bTrainDone'); await pg.wait_for_timeout(200)
        print('chronicle:', (await pg.locator('.log').first.inner_text()).replace('\n', ' / ')[:500])
        # reload and continue
        await pg.reload(); await pg.wait_for_timeout(300); await pg.click('#toCampaign'); await pg.click('[data-open]'); await pg.wait_for_timeout(200)
        print('reloaded:', (await pg.locator('.toolbar').inner_text()).replace('\n', ' '))
        await pg.screenshot(path='/tmp/town.png', full_page=False)
        print('errors:', errs or 'none'); await b.close(); sys.exit(1 if errs else 0)
asyncio.run(main())
