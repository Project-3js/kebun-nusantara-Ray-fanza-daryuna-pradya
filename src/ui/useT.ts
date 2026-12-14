import { useCallback } from 'react';
import { useGame } from '../app/GameContext';
import { useUi } from '../app/uiStore';
import { translate, type Language, type Params } from '../i18n/i18n';

/** `t` for components: re-renders them when the player switches language. */
export function useT(): (text: string, params?: Params) => string {
  const { store } = useGame();
  const lang = useUi(store, (s) => s.settings.language);
  return useCallback((text: string, params?: Params) => translate(lang, text, params), [lang]);
}

/** The current language, for the few places that show something only in one of them. */
export function useLanguage(): Language {
  const { store } = useGame();
  return useUi(store, (s) => s.settings.language);
}
