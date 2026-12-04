// Cambia aquí el nombre y los datos de contacto. Si dejas ambos vacíos, el botón "Pedir una build" no aparece.
export const SITE = { name: 'Voxel Maps', email: '', discord: '' }
export const contactHref = SITE.discord || (SITE.email ? `mailto:${SITE.email}` : '')
