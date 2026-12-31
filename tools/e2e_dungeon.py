# Browser test of dungeon expeditions with challenges: python3 tools/e2e_dungeon.py [dungeon]
import asyncio, os, sys
from playwright.async_api import async_playwright
PAGE = 'file://' + os.path.abspath('dist/index.html')
DUN = sys.argv[1] if len(sys.argv) > 1 else 'barrow'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1400, 'height': 1000})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(PAGE); await pg.wait_for_timeout(300)
        await pg.click('#toCampaign'); await pg.fill('#cName', 'Challenge test'); await pg.press('#cName', 'Tab')
        for k in ['r:squire', 'r:scout', 'r:hearthguard', 'r:heir']: await pg.click(f'[data-pick="{k}"]')
        await pg.click('#cGo'); await pg.select_option('#tCtl', 'ai'); await pg.click(f'[data-dun="{DUN}"]'); await pg.wait_for_timeout(200)
        searched = set(); talked = {}; ambushed = set(); did = set(); shots = 0
        async def has(sel): return await pg.locator(sel).count() > 0
        for step in range(90):
            await pg.wait_for_timeout(120)
            if await has('#toTown'): await pg.click('#toTown'); continue
            if await has('#speed'): await pg.select_option('#speed', '0'); await pg.wait_for_timeout(300); continue
            if await has('#tNight'): print('back in town'); break
            if await has('[data-approach]'): print('approach carefully'); await pg.click('[data-approach="1"]'); continue
            if await has('#dCareful') and not await pg.is_checked('#dCareful'): await pg.check('#dCareful')
            room = await pg.locator('.room h2').inner_text()
            if shots < 3 and room not in did: did.add(room); await pg.screenshot(path=f'/tmp/ch{shots}.png'); shots += 1
            if await has('#dFree'): print('free from trap'); await pg.click('#dFree'); continue
            if await has('#pSpeak') and talked.get(room, 0) < 3:
                talked[room] = talked.get(room, 0) + 1
                if await has('#pRead'): print('read', room); await pg.click('#pRead'); continue
                print('speak', room); await pg.click('#pSpeak'); continue
            if await has('#dFight'):
                if await has('#dAmbush') and room not in ambushed: ambushed.add(room); print('ambush', room); await pg.click('#dAmbush'); continue
                print('fight', room); await pg.click('#dFight'); continue
            if await has('[data-disarm]'): print('disarm'); await pg.click('[data-disarm]'); continue
            if await has('[data-pick]'): print('pick lock', room); await pg.locator('[data-pick]').first.click(); continue
            if await has('[data-force]'): print('force', room); await pg.locator('[data-force]').first.click(); continue
            if room not in searched and await has('#dSearch'): searched.add(room); print('search', room); await pg.click('#dSearch'); continue
            done = 'won' in (await pg.locator('.dmap').inner_html())
            if done and await has('#dLeave'): print('leaving'); await pg.click('#dLeave'); continue
            if await has('[data-scout]') and step % 3 == 0: print('scout'); await pg.locator('[data-scout]').first.click(); continue
            btns = pg.locator('[data-to]:not([disabled])'); n = await btns.count(); texts = [await btns.nth(i).inner_text() for i in range(n)]
            k = next((i for i, t in enumerate(texts) if 'unexplored' in t), None)
            if k is None: k = next((i for i, t in enumerate(texts) if '(foes)' in t), None)
            if k is None and done: k = next((i for i, t in enumerate(texts) if 'mouth' in t or 'antechamber' in t or 'reed path' in t), 0)
            if k is None: k = (step // 2) % max(n, 1)
            print('move', room, '->', texts[k]); await btns.nth(k).click()
        log = await pg.locator('.log').first.inner_text() if await has('.log') else ''
        print('chronicle:', log.replace('\n', ' / ')[:500])
        print('errors:', errs or 'none'); await b.close(); sys.exit(1 if errs else 0)
asyncio.run(main())
