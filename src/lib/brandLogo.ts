/**
 * Life Point brand assets for EMR chrome, auth screens, and invoices.
 */
export const BRAND_LOGO_PUBLIC_PATH = '/life-point-logo.png';

/** For ImageWithBasePath (file in /public). */
export const BRAND_LOGO_IMAGE_SRC = 'life-point-logo.png';

export type EmrBrandTheme = 'light' | 'dark';

export function getEmrBrandLogo(theme: EmrBrandTheme = 'light') {
  return {
    src: BRAND_LOGO_IMAGE_SRC,
    className: theme === 'dark' ? 'img-fluid logo logo-dark brand-logo-emr' : 'img-fluid logo brand-logo-emr',
  };
}

/** Shared max dimensions for circular Life Point PNG in app chrome */
export const BRAND_LOGO_EMR_MAX_HEIGHT_PX = 42;
