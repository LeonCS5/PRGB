// The song list of both duos: everything that comes with the PRGB, in one native select.
import React, { useId, useRef, useState } from 'react';
import { SONG_CATALOG } from '../content/songs';
import type { GamePart } from '../context/gameSession';
import { DEMO_SONG_ID } from '../services/demoSong';
import { EXERCISE_CATEGORIES, exercisePart } from '../services/exercises';
import { loadLocalPart } from '../services/localParts';
import { songSongId } from '../services/songIds';

const EXERCISE_KEY = 9; // A, the key the duo always used

export const LocalSongSelect: React.FC<{ onSelect: (part: GamePart) => void }> = ({ onSelect }) => {
  const selectId = useId();
  const [error, setError] = useState('');
  const request = useRef(0);

  const choose = async (value: string) => {
    const token = ++request.current;
    setError('');
    const [kind, id] = value.split(':');
    const exercise = kind === 'exercise'
      ? EXERCISE_CATEGORIES.flatMap((category) => category.groups.flatMap((group) => group.exercises)).find((item) => String(item.code) === id)
      : undefined;
    const part = exercise ? exercisePart(exercise, EXERCISE_KEY) : await loadLocalPart(Number(id), 0);
    if (token !== request.current) return;
    if (part) onSelect(part);
    else setError('Não foi possível carregar esta música. Tente de novo.');
  };

  return (
    <div>
      <label htmlFor={selectId} className="mb-1.5 block text-sm font-semibold text-ink-200">Músicas e exercícios do PRGB</label>
      <select id={selectId} value="" onChange={(event) => void choose(event.target.value)}
        className="min-h-11 w-full rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm text-ink-100">
        <option value="" disabled>Escolha uma música…</option>
        <option value={`song:${DEMO_SONG_ID}`}>Pentatônica em Lá menor</option>
        <optgroup label="Repertório">
          {SONG_CATALOG.map(({ info }) => (
            <option key={info.code} value={`song:${songSongId(info.code, info.parts[0].code)}`}>{info.title}</option>
          ))}
        </optgroup>
        {EXERCISE_CATEGORIES.map((category) => (
          <optgroup key={category.id} label={category.title}>
            {category.groups.flatMap((group) => group.exercises).map((exercise) => (
              <option key={exercise.code} value={`exercise:${exercise.code}`}>{exercise.title}</option>
            ))}
          </optgroup>
        ))}
      </select>
      {error && <p role="alert" className="mt-1.5 text-xs text-miss">{error}</p>}
    </div>
  );
};
