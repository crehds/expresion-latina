import { useId, useRef } from 'react';
import PropTypes from 'prop-types';

import './css/file-drop.css';

/**
 * One file for a form: an area that takes a drop, with a file input inside that
 * takes a click and the keyboard. `children` is what is there now (a
 * `file-drop__current` strip). `onChoose` gets the file, or `null` when the
 * person chose none; checking it is the form's job.
 */
export default function FileDrop({
  label, prompt, hint = undefined, types, onChoose, children = undefined,
}) {
  const inputRef = useRef(null);
  const id = useId();
  const hintId = `${id}-hint`;

  const drop = (event) => {
    event.preventDefault();
    const { files } = event.dataTransfer;
    if (!files?.length) return;
    try {
      // So the input names the dropped file, as when it is chosen.
      inputRef.current.files = files;
    } catch {
      // A browser that refuses it still gives the file below.
    }
    onChoose(files[0]);
  };

  return (
    <div className="file-drop">
      {/* The file input below carries the name; this is the visible label. */}
      <span className="field__label" aria-hidden="true">{label}</span>
      {children}
      <label
        className="file-drop__area"
        htmlFor={id}
        onDragOver={(event) => event.preventDefault()}
        onDrop={drop}
      >
        <span className="file-drop__prompt">{prompt}</span>
        <input
          ref={inputRef}
          id={id}
          className="file-drop__input"
          type="file"
          aria-label={label}
          aria-describedby={hint && hintId}
          accept={types.join(',')}
          onChange={(event) => onChoose(event.target.files[0] ?? null)}
        />
      </label>
      {hint && <p className="field__hint" id={hintId}>{hint}</p>}
    </div>
  );
}

FileDrop.propTypes = {
  label: PropTypes.string.isRequired,
  prompt: PropTypes.string.isRequired,
  hint: PropTypes.string,
  types: PropTypes.arrayOf(PropTypes.string).isRequired,
  onChoose: PropTypes.func.isRequired,
  children: PropTypes.node,
};
