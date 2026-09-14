import { chromium } from "@playwright/test";

export interface ScreenshotResult {
  base64: string;
  mimeType: "image/png";
}

export async function takeScreenshot(url: string): Promise<ScreenshotResult | null> {
  let browser;
  try {
    const targetUrl = url.startsWith("http://") || url.startsWith("https://") ? url : `https://${url}`;

    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    // Tenta carregar a página com resiliência a scripts contínuos/websockets
    try {
      await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 20000 });
      await page.waitForLoadState("load", { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(1500);
    } catch {
      // Se estourar timeout parcial, tenta capturar o que já foi renderizado
    }

    const screenshotBuffer = await page.screenshot({ type: "png", fullPage: true });
    const base64 = screenshotBuffer.toString("base64");

    return {
      base64,
      mimeType: "image/png",
    };
  } catch (error) {
    console.error(`[takeScreenshot] Falha ao capturar screenshot de ${url}:`, error);
    return null;
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}