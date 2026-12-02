import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import type { PanelView, QuestView } from '../app/uiStore';
import { formatDuration } from '../farming/growth';

function Progress({ q }: { q: QuestView }): ReactElement {
  return (
    <div className="qprogress" aria-label={`${q.current} of ${q.target}`}>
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
  // A new state for this quest (claimed, or no longer claimable) re-arms the button.
  useEffect(() => {
    sent.current = false;
  }, [q.id, q.claimable, q.claimed, q.current]);
  if (q.claimed) {
    return (
      <span className="claimed-badge" role="status">
        ✓ Claimed
      </span>
    );
  }
  if (!q.claimable) {
    return (
      <button className="btn btn--small btn--locked" disabled aria-label={`Claim ${q.title}: not finished yet, ${q.current} of ${q.target}`} title="Finish the task to claim">
        Claim
      </button>
    );
  }
  return (
    <button
      className="btn btn--primary btn--small"
      aria-label={`Claim ${q.title}`}
      onClick={() => {
        if (sent.current) return;
        sent.current = true;
        onClaim();
      }}
    >
      Claim
    </button>
  );
}

function QuestCard({ q, onClaim, extra }: { q: QuestView; onClaim?: () => void; extra?: ReactElement }): ReactElement {
  return (
    <article className={`quest${q.claimable ? ' is-ready' : ''}${q.claimed ? ' is-claimed' : ''}`} aria-label={q.title}>
      <div className="quest__head">
        <h3>{q.title}</h3>
        {q.giver && <span className="quest__giver">{q.giver}</span>}
      </div>
      <p className="quest__desc">{q.description}</p>
      <Progress q={q} />
      <div className="quest__foot">
        <span className="quest__reward">Reward: {q.reward}</span>
        {onClaim || q.claimed ? <ClaimControl q={q} onClaim={onClaim ?? (() => undefined)} /> : null}
      </div>
      {extra}
    </article>
  );
}

export function JournalPanel({ view }: { view: Extract<PanelView, { kind: 'journal' }> }): ReactElement {
  const { commands } = useGame();
  const [tab, setTab] = useState<'main' | 'side' | 'daily' | 'places'>('main');
  const tabs: Array<[typeof tab, string]> = [
    ['main', 'Main'],
    ['side', `Side (${view.side.length})`],
    ['daily', 'Daily'],
    ['places', 'Places'],
  ];
  return (
    <div className="journal">
      <div className="segmented segmented--four" role="tablist" aria-label="Journal">
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'main' && (
        <div className="stack">
          {view.main ? <QuestCard q={view.main} onClaim={() => commands.claimMainQuest(view.main!.id)} /> : <p className="hint">{view.mainFinished ? 'You’ve finished every main quest for now. Well done!' : 'No main quest.'}</p>}
          {view.nextUnlock && (
            <p className="unlock-note">
              Level {view.nextUnlock.level} unlocks {view.nextUnlock.items.join(', ')}.
            </p>
          )}
        </div>
      )}
      {tab === 'side' && (
        <div className="stack">
          {view.side.length === 0 && <p className="hint">No side quests yet. Villagers marked on the map have jobs for you; talk to them.</p>}
          {view.side.map((q) => (
            <QuestCard
              key={q.id}
              q={q}
              onClaim={() => commands.claimSideQuest(q.id)}
              extra={
                <button className="link-button" onClick={() => commands.abandonSideQuest(q.id)}>
                  Drop this quest
                </button>
              }
            />
          ))}
        </div>
      )}
      {tab === 'daily' && (
        <div className="stack">
          {view.daily.map((q) => (
            <QuestCard key={q.id} q={q} onClaim={() => commands.claimDailyQuest(q.id)} />
          ))}
          <p className="hint">New tasks in {formatDuration(view.dailyResetInMs)}. Skipping a day costs nothing.</p>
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
  return (
    <div className="gate">
      <p>{view.description}</p>
      {view.unlocked ? (
        <p className="unlock-note">The gate is open. Walk on through.</p>
      ) : (
        <>
          <ul className="reqs" aria-label="Requirements">
            <li className={view.levelMet ? 'is-met' : ''}>Level {view.level}</li>
            <li className={view.coinsMet ? 'is-met' : ''}>{view.coins.toLocaleString('en-US')} coins</li>
          </ul>
          <button className="btn btn--primary" disabled={!view.levelMet || !view.coinsMet} onClick={() => commands.unlockRegion(view.regionId)}>
            Open the gate
          </button>
        </>
      )}
      <p className="hint">Grows here: {view.crops.join(', ')}.</p>
      {view.resources.length > 0 && <p className="hint">To gather: {view.resources.join(', ')}.</p>}
    </div>
  );
}

export function NpcPanel({ view }: { view: Extract<PanelView, { kind: 'npc' }> }): ReactElement {
  const { commands } = useGame();
  return (
    <div className="npc">
      <p className="npc__role">{view.role}</p>
      <blockquote className="npc__line">“{view.greeting}”</blockquote>
      {view.opens && (
        <button className="btn btn--secondary btn--small" onClick={() => commands.openPanel(view.opens!)}>
          {view.opens === 'market' ? 'Trade at the market' : 'Use the corn mill'}
        </button>
      )}
      {view.main && <QuestCard q={view.main} onClaim={() => commands.claimMainQuest(view.main!.id)} />}
      {view.active.map((q) => (
        <QuestCard key={q.id} q={q} onClaim={() => commands.claimSideQuest(q.id)} />
      ))}
      {view.offers.map((q) => (
        <article key={q.id} className="quest quest--offer" aria-label={`Offer: ${q.title}`}>
          <div className="quest__head">
            <h3>{q.title}</h3>
          </div>
          <p className="quest__desc">{q.description}</p>
          <div className="quest__foot">
            <span className="quest__reward">Reward: {q.reward}</span>
            <button className="btn btn--primary btn--small" onClick={() => commands.acceptSideQuest(q.id)}>
              Accept
            </button>
          </div>
        </article>
      ))}
      {!view.main && view.active.length === 0 && view.offers.length === 0 && !view.opens && <p className="hint">Nothing to ask of you today.</p>}
    </div>
  );
}

export function WorkersPanel({ view }: { view: Extract<PanelView, { kind: 'workers' }> }): ReactElement {
  const { commands } = useGame();
  return (
    <div className="workers">
      <p className="fsection__aside">
        {view.max === 0 ? 'Hiring opens at level 3.' : `${view.used} of ${view.max} places filled.`}
        {view.nextSlotLevel ? ` Another place opens at level ${view.nextSlotLevel}.` : ''}
      </p>
      {view.workers.map((w) => (
        <article key={w.id} className="worker" aria-label={w.name}>
          <div className="quest__head">
            <h3>{w.name}</h3>
            <span className="quest__giver">
              {w.kindTitle}, level {w.level}
            </span>
          </div>
          <p className="worker__status">{w.status}</p>
          <div className="worker__controls">
            <label>
              <span>Job</span>
              <select value={w.assignment ?? ''} onChange={(e) => commands.assignWorker(w.id, e.target.value || null)} aria-label={`Job for ${w.name}`}>
                <option value="">Rest at the hut</option>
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
                <span>Replant with barn seeds</span>
              </label>
            )}
            {w.kind === 'production' && w.assignment && (
              <label>
                <span>Keep making</span>
                <select value={w.recipeId ?? ''} onChange={(e) => commands.setWorkerOptions(w.id, { recipeId: e.target.value || null })} aria-label={`Recipe for ${w.name}`}>
                  <option value="">Nothing (collect only)</option>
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
                <span>Keep at least</span>
                <select value={w.keep} onChange={(e) => commands.setWorkerOptions(w.id, { keep: Number(e.target.value) })} aria-label={`Amount ${w.name} keeps`}>
                  {w.keepOptions.map((k) => (
                    <option key={k} value={k}>
                      {k} of each
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="upgrade">
            <span className="hint">
              Works every {w.roundSec}s, {w.capacity} tasks a round
            </span>
            {w.upgradeCost !== null ? (
              <button className="btn btn--secondary btn--small" onClick={() => commands.upgradeWorker(w.id)}>
                Train for {w.upgradeCost} coins
              </button>
            ) : (
              <span className="hint">Master</span>
            )}
          </div>
        </article>
      ))}
      {view.max > 0 && view.used < view.max && (
        <section className="fsection">
          <div className="fsection__head">
            <h3>Hire</h3>
          </div>
          <ul className="rows">
            {view.hireOptions.map((h) => (
              <li key={h.kind} className="row row--hire">
                <span className="row__name">
                  {h.title}
                  <span className="row__local">{h.description}</span>
                </span>
                <span className="row__actions">
                  <button className="chip-button chip-button--strong" disabled={!h.canHire} onClick={() => commands.hireWorker(h.kind)} aria-label={`Hire a ${h.title.toLowerCase()}`}>
                    Hire {h.cost}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="hint">Workers are paid once when hired. They use only what is in the barn, never your backpack, and pause when the barn is full.</p>
    </div>
  );
}
