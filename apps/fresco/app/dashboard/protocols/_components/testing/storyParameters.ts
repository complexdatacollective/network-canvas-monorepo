/** For the stories of the pages with protocols. */
export const storyParameters = {
  layout: 'fullscreen',
  nextjs: {
    appDirectory: true,
    navigation: { pathname: '/dashboard/protocols' },
  },
  a11y: { test: 'error' },
  viewport: {
    options: {
      wide: { name: 'Wide', styles: { width: '1440px', height: '900px' } },
      tablet: { name: 'Tablet', styles: { width: '1024px', height: '768px' } },
      phone: { name: 'Phone', styles: { width: '390px', height: '844px' } },
    },
  },
};

/** The address of a page of the protocol “study”, such as `draft/stages`. */
export const at = (page: string) => ({
  nextjs: {
    appDirectory: true,
    navigation: { pathname: `/dashboard/protocols/study/${page}` },
  },
});
