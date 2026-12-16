import { toRaw, watch } from "vue";
import type { EditorFieldConfig } from "./fieldConfig";

interface ClearOnSnapshot {
   item: any;
   raw: any;
   transient: any;
   transientRaw: any;
   targets: Map<string, string[]>;
   fields?: Record<string, EditorFieldConfig>;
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

function valueOwner(
   item: any,
   key: string,
   fields: Record<string, EditorFieldConfig> | undefined,
   transient: any
): any {
   return fields?.[key]?.transient && transient && typeof transient === "object" ? transient : item;
}

/**
 * Clear fields with `clearOn` when a watched sibling key changes on the same data object.
 * Runs at the data-owner level so fields are cleared even when they are not rendered
 * (inactive group tab, or hidden by `conditions`).
 *
 * Objects are matched by their raw identity, so replacing the data object (switching blocks,
 * adding/removing/reordering repeater items) never triggers a clear.
 *
 * `transient` fields are read from and cleared in the editor-only store, not the page data.
 */
export function useClearOn(
   getItems: () => any[],
   getFields: () => Record<string, EditorFieldConfig> | undefined,
   isEditable: () => boolean,
   getTransientData?: () => Record<string, any> | undefined
): void {
   watch(
      (): ClearOnSnapshot[] => {
         const fields = getFields();
         const targets = getClearOnTargets(fields);
         if (!targets.size) return [];
         const transient = getTransientData?.();
         const transientRaw = transient && typeof transient === "object" ? toRaw(transient) : null;
         return getItems()
            .filter((item) => item && typeof item === "object")
            .map((item) => ({
               item,
               raw: toRaw(item),
               transient,
               transientRaw,
               targets,
               fields,
               values: new Map([...targets.keys()].map((key) => [key, valueOwner(item, key, fields, transient)[key]])),
            }));
      },
      (newSnapshots, oldSnapshots) => {
         if (!isEditable() || !oldSnapshots?.length) return;

         const previousByRaw = new Map(oldSnapshots.map((snapshot) => [snapshot.raw, snapshot]));

         newSnapshots.forEach(({ item, raw, transient, transientRaw, targets, fields, values }) => {
            const previous = previousByRaw.get(raw);
            // Skip when the transient store for this item is swapped in (e.g. block just became active)
            if (!previous || previous.transientRaw !== transientRaw) return;

            targets.forEach((fieldNames, key) => {
               if (!previous.values.has(key) || Object.is(values.get(key), previous.values.get(key))) return;
               fieldNames.forEach((fieldName) => {
                  const owner = valueOwner(item, fieldName, fields, transient);
                  if (owner[fieldName] !== null && owner[fieldName] !== undefined) {
                     owner[fieldName] = null;
                  }
               });
            });
         });
      }
   );
}
