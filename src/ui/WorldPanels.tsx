import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import type { PanelView, QuestView } from '../app/uiStore';
import { formatDuration } from '../farming/growth';
import { useT } from './useT';
import { ItemIcon } from './ItemIcon';

function Progress({ q }: { q: QuestView }): ReactElement {
  const t = useT();
  return (
    <div className="qprogress" aria-label={t('{current} of {target}', { current: q.current, target: q.target })}>
      <span className="qprogress__text">
        {q.objective} <strong>{q.current}/{q.target}</strong>
      </span>
      <div className="progress">
        <div className="progress__fill" style={{ width: `${Math.round((q.current / Math.max(1, q.target)) * 100)}%` }} />
      </div>
    </div>
  );
}

/**
 * The claim control has three clearly different states: locked while unfinished, an active
 * Claim button when finished, and a Claimed badge afterwards. The game re-checks completion
 * on every claim; the lock here only stops one card sending repeated taps.
 */
function ClaimControl({ q, onClaim }: { q: QuestView; onClaim: () => void }): ReactElement {
  const sent = useRef(false);
  const t = useT();
  // A new state for this quest (claimed, or no longer claimable) re-arms the button.
  useEffect(() => {
    sent.current = false;
  }, [q.id, q.claimable, q.claimed, q.current]);
  if (q.claimed) {
    return (
      <span className="claimed-badge" role="status">
        ✓ {t('Claimed')}
      </span>
    );
  }
  if (!q.claimable) {
    return (
      <button className="btn btn--small btn--locked" disabled aria-label={t('Claim {title}: not finished yet, {current} of {target}', { title: q.title, current: q.current, target: q.target })} title={t('Finish the task to claim')}>
        {t('Claim')}
      </button>
    );
  }
  return (
    <button
      className="btn btn--primary btn--small"
      aria-label={t('Claim {title}', { title: q.title })}
      onClick={() => {
        if (sent.current) return;
        sent.current = true;
        onClaim();
      }}
    >
      {t('Claim')}
    </button>
  );
}

function QuestCard({ q, onClaim, extra }: { q: QuestView; onClaim?: () => void; extra?: ReactElement }): ReactElement {
  const t = useT();
  return (
    <article className={`quest${q.claimable ? ' is-ready' : ''}${q.claimed ? ' is-claimed' : ''}`} aria-label={q.title}>
      <div className="quest__head">
        <h3>{q.title}</h3>
        {q.giver && <span className="quest__giver">{q.giver}</span>}
      </div>
      <p className="quest__desc">{q.description}</p>
      <Progress q={q} />
      <div className="quest__foot">
        <span className="quest__reward">{t('Reward: {reward}', { reward: q.reward })}</span>
        {onClaim || q.claimed ? <ClaimControl q={q} onClaim={onClaim ?? (() => undefined)} /> : null}
      </div>
      {extra}
    </article>
  );
}

export function JournalPanel({ view }: { view: Extract<PanelView, { kind: 'journal' }> }): ReactElement {
  const { commands } = useGame();
  const t = useT();
  // v1.14: how many rewards wait on each tab (a red badge, so no tab has to be opened to find
  // out); the Journal opens on the first tab with one.
  const ready: Record<'main' | 'side' | 'daily' | 'places' | 'fish', number> = {
    main: view.main?.claimable ? 1 : 0,
    side: view.side.filter((q) => q.claimable).length,
    daily: view.daily.filter((q) => q.claimable).length,
    places: 0,
    fish: 0,
  };
  const [tab, setTab] = useState<'main' | 'side' | 'daily' | 'places' | 'fish'>(() => (['main', 'side', 'daily'] as const).find((id) => ready[id] > 0) ?? 'main');
  const caught = view.fish.filter((f) => f.caught > 0).length;
  const tabs: Array<[typeof tab, string]> = [
    ['main', t('Main')],
    ['side', t('Side ({n})', { n: view.side.length })],
    ['daily', t('Daily')],
    ['places', t('Places')],
    // v1.10: the fish caught so far.
    ['fish', t('Fish {n}/{total}', { n: caught, total: view.fish.length })],
  ];
  return (
    <div className="journal">
      <div className="segmented segmented--five" role="tablist" aria-label={t('Journal')}>
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`${tab === id ? 'is-on' : ''}${ready[id] > 0 ? ' has-reward' : ''}`} onClick={() => setTab(id)}>
            {label}
            {ready[id] > 0 && (
              <>
                <span className="tab-badge" aria-hidden="true">
                  {ready[id]}
                </span>
                <span className="sr-only">{t('({n} rewards ready)', { n: ready[id] })}</span>
              </>
            )}
          </button>
        ))}
      </div>
      {tab === 'main' && (
        <div className="stack">
          {view.main ? <QuestCard q={view.main} onClaim={() => commands.claimMainQuest(view.main!.id)} /> : <p className="hint">{view.mainFinished ? t('You’ve finished every main quest for now. Well done!') : t('No main quest.')}</p>}
          {view.nextUnlock && (
            <p className="unlock-note">
              {t('Level {level} unlocks {items}.', { level: view.nextUnlock.level, items: view.nextUnlock.items.join(', ') })}
            </p>
          )}
        </div>
      )}
      {tab === 'side' && (
        <div className="stack">
          {view.side.length === 0 && <p className="hint">{t('No side quests yet. Villagers marked on the map have jobs for you; talk to them.')}</p>}
          {view.side.map((q) => (
            <QuestCard
              key={q.id}
              q={q}
              onClaim={() => commands.claimSideQuest(q.id)}
              extra={
                <button className="link-button" onClick={() => commands.abandonSideQuest(q.id)}>
                  {t('Drop this quest')}
                </button>
              }
            />
          ))}
        </div>
      )}
      {tab === 'fish' && (
        <div className="stack">
          <p className="hint">{t('Fish at the landings by the embung and the kali: cast, wait for the float to bob, strike, then hold to reel in and let go while the fish thrashes. Keep it, or let it go.')}</p>
          <ul className="fish-list">
            {view.fish.map((f) => (
              <li key={f.id} className={`fish-list__item${f.caught > 0 ? '' : ' is-unknown'}`}>
                <span className="fish-list__icon">
                  <ItemIcon itemId={f.id} size={34} />
                </span>
                <div>
                  <h3>
                    {f.caught > 0 ? f.name : '???'} {f.rarity !== 'common' && <span className={`fish-list__rarity is-${f.rarity}`}>{f.rarity === 'rare' ? t('Rare') : t('Uncommon')}</span>}
                  </h3>
                  <p>{f.hint}</p>
                  {f.caught > 0 && <p className="fish-list__count">{t('Caught {n} · {price} coins each', { n: f.caught, price: f.price })}</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {tab === 'daily' && (
        <div className="stack">
          {view.daily.map((q) => (
            <QuestCard key={q.id} q={q} onClaim={() => commands.claimDailyQuest(q.id)} />
          ))}
          <p className="hint">{t('New tasks in {time}. Skipping a day costs nothing.', { time: formatDuration(view.dailyResetInMs) })}</p>
        </div>
      )}
      {tab === 'places' && (
        <ul className="rows">
          {view.discoveries.map((d) => (
            <li key={d.id} className={`row row--place${d.found ? ' is-found' : ''}`}>
              <span className="place__dot" aria-hidden="true" />
              <span className="row__name">{d.name}</span>
              <span className="row__meta">{d.region}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function GatePanel({ view }: { view: Extract<PanelView, { kind: 'gate' }> }): ReactElement {
  const { commands } = useGame();
  const t = useT();
  return (
    <div className="gate">
      <p>{view.description}</p>
      {view.unlocked ? (
        <p className="unlock-note">{t('The gate is open. Walk on through.')}</p>
      ) : (
        <>
          <ul className="reqs" aria-label={t('Requirements')}>
            <li className={view.levelMet ? 'is-met' : ''}>{t('Level {level}', { level: view.level })}</li>
            <li className={view.coinsMet ? 'is-met' : ''}>{t('{n} coins', { n: view.coins.toLocaleString('en-US') })}</li>
          </ul>
          <button className="btn btn--primary" disabled={!view.levelMet || !view.coinsMet} onClick={() => commands.unlockRegion(view.regionId)}>
            {t('Open the gate')}
          </button>
        </>
      )}
      <p className="hint">{t('Grows here: {crops}.', { crops: view.crops.join(', ') })}</p>
      {view.resources.length > 0 && <p className="hint">{t('To gather: {resources}.', { resources: view.resources.join(', ') })}</p>}
    </div>
  );
}

export function NpcPanel({ view }: { view: Extract<PanelView, { kind: 'npc' }> }): ReactElement {
  const { commands } = useGame();
  const t = useT();
  return (
    <div className="npc">
      <p className="npc__role">
        {view.role}
        {view.doing && <span className="npc__doing"> · {view.doing}</span>}
      </p>
      <blockquote className="npc__line">“{view.greeting}”</blockquote>
      {view.opens && (
        <button className="btn btn--secondary btn--small" onClick={() => commands.openPanel(view.opens!)}>
          {view.opensLabel ?? (view.opens === 'market' ? t('Trade at the market') : t('Use the mill'))}
        </button>
      )}
      {view.main && <QuestCard q={view.main} onClaim={() => commands.claimMainQuest(view.main!.id)} />}
      {view.active.map((q) => (
        <QuestCard key={q.id} q={q} onClaim={() => commands.claimSideQuest(q.id)} />
      ))}
      {view.offers.map((q) => (
        <article key={q.id} className="quest quest--offer" aria-label={t('Offer: {title}', { title: q.title })}>
          <div className="quest__head">
            <h3>{q.title}</h3>
          </div>
          <p className="quest__desc">{q.description}</p>
          <div className="quest__foot">
            <span className="quest__reward">{t('Reward: {reward}', { reward: q.reward })}</span>
            <button className="btn btn--primary btn--small" onClick={() => commands.acceptSideQuest(q.id)}>
              {t('Accept')}
            </button>
          </div>
        </article>
      ))}
      {!view.main && view.active.length === 0 && view.offers.length === 0 && !view.opens && <p className="hint">{t('Nothing to ask of you today.')}</p>}
    </div>
  );
}

export function WorkersPanel({ view }: { view: Extract<PanelView, { kind: 'workers' }> }): ReactElement {
  const { commands } = useGame();
  const t = useT();
  return (
    <div className="workers">
      <p className="fsection__aside">
        {view.max === 0 ? t('Hiring opens at level 3.') : t('{used} of {max} places filled.', { used: view.used, max: view.max })}
        {view.nextSlotLevel ? ` ${t('Another place opens at level {level}.', { level: view.nextSlotLevel })}` : ''}
      </p>
      {view.workers.map((w) => (
        <article key={w.id} className="worker" aria-label={w.name}>
          <div className="quest__head">
            <h3>{w.name}</h3>
            <span className="quest__giver">
              {t('{kind}, level {level}', { kind: w.kindTitle, level: w.level })}
            </span>
          </div>
          <p className="worker__status">{w.status}</p>
          <div className="worker__controls">
            <label>
              <span>{t('Job')}</span>
              <select value={w.assignment ?? ''} onChange={(e) => commands.assignWorker(w.id, e.target.value || null)} aria-label={t('Job for {name}', { name: w.name })}>
                <option value="">{t('Rest at the hut')}</option>
                {w.assignmentOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            {w.kind === 'field' && (
              <label className="toggle">
                <input type="checkbox" checked={w.replant} onChange={(e) => commands.setWorkerOptions(w.id, { replant: e.target.checked })} />
                <span>{t('Replant with barn seeds')}</span>
              </label>
            )}
            {w.kind === 'production' && w.assignment && (
              <label>
                <span>{t('Keep making')}</span>
                <select value={w.recipeId ?? ''} onChange={(e) => commands.setWorkerOptions(w.id, { recipeId: e.target.value || null })} aria-label={t('Recipe for {name}', { name: w.name })}>
                  <option value="">{t('Nothing (collect only)')}</option>
                  {w.recipeOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {w.kind === 'warehouse' && (
              <label>
                <span>{t('Keep at least')}</span>
                <select value={w.keep} onChange={(e) => commands.setWorkerOptions(w.id, { keep: Number(e.target.value) })} aria-label={t('Amount {name} keeps', { name: w.name })}>
                  {w.keepOptions.map((k) => (
                    <option key={k} value={k}>
                      {t('{n} of each', { n: k })}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="upgrade">
            <span className="hint">
              {t('Works every {sec}s, {n} tasks a round', { sec: w.roundSec, n: w.capacity })}
            </span>
            {w.upgradeCost !== null ? (
              <button className="btn btn--secondary btn--small" onClick={() => commands.upgradeWorker(w.id)}>
                {t('Train for {n} coins', { n: w.upgradeCost })}
              </button>
            ) : (
              <span className="hint">{t('Master')}</span>
            )}
          </div>
        </article>
      ))}
      {view.max > 0 && view.used < view.max && (
        <section className="fsection">
          <div className="fsection__head">
            <h3>{t('Hire')}</h3>
          </div>
          <ul className="rows">
            {view.hireOptions.map((h) => (
              <li key={h.kind} className="row row--hire">
                <span className="row__name">
                  {h.title}
                  <span className="row__local">{h.description}</span>
                </span>
                <span className="row__actions">
                  <button className="chip-button chip-button--strong" disabled={!h.canHire} onClick={() => commands.hireWorker(h.kind)} aria-label={t('Hire a {kind}', { kind: h.title.toLowerCase() })}>
                    {t('Hire {cost}', { cost: h.cost })}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="hint">{t('Workers are paid once when hired. They use only what is in the barn, never your backpack, and pause when the barn is full.')}</p>
    </div>
  );
}
