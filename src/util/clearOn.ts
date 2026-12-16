import { toRaw, watch } from "vue";
import type { EditorFieldConfig } from "./fieldConfig";

interface ClearOnSnapshot {
   item: any;
   raw: any;
   targets: Map<string, string[]>;
   values: Map<string, any>;
}

/**
 * Map each watched key to the fields that should be cleared when it changes.
 */
export function getClearOnTargets(fields?: Record<string, EditorFieldConfig>): Map<string, string[]> {
   const targets = new Map<string, string[]>();
   if (!fields) return targets;

   Object.entries(fields).forEach(([fieldName, config]) => {
      const clearOn = config?.clearOn;
      if (!clearOn) return;
      (Array.isArray(clearOn) ? clearOn : [clearOn]).forEach((key) => {
         if (typeof key !== "string" || !key || key === fieldName) return;
         targets.set(key, [...(targets.get(key) ?? []), fieldName]);
      });
   });

   return targets;
}

/**
 * Clear fields with `clearOn` when a watched sibling key changes on the same data object.
 * Runs at the data-owner level so fields are cleared even when they are not rendered
 * (inactive group tab, or hidden by `conditions`).
 *
 * Objects are matched by their raw identity, so replacing the data object (switching blocks,
 * adding/removing/reordering repeater items) never triggers a clear.
 */
export function useClearOn(
   getItems: () => any[],
   getFields: () => Record<string, EditorFieldConfig> | undefined,
   isEditable: () => boolean
): void {
   watch(
      (): ClearOnSnapshot[] => {
         const targets = getClearOnTargets(getFields());
         if (!targets.size) return [];
         return getItems()
            .filter((item) => item && typeof item === "object")
            .map((item) => ({
               item,
               raw: toRaw(item),
               targets,
               values: new Map([...targets.keys()].map((key) => [key, item[key]])),
            }));
      },
      (newSnapshots, oldSnapshots) => {
         if (!isEditable() || !oldSnapshots?.length) return;

         const previousByRaw = new Map(oldSnapshots.map((snapshot) => [snapshot.raw, snapshot]));

         newSnapshots.forEach(({ item, raw, targets, values }) => {
            const previous = previousByRaw.get(raw);
            if (!previous) return;

            targets.forEach((fieldNames, key) => {
               if (!previous.values.has(key) || Object.is(values.get(key), previous.values.get(key))) return;
               fieldNames.forEach((fieldName) => {
                  if (item[fieldName] !== null && item[fieldName] !== undefined) {
                     item[fieldName] = null;
                  }
               });
            });
         });
      }
   );
}
