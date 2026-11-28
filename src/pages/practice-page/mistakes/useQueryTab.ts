import { ref, watch, type Ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * The tab of a list view kept in a query parameter (`?tab=`, `?level=`). The practice page stays
 * mounted across its routes, so the view follows the query itself: while the view is shown the
 * tab follows links and the section navigation, and switching tabs replaces the query (no new
 * history entry). `parse` turns any query value into one of the view's tab values.
 */
export function useQueryTab(name: string, parse: (value: unknown) => string): Ref<string> {
  const route = useRoute();
  const router = useRouter();
  const viewPath = route.path;
  const tab = ref(parse(route.query[name]));

  watch(
    () => route.query[name],
    (value) => {
      // Leaving the view changes the query too; that must not switch tabs on the way out.
      if (route.path === viewPath) tab.value = parse(value);
    },
  );

  watch(tab, (value) => {
    if (parse(route.query[name]) === value) return;
    void router.replace({ query: { ...route.query, [name]: value } });
  });

  return tab;
}
