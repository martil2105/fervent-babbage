import { useState } from 'react';
import { ChevronUp, ChevronDown, X, Plus } from 'lucide-react';
import ExercisePicker from './ExercisePicker';

/**
 * Edit one saved session: its name, which exercises it has, and their order.
 *
 * Every change is saved the moment you make it — there is no separate Save
 * step — so closing the sheet keeps exactly what you see. Adding swaps the
 * list for the exercise picker (rather than stacking a sheet on a sheet), and
 * the picker stays open, so a new session can be filled in one go.
 *
 * Removing an exercise only takes it out of this session: it stays in the
 * library with its history, and can be added back from the picker.
 */
export default function SessionEditor({
  routine,
  catalog = [],
  routines = [],
  history = [],
  startPicking = false,
  renameRoutine,
  setExerciseInRoutine,
  moveExerciseInRoutine,
  ensureInLibrary,
  createExercise,
  onClose
}) {
  const [picking, setPicking] = useState(startPicking);
  const [name, setName] = useState(routine.name);

  const ids = routine.exerciseIds || [];
  const byId = new Map(catalog.map((e) => [e.id, e]));
  const items = ids.map((id) => {
    const ex = byId.get(id);
    const meta = ex
      ? [ex.muscleGroup || 'Other', ex.targetSets && ex.minReps ? `${ex.targetSets} × ${ex.minReps}–${ex.maxReps}` : null]
          .filter(Boolean)
          .join('  ·  ')
      : null;
    return { id, name: ex?.name || 'Unknown exercise', meta };
  });

  const commitName = () => {
    const clean = name.trim();
    if (!clean) {
      setName(routine.name); // a cleared name would leave a blank row
      return;
    }
    if (clean !== routine.name) renameRoutine?.(routine.id, clean);
  };

  // An exercise picked from the list may only exist in history so far:
  // adopt it into the library first, so the session references a real record.
  const handlePick = async (entry) => {
    const record = await ensureInLibrary?.(entry);
    if (record) await setExerciseInRoutine(routine.id, record.id, true);
  };

  const handleCreate = async (fields) => {
    const record = await createExercise?.(fields);
    if (record) await setExerciseInRoutine(routine.id, record.id, true);
  };

  const close = () => {
    commitName();
    onClose?.();
  };

  if (picking) {
    return (
      <ExercisePicker
        title={`Add to ${routine.name}`}
        catalog={catalog}
        routines={routines}
        history={history}
        excludeIds={ids}
        closeLabel="Done"
        onPick={handlePick}
        onCreate={handleCreate}
        onClose={() => setPicking(false)}
      />
    );
  }

  return (
    <div className="sheet-overlay" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`Edit ${routine.name}`}>
        <div className="sheet-header">
          <h2 className="sheet-title">Edit session</h2>
          <button type="button" className="btn btn-primary btn-sm" onClick={close}>
            Done
          </button>
        </div>

        <div className="sheet-body">
          <form
            className="form-group"
            onSubmit={(e) => {
              e.preventDefault();
              commitName();
              e.currentTarget.querySelector('input')?.blur();
            }}
          >
            <label htmlFor="session-editor-name">Name</label>
            <input
              id="session-editor-name"
              className="form-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={commitName}
              enterKeyHint="done"
              autoComplete="off"
            />
          </form>

          <h3 className="list-section-label">
            {items.length === 0 ? 'Exercises' : `${items.length} exercise${items.length === 1 ? '' : 's'}, in order`}
          </h3>

          {items.length > 0 ? (
            <div className="pick-list">
              {items.map((item, i) => (
                <div key={item.id} className="pick-row reorder-row">
                  <span className="reorder-index" aria-hidden="true">{i + 1}</span>
                  <span className="pick-row-main">
                    <span className="pick-row-name">{item.name}</span>
                    {item.meta && <span className="pick-row-meta">{item.meta}</span>}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => moveExerciseInRoutine(routine.id, item.id, -1)}
                    disabled={i === 0}
                    aria-label={`Move ${item.name} up`}
                  >
                    <ChevronUp size={18} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => moveExerciseInRoutine(routine.id, item.id, 1)}
                    disabled={i === items.length - 1}
                    aria-label={`Move ${item.name} down`}
                  >
                    <ChevronDown size={18} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn is-danger"
                    onClick={() => setExerciseInRoutine(routine.id, item.id, false)}
                    aria-label={`Remove ${item.name} from ${routine.name}`}
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="sheet-lead">
              No exercises yet. Add the ones you want, in the order you do them —
              you can change the order afterwards.
            </p>
          )}

          <button
            type="button"
            className={items.length > 0 ? 'btn btn-dashed btn-block' : 'btn btn-primary btn-block'}
            onClick={() => setPicking(true)}
          >
            <Plus size={16} /> Add exercises
          </button>

          {items.length > 0 && (
            <p className="text-xs text-center" style={{ margin: 0 }}>
              Changes save as you make them. Removing an exercise only takes it
              out of this session — it keeps its history.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
