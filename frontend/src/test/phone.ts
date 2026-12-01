import { onTestFinished, vi } from 'vitest'

// A phone, for MUI's useMediaQuery: jsdom has no matchMedia, which MUI takes
// for a computer. This one answers width queries for a screen 375 px wide,
// until the test ends.
export function onPhone() {
  vi.stubGlobal('matchMedia', (query: string) => {
    const max = /max-width:\s*([\d.]+)px/.exec(query)
    const min = /min-width:\s*([\d.]+)px/.exec(query)
    const matches = (!max || 375 <= Number(max[1])) && (!min || 375 >= Number(min[1]))
    return {
      matches, media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
      dispatchEvent: () => false,
    }
  })
  onTestFinished(() => { vi.stubGlobal('matchMedia', undefined) })
}
