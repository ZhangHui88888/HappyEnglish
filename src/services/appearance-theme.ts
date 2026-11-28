import type { AppSettings } from 'src/models/settings';

export type AppearanceTheme = NonNullable<AppSettings['appearanceTheme']>;

export const DEFAULT_APPEARANCE_THEME: AppearanceTheme = 'moonlit';

/**
 * 将已保存的外观映射到根节点。用 data 属性而不是组件 class，确保 Teleport 的菜单、
 * 对话框和不同断点下的页面变体也遵循同一套主题。
 */
export function applyAppearanceTheme(theme: AppearanceTheme | undefined): void {
  if (typeof document === 'undefined') return;

  document.documentElement.dataset.appearance = theme === 'book' ? 'book' : 'moonlit';
}
