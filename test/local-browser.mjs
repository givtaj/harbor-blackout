import { chromium } from 'playwright-core'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export function launchLocalBrowser(output) {
  mkdirSync(output, { recursive: true })
  process.env.TMPDIR = output
  const executablePath = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:/Program Files/Google/Chrome/Application/chrome.exe'
  ].find(path => path && existsSync(path))
  if (!executablePath) throw Error('Set CHROME_PATH to an installed Chrome or Chromium executable.')
  if (process.platform !== 'darwin') return chromium.launch({ executablePath, headless: true })

  // Chrome's detached crash reporter can retain Playwright's stderr pipe
  // after the browser has exited. Keep native diagnostics in the test
  // output, so the runner can reap Chrome and clean its temporary profile.
  return chromium.launch({
    executablePath: fileURLToPath(new URL('./chrome-on-mac.sh', import.meta.url)),
    headless: true,
    env: { ...process.env, HARBOR_TEST_CHROME: executablePath, HARBOR_TEST_LOG: join(output, 'chrome.log') }
  })
}
