import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import FileDrop from './FileDrop';

const PHOTO = () => new File(['x'], 'foto.png', { type: 'image/png' });

function setup() {
  const onChoose = vi.fn();
  render(
    <FileDrop label="Foto" prompt="Arrastra la foto aquí" hint="Mejor cuadrada." types={['image/jpeg', 'image/png']} onChoose={onChoose}>
      <p>Foto actual</p>
    </FileDrop>,
  );
  return onChoose;
}

describe('FileDrop', () => {
  it('names its input, says what helps to choose, and shows what is there now', () => {
    setup();

    const input = screen.getByLabelText('Foto');
    expect(input).toHaveAttribute('accept', 'image/jpeg,image/png');
    expect(input).toHaveAccessibleDescription('Mejor cuadrada.');
    expect(screen.getByText('Foto actual')).toBeInTheDocument();
  });

  it('gives the file that was chosen', async () => {
    const user = userEvent.setup();
    const onChoose = setup();
    const file = PHOTO();

    await user.upload(screen.getByLabelText('Foto'), file);

    expect(onChoose).toHaveBeenCalledWith(file);
  });

  it('gives the file that was dropped on it, and ignores a drop without files', () => {
    const onChoose = setup();
    const file = PHOTO();
    const area = screen.getByText('Arrastra la foto aquí');

    fireEvent.drop(area, { dataTransfer: { files: [] } });
    expect(onChoose).not.toHaveBeenCalled();

    fireEvent.drop(area, { dataTransfer: { files: [file] } });
    expect(onChoose).toHaveBeenCalledWith(file);
  });
});
