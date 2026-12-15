import { test as base, type Page } from '@playwright/test'
import { owned } from '../wardrobes'

export async function seed(page: Page, wardrobe = owned) {
  await page.goto('/monogram.svg')
  await page.evaluate(
    (wardrobe) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('atelier', 1)
        request.onupgradeneeded = () => {
          request.result.createObjectStore('state')
          request.result.createObjectStore('photos')
        }
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          const transaction = db.transaction('state', 'readwrite')
          transaction.objectStore('state').put({ revision: 1, wardrobe }, 'current')
          transaction.oncomplete = () => {
            db.close()
            resolve()
          }
          transaction.onabort = () => reject(transaction.error)
        }
      }),
    wardrobe,
  )
}

export const test = base.extend({
  page: async ({ page }, use) => {
    await seed(page)
    await use(page)
  },
})
