import { describe, it, expect } from "vitest";
import { effectScope, nextTick, reactive, ref } from "vue";
import { getClearOnTargets, useClearOn } from "./clearOn";
import { createField, type EditorFieldConfig } from "./fieldConfig";

const fields: Record<string, EditorFieldConfig> = {
   type: createField.select([], { label: "Type" }),
   layout: createField.text({ label: "Layout" }),
   image: createField.image({ clearOn: "type" }),
   caption: createField.text({ clearOn: ["type", "layout"] }),
   title: createField.text(),
};

function setup(
   items: () => any[],
   editable = ref(true),
   fieldConfig = fields,
   transientData?: () => Record<string, any> | undefined
) {
   const scope = effectScope();
   scope.run(() =>
      useClearOn(
         items,
         () => fieldConfig,
         () => editable.value,
         transientData
      )
   );
   return scope;
}

describe("getClearOnTargets", () => {
   it("maps watched keys to the fields that should be cleared", () => {
      const targets = getClearOnTargets(fields);
      expect(targets.get("type")).toEqual(["image", "caption"]);
      expect(targets.get("layout")).toEqual(["caption"]);
   });

   it("ignores a field watching itself and empty keys", () => {
      const targets = getClearOnTargets({ a: createField.text({ clearOn: ["a", ""] }) });
      expect(targets.size).toBe(0);
   });
});

describe("useClearOn", () => {
   it("clears target fields when a watched key changes", async () => {
      const data = reactive<any>({ type: "card_base", image: "img.png", caption: "hi", title: "keep" });
      setup(() => [data]);

      data.type = "card_image";
      await nextTick();

      expect(data.image).toBeNull();
      expect(data.caption).toBeNull();
      expect(data.title).toBe("keep");
   });

   it("only clears fields watching the changed key", async () => {
      const data = reactive<any>({ type: "a", layout: "x", image: "img.png", caption: "hi" });
      setup(() => [data]);

      data.layout = "y";
      await nextTick();

      expect(data.image).toBe("img.png");
      expect(data.caption).toBeNull();
   });

   it("does not add keys for fields that have no value", async () => {
      const data = reactive<any>({ type: "a" });
      setup(() => [data]);

      data.type = "b";
      await nextTick();

      expect("image" in data).toBe(false);
   });

   it("does not clear when the data object is replaced", async () => {
      const blockA = reactive<any>({ type: "a", image: "a.png" });
      const blockB = reactive<any>({ type: "b", image: "b.png" });
      const active = ref<any>(blockA);
      setup(() => [active.value]);

      active.value = blockB;
      await nextTick();

      expect(blockA.image).toBe("a.png");
      expect(blockB.image).toBe("b.png");
   });

   it("does not clear when not editable", async () => {
      const data = reactive<any>({ type: "a", image: "img.png" });
      setup(() => [data], ref(false));

      data.type = "b";
      await nextTick();

      expect(data.image).toBe("img.png");
   });

   it("tracks the same object through a new wrapper proxy on each access", async () => {
      const block = reactive<any>({ type: "a", image: "img.png" });
      // Mirrors the sidebar, which wraps the block in a new Proxy on every access
      const wrap = () => new Proxy(block, {});
      setup(() => [wrap()]);

      wrap().type = "b";
      await nextTick();

      expect(block.image).toBeNull();
   });

   describe("repeater items", () => {
      it("clears only the item whose watched key changed", async () => {
         const items = ref<any[]>([
            { id: "1", type: "a", image: "1.png" },
            { id: "2", type: "a", image: "2.png" },
         ]);
         setup(() => items.value);

         items.value[1].type = "b";
         await nextTick();

         expect(items.value[0].image).toBe("1.png");
         expect(items.value[1].image).toBeNull();
      });

      it("does not clear when items are reordered, added or removed", async () => {
         const items = ref<any[]>([
            { id: "1", type: "a", image: "1.png" },
            { id: "2", type: "b", image: "2.png" },
         ]);
         setup(() => items.value);

         items.value = [items.value[1], items.value[0]];
         await nextTick();
         items.value = [...items.value, { id: "3", type: "c", image: "3.png" }];
         await nextTick();
         items.value = items.value.slice(1);
         await nextTick();

         expect(items.value.map((item) => item.image)).toEqual(["1.png", "3.png"]);
      });
   });

   describe("transient fields", () => {
      const transientFields: Record<string, EditorFieldConfig> = {
         previewEmpty: createField.boolean({ transient: true }),
         type: createField.select([], { label: "Type" }),
         image: createField.image({ clearOn: "previewEmpty" }),
         previewNote: createField.text({ transient: true, clearOn: "type" }),
      };

      it("clears a saved field when a watched transient key changes, without writing the transient key", async () => {
         const data = reactive<any>({ type: "a", image: "img.png" });
         const transient = reactive<any>({ previewEmpty: false, previewNote: "keep" });
         setup(
            () => [data],
            ref(true),
            transientFields,
            () => transient
         );

         transient.previewEmpty = true;
         await nextTick();

         expect(data.image).toBeNull();
         expect(transient.previewEmpty).toBe(true);
         expect("previewEmpty" in data).toBe(false);
      });

      it("clears a transient field in the editor store when a saved sibling changes", async () => {
         const data = reactive<any>({ type: "a", image: "img.png" });
         const transient = reactive<any>({ previewEmpty: false, previewNote: "note" });
         setup(
            () => [data],
            ref(true),
            transientFields,
            () => transient
         );

         data.type = "b";
         await nextTick();

         expect(transient.previewNote).toBeNull();
         expect("previewNote" in data).toBe(false);
         expect(data.image).toBe("img.png");
      });

      it("does not clear when the transient store is replaced", async () => {
         const data = reactive<any>({ type: "a", image: "img.png" });
         const storeA = reactive<any>({ previewEmpty: false });
         const storeB = reactive<any>({ previewEmpty: true });
         const activeStore = ref(storeA);
         setup(
            () => [data],
            ref(true),
            transientFields,
            () => activeStore.value
         );

         activeStore.value = storeB;
         await nextTick();

         expect(data.image).toBe("img.png");
      });
   });
});
