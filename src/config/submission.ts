export const SUBMISSION_CONFIG = {
  web3formsKey: (import.meta.env.VITE_WEB3FORMS_ACCESS_KEY as string | undefined)?.trim() || '',
  formspreeEndpoint: (import.meta.env.VITE_FORMSPREE_ENDPOINT as string | undefined)?.trim() || '',
  ownerEmail: (import.meta.env.VITE_OWNER_EMAIL as string | undefined)?.trim() || '',
};

export function hasAutomatedEndpoint(): boolean {
  return Boolean(SUBMISSION_CONFIG.web3formsKey || SUBMISSION_CONFIG.formspreeEndpoint);
}
