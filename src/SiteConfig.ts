export const minecraftJarSide = typeof window !== 'undefined' && ['mcsrv.dev', 'beta.mcsrv.dev'].includes(window.location.hostname)
    ? 'server'
    : 'client';

/** Public address of this deployment, used for shareable links. */
export const SITE_URL = 'https://mcsrc.jsumc.fun';
export const SITE_NAME = 'mcsrc.jsumc.fun';

/** Source repository of this deployment. */
export const REPO_URL = 'https://github.com/Dainsleif233/mcsrc-plus';

/** Git commit the site was built from (empty when unknown) and when it was built. */
export const BUILD_REVISION = __BUILD_REVISION__;
export const BUILD_TIME = __BUILD_TIME__;
