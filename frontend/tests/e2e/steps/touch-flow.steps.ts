import { writeFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { importSyntheticProfile, openWizardStep } from '../fixtures/fleet-overflow'

const { Given, When, Then } = createBdd()

type Rect = { left: number, right: number, top: number, bottom: number }

When('I open the synthetic profile verification dialog', async ({ page }) => {
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

Given('the fleet holds the synthetic Test POH aircraft', async ({ page }) => {
  await importSyntheticProfile(page)
})

When('the pilot opens Fleet wizard step {int} with its rows filled', async ({ page }, step: number) => {
  await openWizardStep(page, step, true)
})

When('the pilot opens the Fleet editor with every section expanded and a station and a tank added', async ({ page }) => {
  await page.goto('/fleet')
  await page.locator('.profile-item').first().getByRole('button', { name: /^Edit / }).click()
  await expect(page).toHaveURL(/\/edit$/)
  const headers = page.locator('.accordion-header')
  await expect(headers.first()).toBeVisible()
  for (let i = 0; i < await headers.count(); i++) {
    const header = headers.nth(i)
    if (await header.getAttribute('aria-expanded') !== 'true') await header.click()
  }
  await page.getByRole('button', { name: '+ Add Load Station' }).click()
  await page.getByRole('button', { name: '+ Add Fuel Tank' }).click()
})

When('the pilot opens the Weather screen', async ({ page }) => {
  // The mobile bottom navigation does not list Weather, so the route is opened directly.
  await page.goto('/weather')
  await expect(page.getByRole('main').last()).toBeVisible()
})

When('the pilot opens the Performance screen', async ({ page }) => {
  // The mobile bottom navigation does not list Performance, so the route is opened directly.
  await page.goto('/performance')
  await expect(page.locator('main.performance-view')).toBeVisible()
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
  const selector = 'button, input:not([type="hidden"]), select, summary, a[href], label:has(input[type="file"])'
  // One in-browser pass: a Playwright round trip per control made the tall Flight Prep page exceed the step timeout.
  const roots = await scope.elementHandles()
  const result = await page.evaluateHandle(async ({ rootElements, query }) => {
    // Scroll-linked layout (sticky strips, scroll-spy) settles one frame after a scroll. The wait is capped (20 ms) because
    // software-rendered WebKit in CI can take seconds per frame, which made the whole pass exceed the step timeout.
    const settle = () => Promise.race([new Promise(requestAnimationFrame), new Promise((resolve) => setTimeout(resolve, 20))])
    const points = [[.5, .5], [.1, .1], [.9, .1], [.1, .9], [.9, .9]]
    const measurements: Record<string, unknown>[] = []
    const elements: Element[] = []
    for (const control of rootElements.flatMap((root) => [...root.querySelectorAll(query)])) {
      // Same semantics as Playwright's isVisible / isDisabled: rendered with a box, not natively disabled, no aria-disabled ancestor.
      const own = control.getBoundingClientRect()
      if (!control.checkVisibility({ visibilityProperty: true }) || own.width === 0 || own.height === 0) continue
      if (control.matches(':disabled') || control.closest('[aria-disabled="true"]')) continue
      // Visually hidden until keyboard focus (phone section links): no finger can reach it.
      const clipped = control.closest('nav.prep-nav')
      if (clipped && getComputedStyle(clipped).clip === 'rect(0px, 0px, 0px, 0px)') continue
      const element = control.getAttribute('type') === 'radio' ? control.parentElement! : control
      element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      await settle()
      // Content of a closed <details> keeps a layout box, so it can look visible although it is not rendered;
      // checked here because a fold can close while earlier targets are measured.
      if (!element.checkVisibility()) continue
      const box = element.getBoundingClientRect()
      // Name the element covering a missed point so a failure shows what overlaps the target.
      const blockers = points.map(([x, y]) => document.elementFromPoint(box.x + box.width * x!, box.y + box.height * y!))
        .filter((hit) => hit === null || (element !== hit && !element.contains(hit)))
        .map((hit) => hit ? `${hit.tagName.toLowerCase()}.${[...hit.classList].join('.')} "${hit.textContent?.trim().slice(0, 40)}"` : 'outside viewport')
      measurements.push({ name: element.getAttribute('aria-label') || element.id || element.textContent?.trim().slice(0, 100),
        width: box.width, height: box.height, left: box.left, right: box.right, top: box.top + window.scrollY, bottom: box.bottom + window.scrollY, reachable: blockers.length === 0,
        ...(blockers.length ? { blockedBy: [...new Set(blockers)] } : {}) })
      elements.push(element)
    }
    return { measurements, elements }
  }, { rootElements: roots, query: selector })
  const measurements = await (await result.getProperty('measurements')).jsonValue() as { name: string, width: number, height: number, left: number, right: number, reachable: boolean }[]
  const measured = await result.getProperty('elements')
  const measurementsPath = $testInfo.outputPath(`${stage}-targets.json`)
  await writeFile(measurementsPath, JSON.stringify(measurements, null, 2))
  await $testInfo.attach(`${stage}-targets`, { path: measurementsPath, contentType: 'application/json' })
  // Rectangles that intersect or sit closer than the minimum gap let a tap land on the neighbour.
  const minGap = 8
  // Targets scrolled into view earlier can shift when later folds or hints reflow, so spacing is read from one layout snapshot.
  // Each target belongs to a plane: the nearest fixed or sticky ancestor (a dialog, a bar), or null for the scrolled page flow.
  // Targets of one plane share a scroll origin, so they are compared by scroll-adjusted rectangles.
  const snapshot = await page.evaluate((elements) => {
    const planes = new Map<Element, number>()
    return elements.map((element) => {
      // A control removed meanwhile (a dismissed banner) has no box any more and cannot be tapped.
      if (!element.isConnected || !element.checkVisibility()) return { left: -1e6, right: -1e6, top: -1e6, bottom: -1e6, plane: -1 }
      const box = element.getBoundingClientRect()
      let plane = 0
      let scrolled = 0
      for (let parent: Element | null = element; parent; parent = parent.parentElement) {
        if (parent === document.documentElement || parent === document.body) continue
        if (parent !== element) scrolled += parent.scrollTop
        if (['fixed', 'sticky'].includes(getComputedStyle(parent).position)) {
          if (!planes.has(parent)) planes.set(parent, planes.size + 1)
          plane = planes.get(parent)!
          break
        }
      }
      if (!plane) scrolled += window.scrollY
      return { left: box.left, right: box.right, top: box.top + scrolled, bottom: box.bottom + scrolled, plane }
    })
  }, measured)
  const contains = (outer: Rect, inner: Rect) =>
    outer.left <= inner.left && outer.right >= inner.right && outer.top <= inner.top && outer.bottom >= inner.bottom
  const gapOf = (ra: Rect, rb: Rect) => Math.max(rb.left - ra.right, ra.left - rb.right, rb.top - ra.bottom, ra.top - rb.bottom)
  const crowded: { a: unknown, b: unknown, gap: number }[] = []
  const seen = new Set<string>()
  const report = (i: number, j: number, gap: number) => {
    const key = `${Math.min(i, j)}:${Math.max(i, j)}`
    if (seen.has(key)) return
    seen.add(key)
    crowded.push({ a: measurements[i]!.name, b: measurements[j]!.name, gap: Math.round(gap * 10) / 10 })
  }
  for (const [i, ra] of snapshot.entries()) {
    for (const [j, rb] of snapshot.entries()) {
      if (j <= i || ra.plane !== rb.plane || ra.plane === -1) continue
      // A radio's label wraps its input, so a nested pair is one target, not two.
      const gap = gapOf(ra, rb)
      if (gap < minGap && !contains(ra, rb) && !contains(rb, ra)) report(i, j, gap)
    }
  }
  // Targets of different planes (a fixed bar over scrolled content) are only comparable in viewport coordinates, so each target
  // is centred in the viewport (content scrolling under a bar is not a resting state) and measured against every target of another plane.
  if (new Set(snapshot.map((rect) => rect.plane)).size > 1) {
    const viewport = page.viewportSize()!
    // One in-browser pass; only other-plane targets in view are returned, so the payload stays small.
    const planes = snapshot.map((rect) => rect.plane)
    const views = await page.evaluate(async ([all, planeOf, height]) => {
      const settle = () => Promise.race([new Promise(requestAnimationFrame), new Promise((resolve) => setTimeout(resolve, 20))])
      const out = []
      for (const [i, moving] of (all as Element[]).entries()) {
      // Scrolling cannot centre a fixed target; check fixed targets while centring the page-flow controls instead.
      if ((planeOf as number[])[i] !== 0) { out.push({ own: null, others: [] }); continue }
      moving.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      await settle()
      const rectOf = (element: Element) => {
        if (!element.isConnected || !element.checkVisibility()) return null
        const { left, right, top, bottom } = element.getBoundingClientRect()
        return { left, right, top, bottom }
      }
      const own = rectOf(moving)
      if (!own || own.bottom <= 0 || own.top >= (height as number)) { out.push({ own, others: [] }); continue }
      const others = (all as Element[]).flatMap((element, j) => {
        const other = (planeOf as number[])[j] === (planeOf as number[])[i] ? null : rectOf(element)
        return other && other.bottom > 0 && other.top < (height as number) ? [{ j, ...other }] : []
      })
      out.push({ own, others })
      }
      return out
    }, [measured, planes, viewport.height] as const)
    for (const [i, { own, others }] of views.entries()) {
      if (!own) continue
      for (const { j, ...other } of others) {
        const gap = gapOf(own, other)
        if (gap < minGap && !contains(own, other) && !contains(other, own)) report(i, j, gap)
      }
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
  // The runway form is in Flight Preparation, and a complete entry is stored without a save button.
  if (new URL(page.url()).pathname !== '/mass-balance') await page.goto('/mass-balance')
  const lda = page.getByLabel('LDA — landing distance available', { exact: true })
  const saved = page.getByRole('region', { name: 'Saved manual runway', exact: true })
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0)
  for (const name of ['Discard changes', 'Clear runway inputs']) {
    // An incomplete entry stays an unsaved change that can be discarded.
    await lda.fill(name === 'Discard changes' ? '' : '800')
    const button = page.getByRole('button', { name, exact: true })
    if (touch) await button.tap()
    else {
      await button.focus()
      await button.press('Enter')
    }
    if (name === 'Discard changes') await expect(lda).toHaveValue('1800')
    if (name === 'Clear runway inputs') await expect(saved).toHaveCount(0)
  }
  await page.getByLabel('LDA — landing distance available', { exact: true }).fill('800')
  await expect(page.getByRole('button', { name: 'Save runway inputs', exact: true })).toHaveCount(0)
})
