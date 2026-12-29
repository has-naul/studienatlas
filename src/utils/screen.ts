/** On phones the panels above the results start closed, so that the first program is in view. */
export const isPhone = () => window.matchMedia?.('(max-width: 639px)').matches ?? false;

/** Most laptops. The same panels start closed there, or the results would begin below the first screen. */
export const isLowScreen = () => window.matchMedia?.('(max-height: 899px)').matches ?? false;
