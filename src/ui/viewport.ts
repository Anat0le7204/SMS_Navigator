import { onBeforeUnmount, onMounted, ref, type Ref } from "vue";
import { DESKTOP_MEDIA_QUERY, isDesktopWidth } from "../shared/viewport";

/** 响应式桌面布局开关；所有 Vue 表面共享同一断点与监听逻辑。 */
export function useDesktopViewport(): Ref<boolean> {
  const desktopMq =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(DESKTOP_MEDIA_QUERY)
      : null;
  const isDesktop = ref(desktopMq ? desktopMq.matches : isDesktopWidth(window.innerWidth));

  function onDesktopChange(event: MediaQueryListEvent): void {
    isDesktop.value = event.matches;
  }

  onMounted(() => {
    desktopMq?.addEventListener("change", onDesktopChange);
  });

  onBeforeUnmount(() => {
    desktopMq?.removeEventListener("change", onDesktopChange);
  });

  return isDesktop;
}
