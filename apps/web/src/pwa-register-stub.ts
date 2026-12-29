/** Native wrap builds skip the PWA plugin. This stub keeps the import resolvable. */
export function registerSW(_options?: { immediate?: boolean }): (reload?: boolean) => Promise<void> {
  return async () => undefined
}
