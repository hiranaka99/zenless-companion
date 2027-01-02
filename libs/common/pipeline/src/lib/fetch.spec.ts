import { fetchJsonFromUrl } from './fetch'

it('rejects error responses even if the body contains valid JSON', async () => {
  vi.stubGlobal('fetch', async () => Response.json({}, { status: 503 }))
  try {
    await expect(fetchJsonFromUrl('https://example.test/data')).rejects.toThrow(
      /503.*example.test/
    )
  } finally {
    vi.unstubAllGlobals()
  }
})
