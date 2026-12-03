import { setLanguage } from '../src/i18n/i18n';

// The game's messages are written in English in the source; tests check them in English.
// Bahasa Indonesia (the players' default) has its own tests in tests/unit/i18n.test.ts.
setLanguage('en');
