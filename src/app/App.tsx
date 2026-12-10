import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Game } from '../game/Game';
import { Hud } from '../ui/Hud';
import { MainMenu } from '../ui/MainMenu';
import { PauseMenu } from '../ui/PauseMenu';
import { RotateHint } from '../ui/RotateHint';
import { GameContext, type GameContextValue } from './GameContext';
import { UiStore, useUi } from './uiStore';
import { setupPwa } from '../pwa/registerServiceWorker';
import { UpdateBanner } from '../ui/UpdateBanner';
import { SleepVeil, WakeOverlay } from '../ui/SleepPanel';
import { translate } from '../i18n/i18n';

export function App(): ReactElement {
  const viewport = useRef<HTMLDivElement>(null);
  const [store] = useState(() => new UiStore());
  const [game, setGame] = useState<Game | null>(null);
  const screen = useUi(store, (s) => s.screen);
  const errorMessage = useUi(store, (s) => s.errorMessage);
  const language = useUi(store, (s) => s.settings.language);

  useEffect(() => setupPwa(store), [store]);

  useEffect(() => {
    if (!viewport.current) return;
    const instance = new Game(viewport.current, store);
    setGame(instance);
    void instance.boot();
    return () => instance.dispose();
  }, [store]);

  const value: GameContextValue | null = game ? { store, commands: game } : null;

  return (
    <div className={`app app--${screen}`}>
      <div ref={viewport} className="viewport" />
      {screen === 'loading' && (
        <div className="loading" role="status">
          <div className="loading__sprout" aria-hidden="true" />
          <p>{translate(language, 'Preparing the farm…')}</p>
        </div>
      )}
      {screen === 'error' && (
        <div className="loading" role="alert">
          <p className="loading__error">{errorMessage ? translate(language, errorMessage) : null}</p>
        </div>
      )}
      {value && (
        <GameContext.Provider value={value}>
          {screen === 'menu' && <MainMenu />}
          {(screen === 'playing' || screen === 'paused') && <Hud />}
          {screen === 'paused' && <PauseMenu />}
          <UpdateBanner />
          {(screen === 'playing' || screen === 'paused') && <SleepVeil />}
          <WakeOverlay />
        </GameContext.Provider>
      )}
      <RotateHint language={language} />
    </div>
  );
}
