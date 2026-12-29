/** On phones the panels above the results start closed, so that the first program is in view. */
export const isPhone = () => window.matchMedia?.('(max-width: 639px)').matches ?? false;
