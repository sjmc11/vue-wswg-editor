import type { InjectionKey } from "vue";

/**
 * Editor-only values for fields marked `transient: true`.
 * Kept outside of the page data so they are never saved.
 */
export interface TransientFieldStore {
   // Keyed by block id
   blocks: Record<string, Record<string, any>>;
   settings: Record<string, any>;
}

export const TRANSIENT_FIELDS_KEY: InjectionKey<TransientFieldStore> = Symbol("wswg-transient-fields");

/**
 * Return a copy of the page data with transient values overlaid, for use in the editor preview only.
 */
export function applyTransientValues(
   pageData: Record<string, any> | undefined,
   store: TransientFieldStore,
   blocksKey: string,
   settingsKey: string
): Record<string, any> | undefined {
   if (!pageData) return pageData;

   const result: Record<string, any> = { ...pageData };

   if (Object.keys(store.settings).length > 0) {
      result[settingsKey] = { ...pageData[settingsKey], ...store.settings };
   }

   const blocks = pageData[blocksKey];
   if (Array.isArray(blocks)) {
      result[blocksKey] = blocks.map((block: any) => {
         const values = block?.id ? store.blocks[block.id] : undefined;
         return values && Object.keys(values).length > 0 ? { ...block, ...values } : block;
      });
   }

   return result;
}
