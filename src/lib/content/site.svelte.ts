import saved from './site.json';

export type Site = typeof saved;

/**
 * The logo, menus and footer every page shares, from Site settings. The CMS
 * preview swaps in the settings being edited; everywhere else it is the saved file.
 */
export const site = $state<{ current: Site }>({ current: saved });
