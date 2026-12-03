import { expect, type Locator, type Page } from '@playwright/test';

type BackgroundImageStyle = {
  objectFit: string;
  objectPosition: string;
};

const getBackgroundImageStyle = (
  image: Locator,
): Promise<BackgroundImageStyle> =>
  image.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      objectFit: style.objectFit,
      objectPosition: style.objectPosition,
    };
  });

const getFullBleedChecks = (image: Locator) =>
  image.evaluate((element) => {
    const interfaceRoot = element.closest('.interface');
    const canvasRoot = element.closest('[role="application"]');
    const navigation = document.querySelector('nav');
    const progress = document.querySelector('[role="progressbar"]');

    if (!(interfaceRoot instanceof HTMLElement)) {
      throw new Error('Background image is not inside an interface root.');
    }

    if (!(canvasRoot instanceof HTMLElement)) {
      throw new Error('Background image is not inside a canvas.');
    }

    if (!(navigation instanceof HTMLElement)) {
      throw new Error('Interview navigation was not found.');
    }

    if (!(progress instanceof HTMLElement)) {
      throw new Error('The progress strip was not found.');
    }

    const imageRect = element.getBoundingClientRect();
    const interfaceRect = interfaceRoot.getBoundingClientRect();
    const canvasRect = canvasRoot.getBoundingClientRect();
    const navigationRect = navigation.getBoundingClientRect();
    const progressRect = progress.getBoundingClientRect();
    const close = (first: number, second: number) =>
      Math.abs(first - second) <= 1;

    return {
      fillsInterface:
        close(imageRect.left, interfaceRect.left) &&
        close(imageRect.top, interfaceRect.top) &&
        close(imageRect.right, interfaceRect.right) &&
        close(imageRect.bottom, interfaceRect.bottom),
      coversCanvas:
        imageRect.left <= canvasRect.left + 1 &&
        imageRect.top <= canvasRect.top + 1 &&
        imageRect.right >= canvasRect.right - 1 &&
        imageRect.bottom >= canvasRect.bottom - 1,
      // In every orientation the stage spans the screen between the
      // progress strip along the top and the navigation band along the
      // bottom.
      excludesOnlyNavigation:
        close(imageRect.left, 0) &&
        close(imageRect.top, progressRect.bottom) &&
        close(imageRect.right, window.innerWidth) &&
        close(imageRect.bottom, navigationRect.top),
    };
  });

/**
 * Canvas backgrounds must show the whole image and keep it centred on both
 * axes in every orientation. Leave the page in portrait so visual scenarios
 * capture both landscape (initial) and portrait (final) states.
 */
export async function expectResponsiveCanvasBackgroundImage(
  page: Page,
  image: Locator,
): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect
    .poll(() => getBackgroundImageStyle(image))
    .toEqual({
      objectFit: 'contain',
      objectPosition: '50% 50%',
    });
  await expect
    .poll(() => getFullBleedChecks(image))
    .toEqual({
      fillsInterface: true,
      coversCanvas: true,
      excludesOnlyNavigation: true,
    });

  await page.setViewportSize({ width: 768, height: 1024 });
  await expect
    .poll(() => getBackgroundImageStyle(image))
    .toEqual({
      objectFit: 'contain',
      objectPosition: '50% 50%',
    });
  await expect
    .poll(() => getFullBleedChecks(image))
    .toEqual({
      fillsInterface: true,
      coversCanvas: true,
      excludesOnlyNavigation: true,
    });
}
