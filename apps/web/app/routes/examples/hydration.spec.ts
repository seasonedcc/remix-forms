import type { Page } from '@playwright/test'
import { expect, test } from 'tests/setup/tests'

async function editBeforeHydration(
  page: Page,
  path: string,
  edit: () => Promise<void>
) {
  let release = () => {}
  const ready = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(/\.js(\?|$)/, async (route) => {
    await ready
    await route.continue()
  })

  try {
    await page.goto(path, { waitUntil: 'commit' })
    await edit()
  } finally {
    release()
  }
  await page.waitForLoadState('networkidle')
}

test('submits text and a selection entered before hydration', async ({
  example,
}) => {
  const { page, button } = example
  const street = example.field('street').input
  const state = example.field('state').input

  await editBeforeHydration(page, '/examples/forms/field-layout', async () => {
    await street.fill('Main Street')
    await state.selectOption('Alaska')
  })

  await expect(street).toHaveValue('Main Street')
  await expect(state).toHaveValue('Alaska')
  await example.field('number').input.fill('10')
  await example.field('city').input.fill('Juneau')
  await button.click()
  await example.expectData({
    street: 'Main Street',
    number: '10',
    city: 'Juneau',
    state: 'Alaska',
  })
})

test('preserves a cleared default and leaves other defaults alone', async ({
  example,
}) => {
  const { page, firstName } = example
  await editBeforeHydration(page, '/examples/forms/edit-values', async () => {
    await firstName.input.clear()
  })

  await expect(firstName.input).toHaveValue('')
  await expect(example.field('howDidYouFindUs').input).toHaveValue('google')
})

test('keeps checkbox edits in both directions', async ({ example }) => {
  const { page } = example
  const unchecked = example.field('defaultFalse').input
  const checked = example.field('defaultTrue').input
  await editBeforeHydration(
    page,
    '/examples/scalar-schemas/booleans',
    async () => {
      await unchecked.check()
      await checked.uncheck()
    }
  )

  await expect(unchecked).toBeChecked()
  await expect(checked).not.toBeChecked()
})

test('retains a changed radio selection', async ({ example }) => {
  const { page, button } = example
  await editBeforeHydration(page, '/examples/forms/radio-buttons', async () => {
    await page.getByRole('radio', { name: 'Dev' }).check()
    await page.getByRole('radio', { name: 'HR' }).check()
  })

  await button.click()
  await example.expectData({ role: 'Dev', department: 'HR' })
})

test('keeps edits to nested inputs', async ({ example }) => {
  const { page } = example
  const street = example.field('address[street]').input
  await editBeforeHydration(
    page,
    '/examples/object-schemas/nested-object',
    async () => {
      await street.fill('Main Street')
    }
  )

  await expect(street).toHaveValue('Main Street')
})
