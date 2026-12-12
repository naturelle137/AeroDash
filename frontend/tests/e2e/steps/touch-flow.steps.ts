import { writeFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

When('I open the synthetic profile verification dialog', async ({ page }) => {
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

When('the pilot opens the Weather screen', async ({ page }) => {
  // The mobile bottom navigation does not list Weather, so the route is opened directly.
  await page.goto('/weather')
  await expect(page.getByRole('main').last()).toBeVisible()
})

When('I switch pressure altitude methods using their labels and keyboard', async ({ page }) => {
  const direct = page.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true })
  const derived = page.getByRole('radio', { name: 'Derive from QNH and field elevation', exact: true })
  const label = derived.locator('..')
  await label.scrollIntoViewIfNeeded()
  const area = await label.boundingBox()
  if (!area) throw new Error('Missing QNH label target')
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) {
    await page.touchscreen.tap(area.x + area.width - 5, area.y + area.height / 2)
  } else {
    await label.click({ position: { x: area.width - 5, y: area.height / 2 } })
  }
  await expect(derived).toBeChecked()
  await derived.press('ArrowUp')
  await expect(direct).toBeChecked()
  await direct.press('ArrowDown')
  await expect(derived).toBeChecked()
})

Then('the unsupported source details remain reachable', async ({ page }) => {
  const assessment = page.getByRole('region', { name: 'Correction source assessment', exact: true })
  await expect(assessment).toContainText('A source is identified for some corrections')
  for (const name of ['Wind', 'Runway surface', 'Runway slope']) {
    const article = assessment.getByRole('article', { name: `${name} source`, exact: true })
    await expect(article).toContainText('Not available')
    await article.getByText('Source details', { exact: true }).click()
    await expect(article).toContainText('not applied')
  }
})

Then('the workflow targets are measured as {string}', async ({ page, $testInfo }, stage: string) => {
  // Never shorten a project's own, longer timeout (software-rendered WebKit in CI).
  $testInfo.setTimeout(Math.max(120_000, $testInfo.timeout))
  const dialog = page.getByRole('dialog')
  const scope = await dialog.count() ? dialog : page.getByRole('main').last()
  // Native controls and their activation labels are measured rather than decorative text.
  const targets = scope.locator('button, input:not([type="hidden"]), select, summary, a[href], label:has(input[type="file"])')
  const measurements = []
  const measured = []
  for (const control of await targets.all()) {
    if (!await control.isVisible() || await control.isDisabled()) continue
    const target = await control.getAttribute('type') === 'radio' ? control.locator('..') : control
    await target.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }))
    const data = await target.evaluate((element) => {
      // Content of a closed <details> keeps a layout box, so Playwright reports it visible although it is not rendered;
      // checked here because a fold can close while earlier targets are measured.
      if (!element.checkVisibility()) return null
      const box = element.getBoundingClientRect()
      const points = [[.5, .5], [.1, .1], [.9, .1], [.1, .9], [.9, .9]]
      // Name the element covering a missed point so a failure shows what overlaps the target.
      const blockers = points.map(([x, y]) => document.elementFromPoint(box.x + box.width * x!, box.y + box.height * y!))
        .filter((hit) => hit === null || (element !== hit && !element.contains(hit)))
        .map((hit) => hit ? `${hit.tagName.toLowerCase()}.${[...hit.classList].join('.')} "${hit.textContent?.trim().slice(0, 40)}"` : 'outside viewport')
      // Fixed or sticky bars sit on a different plane than scrolled content; page coordinates only compare within the scrolled flow,
      // and the reachability check already covers overlays.
      const position = (node: Element): boolean => {
        for (let parent: Element | null = node; parent; parent = parent.parentElement) {
          if (['fixed', 'sticky'].includes(getComputedStyle(parent).position)) return true
        }
        return false
      }
      return { name: element.getAttribute('aria-label') || element.id || element.textContent?.trim().slice(0, 100),
        width: box.width, height: box.height, left: box.left, right: box.right, top: box.top + window.scrollY, bottom: box.bottom + window.scrollY, fixed: position(element), reachable: blockers.length === 0,
        ...(blockers.length ? { blockedBy: [...new Set(blockers)] } : {}) }
    })
    if (data) {
      measurements.push(data)
      measured.push(await target.elementHandle())
    }
  }
  const measurementsPath = $testInfo.outputPath(`${stage}-targets.json`)
  await writeFile(measurementsPath, JSON.stringify(measurements, null, 2))
  await $testInfo.attach(`${stage}-targets`, { path: measurementsPath, contentType: 'application/json' })
  // Rectangles that intersect or sit closer than the minimum gap let a tap land on the neighbour.
  const minGap = 8
  // Targets scrolled into view earlier can shift when later folds or hints reflow, so spacing is read from one layout snapshot.
  const rects = await page.evaluate((elements) => elements.map((element) => {
    // A control removed meanwhile (a dismissed banner) has no box any more and cannot be tapped.
    if (!element.isConnected || !element.checkVisibility()) return { left: -1e6, right: -1e6, top: -1e6, bottom: -1e6 }
    const box = element.getBoundingClientRect()
    // The page may scroll inside a container; add every ancestor's scroll offset so all rectangles share one origin.
    let scrolled = window.scrollY
    for (let parent = element.parentElement; parent; parent = parent.parentElement) scrolled += parent.scrollTop
    return { left: box.left, right: box.right, top: box.top + scrolled, bottom: box.bottom + scrolled }
  }), measured)
  const contains = (outer: typeof rects[number], inner: typeof rects[number]) =>
    outer.left <= inner.left && outer.right >= inner.right && outer.top <= inner.top && outer.bottom >= inner.bottom
  const crowded = []
  for (const [index, a] of measurements.entries()) {
    for (const [offset, b] of measurements.slice(index + 1).entries()) {
      const ra = rects[index]!
      const rb = rects[index + 1 + offset]!
      const gap = Math.max(rb.left - ra.right, ra.left - rb.right, rb.top - ra.bottom, ra.top - rb.bottom)
      // A radio's label wraps its input, so a nested pair is one target, not two.
      if (!a.fixed && !b.fixed && gap < minGap && !contains(ra, rb) && !contains(rb, ra)) crowded.push({ a: a.name, b: b.name, gap: Math.round(gap * 10) / 10 })
    }
  }
  const pairsPath = $testInfo.outputPath(`${stage}-adjacent-targets.json`)
  await writeFile(pairsPath, JSON.stringify(crowded, null, 2))
  await $testInfo.attach(`${stage}-adjacent-targets`, { path: pairsPath, contentType: 'application/json' })
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  // Browsers refuse screenshots beyond 32767 device pixels (CSS height x devicePixelRatio); record the real height and clip instead of failing or skipping.
  const { pageHeight, ratio } = await page.evaluate(() => ({
    pageHeight: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
    ratio: window.devicePixelRatio
  }))
  await $testInfo.attach(`${stage}-page-height`, { body: `${pageHeight} CSS px at devicePixelRatio ${ratio}`, contentType: 'text/plain' })
  const maxShotHeight = Math.floor(32000 / ratio)
  await page.screenshot({ path: $testInfo.outputPath(`${stage}.png`), fullPage: pageHeight <= maxShotHeight,
    ...(pageHeight > maxShotHeight ? { clip: { x: 0, y: 0, width: page.viewportSize()!.width, height: maxShotHeight } } : {}) })
  await $testInfo.attach(stage, { path: $testInfo.outputPath(`${stage}.png`), contentType: 'image/png' })
  expect(measurements.length).toBeGreaterThan(0)
  expect(measurements.filter((target) => target.width < 44 || target.height < 44 || target.left < 0 || target.right > page.viewportSize()!.width || !target.reachable)).toEqual([])
  expect(crowded).toEqual([])
  expect(await page.locator('body').evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
})

Then('runway actions accept touch or keyboard activation', async ({ page }) => {
  const lda = page.getByLabel('LDA — landing distance available', { exact: true })
  const saved = page.getByRole('region', { name: 'Saved manual runway', exact: true })
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0)
  for (const name of ['Discard changes', 'Save runway inputs', 'Clear runway inputs']) {
    await lda.fill('800')
    const button = page.getByRole('button', { name, exact: true })
    if (touch) await button.tap()
    else {
      await button.focus()
      await button.press('Enter')
    }
    if (name === 'Discard changes') await expect(lda).toHaveValue('1800')
    if (name === 'Save runway inputs') await expect(saved).toContainText('800 ft')
    if (name === 'Clear runway inputs') await expect(saved).toHaveCount(0)
  }
})
