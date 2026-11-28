export const minecraftJarSide = typeof window !== 'undefined' && ['mcsrv.dev', 'beta.mcsrv.dev'].includes(window.location.hostname)
    ? 'server'
    : 'client';

/** Public address of this deployment, used for shareable links. */
export const SITE_URL = 'https://mcsrc.jsumc.fun';
export const SITE_NAME = 'mcsrc.jsumc.fun';
